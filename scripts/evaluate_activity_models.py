"""Local synthetic smoke tests and KEV annotation export. Never opens PostgreSQL."""
import argparse
import json
import math
import os
import re
import threading
import time
import traceback
from collections import defaultdict
from pathlib import Path
from statistics import mean

import psutil

from backend.model_gateway.activity_models import (
    ABSTAIN, GEMMA_ARTIFACT, GemmaActivityDraftProvider, KevRankingProvider, kev_request, kev_assets,
)
from backend.model_gateway.integrity import verify
from scripts.activity_evaluation_data import catalogue, paired_records
from scripts.install_kev_pilot import sha256


def metrics(distribution, target, relevance=None):
    if ABSTAIN not in distribution or target not in distribution:
        raise ValueError('Annotation label outside the candidate set')
    ranked=sorted(distribution,key=lambda key:(-distribution[key],key))
    abstained=distribution[ABSTAIN]>=max(value for key,value in distribution.items() if key!=ABSTAIN)
    displayed=[key for key in ranked if key!=ABSTAIN][:3] if not abstained else []
    grades = relevance if relevance is not None else {target: 1}
    def dcg(values):
        return sum((2**grade-1)/math.log2(index+2) for index,grade in enumerate(values))
    ideal = dcg(sorted(grades.values(),reverse=True)[:3])
    displayed_grades = [grades.get(key,0) for key in displayed]
    return {'precision_at_3': sum(grade>0 for grade in displayed_grades)/3,
            'ndcg_at_3': dcg(displayed_grades)/ideal if ideal else 0,
            'abstained': int(abstained), 'abstention_correct': int(abstained==(target==ABSTAIN)),
            'brier': sum((p-int(key==target))**2 for key,p in distribution.items())}


def annotations(path):
    partitions={}
    variants=set()
    records=[]
    for line in path.read_text(encoding='utf-8').splitlines():
        if not line.strip():
            continue
        item=json.loads(line)
        if (set(item)-{'variant','relevance','review_ref'}!={'partition','synthetic_group','language','state','candidates','label'}
                or item['partition'] not in ('train','validation','test')
                or item['language'] not in ('ar','fr') or not 1<=len(item['candidates'])<=48
                or len({c['id'] for c in item['candidates']})!=len(item['candidates'])
                or item['label'] not in {c['id'] for c in item['candidates']}|{ABSTAIN}):
            raise ValueError('Invalid KEV annotation')
        group=item['synthetic_group']
        if not isinstance(group,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',group):
            raise ValueError('Use an opaque identifier for each KEV annotation group')
        if partitions.setdefault(group,item['partition'])!=item['partition']:
            raise ValueError('Child/group present in multiple partitions')
        variant=item.get('variant',item['language'])
        if not isinstance(variant,str) or not re.fullmatch(item['language']+r'(?:-[a-z0-9]+)*',variant):
            raise ValueError('A KEV variant must match its language')
        key=(group,item['language'],variant)
        if key in variants:
            raise ValueError('Duplicate language variant in a KEV annotation group')
        variants.add(key)
        if 'review_ref' in item and (not isinstance(item['review_ref'],str)
                or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',item['review_ref'])):
            raise ValueError('Use an opaque reference for professional reviews')
        if 'relevance' in item:
            grades=item['relevance']
            if (not isinstance(grades,dict) or set(grades)!={c['id'] for c in item['candidates']}
                    or any(type(grade) is not int or not 0<=grade<=3 for grade in grades.values())
                    or (max(grades.values())!=0 if item['label']==ABSTAIN
                        else not grades[item['label']]==max(grades.values())>0)):
                raise ValueError('Relevance grades conflict with the KEV label')
        records.append(item)
    return records


def measure(function):
    process=psutil.Process()
    peak=0
    stop=threading.Event()
    def sample():
        nonlocal peak
        while not stop.is_set():
            processes=[process,*process.children(recursive=True)]
            memory=0
            for member in processes:
                try:
                    memory+=member.memory_info().rss
                except psutil.Error:
                    continue
            peak=max(peak,memory)
            stop.wait(.05)
    thread=threading.Thread(target=sample,daemon=True)
    thread.start()
    started=time.perf_counter()
    try:
        result=function()
    finally:
        stop.set()
        thread.join()
    return result,{'wall_seconds':round(time.perf_counter()-started,3),'peak_process_tree_mib':round(peak/2**20,1)}


def evaluate_kev(report, records, adapter, partition, debug=False):
    entry, _ = kev_assets(evaluation=True)
    report['revision'] = entry['revision']
    report['checkpoint'] = 'synthetic_experiment' if adapter else 'upstream_baseline'
    report['partition'] = partition
    if adapter:
        metadata = json.loads((adapter / 'masar-experiment.json').read_text(encoding='utf-8'))
        if any(sha256(adapter / name) != metadata['artifact_sha256'].get(name)
               for name in ('adapter_model.safetensors', 'head.pt')):
            raise ValueError('EXPERIMENT_CHECKSUM_MISMATCH')
        report['adapter_revision'] = metadata['adapter_revision']
        report['adapter_config_sha256'] = sha256(adapter / 'adapter_config.json')
    samples = []
    report['samples'] = samples

    def run():
        started = time.perf_counter()
        with KevRankingProvider().open(evaluation=True, experimental_adapter=adapter) as score:
            report.update(status='LOADED', model_load_seconds=round(time.perf_counter()-started, 3))
            for item in (record for record in records if record['partition'] == partition):
                lang = item['language']
                sample = {'language': lang, 'variant': item.get('variant', lang), 'group': item['synthetic_group'],
                          'expected_abstention': item['label']==ABSTAIN}
                try:
                    value, timing = measure(lambda: score(lang, item['state'], item['candidates']))
                    distribution = value['distribution']
                    ranked = sorted(distribution, key=lambda key: (-distribution[key], key))
                    indicators = metrics(distribution, item['label'], item.get('relevance'))
                    ranking = [ABSTAIN] if indicators['abstained'] else [key for key in ranked if key != ABSTAIN][:3]
                    sample.update(indicators, **timing, ranking=ranking, invalid=0,
                                  tokens=value['tokens'], unknown_tokens=value['unknown_tokens'])
                except (ValueError, KeyError, RuntimeError) as error:
                    sample.update(invalid=1, error=error_code(error))
                    if debug:
                        traceback.print_exc()
                samples.append(sample)
    _, timing = measure(run)
    report.update(timing)
    def aggregates(column):
        summary = {}
        for label in sorted({sample[column] for sample in samples}):
            group = [sample for sample in samples if sample[column] == label]
            valid = [sample for sample in group if not sample['invalid']]
            summary[label] = {'samples': len(group), 'invalid_rate': mean(sample['invalid'] for sample in group)}
            if valid:
                summary[label].update({key: round(mean(sample[key] for sample in valid), 4) for key in
                    ('abstained', 'abstention_correct', 'brier', 'wall_seconds', 'unknown_tokens')})
                rankable = [sample for sample in valid if not sample['expected_abstention']]
                insufficient = [sample for sample in valid if sample['expected_abstention']]
                if rankable:
                    summary[label].update({key: round(mean(sample[key] for sample in rankable), 4)
                                           for key in ('precision_at_3', 'ndcg_at_3')})
                if insufficient:
                    summary[label]['insufficient_samples'] = len(insufficient)
                    summary[label]['abstention_recall'] = round(mean(sample['abstained'] for sample in insufficient), 4)
        return summary
    report['languages'] = aggregates('language')
    report['variants'] = aggregates('variant')
    pairs = defaultdict(dict)
    candidate_sets = {(item['synthetic_group'],item.get('variant',item['language'])):
        {candidate['id'] for candidate in item['candidates']} for item in records if item['partition']==partition}
    for sample in samples:
        if not sample['invalid']:
            pairs[sample['group']][sample['variant']] = sample['ranking']
    report['paired'] = {}
    for variant in sorted({sample['variant'] for sample in samples if sample['language']=='ar'}):
        comparable = [(group['fr'], group[variant]) for group_id,group in pairs.items()
                      if 'fr' in group and variant in group
                      and candidate_sets[group_id,'fr']==candidate_sets[group_id,variant]]
        if comparable:
            report['paired'][variant] = {'pairs': len(comparable),
                'top_one_agreement': round(mean(fr[0] == ar[0] for fr, ar in comparable), 4),
                'ranking_agreement': round(mean(fr == ar for fr, ar in comparable), 4)}
    report['status'] = 'INFERENCE_TESTED' if samples and all(not row['invalid'] for row in samples) else 'failed'


def evaluate_gemma(report):
    verify('gemma4', allow_pilot=True)
    verify('llama.cpp')
    report['revision'] = GEMMA_ARTIFACT['revision']
    report['languages'] = {}
    activities = catalogue()
    for lang in ('fr', 'ar'):
        samples = []
        report['languages'][lang] = samples
        for key in ('ACT-001', 'ACT-006', 'ACT-012'):
            activity = activities[key]
            excerpts = [step[lang] for step in activity['instructions']]
            sample = {'activity_id': key, 'language': lang}
            samples.append(sample)
            try:
                provider = GemmaActivityDraftProvider()
                selection, timing = measure(lambda: provider.generate(key, lang, activity['skills'], excerpts))
                sample.update(timing, **provider.last_metrics, json_valid=True,
                              source_order=selection['steps'] == sorted(selection['steps']),
                              selected_excerpts=[excerpts[index] for index in selection['steps']])
            except Exception as error:
                sample.update(json_valid=False, error=error_code(error))
    report['status'] = ('INFERENCE_TESTED' if all(sample['json_valid'] for group in report['languages'].values()
                        for sample in group) else 'failed')


def error_code(error):
    code = str(error)
    return code if code.isupper() and len(code) < 80 else type(error).__name__


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('target',choices=['kev','gemma4','export-kev','prepare-kev'])
    parser.add_argument('--annotations',type=Path)
    parser.add_argument('--adapter',type=Path)
    parser.add_argument('--partition',choices=['validation','test'],default='test')
    parser.add_argument('--debug',action='store_true',help='Show local error diagnostics for the bundled synthetic fixture')
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    if args.debug and args.annotations:
        parser.error('--debug is available on the bundled synthetic fixture only')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    report={'model':args.target,'scope':'synthetic_smoke','bilingual_validation':'not_validated',
            'cpu_threads':psutil.cpu_count(),'model_threads':int(os.getenv('MODEL_THREADS','4')),
            'system_ram_gib':round(psutil.virtual_memory().total/2**30,1)}
    try:
        if args.target=='prepare-kev':
            records = list(paired_records())
            args.output.write_text(''.join(json.dumps(item, ensure_ascii=False)+'\n' for item in records), encoding='utf-8')
            return
        records = annotations(args.annotations) if args.annotations else list(paired_records())
        if args.annotations:
            report.update(scope='provided_annotations',annotation_file_sha256=sha256(args.annotations),
                          recorded_review_references=sum('review_ref' in item for item in records))
        if args.target=='export-kev':
            output = []
            for item in (row for row in records if row['partition']=='train'):
                record = kev_request(item['language'], item['state'], item['candidates'])
                record['questions']['activity'].update(label=item['label'],
                    src='masar_provided' if args.annotations else 'masar_synthetic')
                record['_meta'] = {'group_id': item['synthetic_group'], 'variant': item.get('variant', item['language']),
                                   'id': item['synthetic_group'] + '-' + item.get('variant', item['language'])}
                output.append(json.dumps(record,ensure_ascii=False))
            if not output:
                raise ValueError('No KEV training annotations in the train partition')
            args.output.write_text('\n'.join(output)+'\n', encoding='utf-8')
            return
        if args.target=='kev':
            evaluate_kev(report, records, args.adapter, args.partition, args.debug)
        else:
            evaluate_gemma(report)
    except Exception as error:
        report['status']='BLOCKED' if type(error).__name__=='ModelUnavailable' else 'failed'
        report['error_code']=error_code(error)
        if args.debug:
            traceback.print_exc()
        if args.target == 'export-kev':
            raise
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    if report['status'] != 'INFERENCE_TESTED':
        raise SystemExit(1)


if __name__=='__main__':
    main()
