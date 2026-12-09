"""Opt-in timing of authorized activity proposal reads on the synthetic PostgreSQL fixture."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json
import os
from pathlib import Path
from statistics import median
import time

import psutil
import pytest
from fastapi.testclient import TestClient

from backend.api.app import app
from backend.db import rows, transaction
from backend.tests.conftest import login
from backend.tests.test_activity_proposals import CASE, LIST, drain, enable, generate, request
from scripts.evaluate_activity_models import annotations, measure, metrics


def test_kev_annotations_measure_graded_relevance_and_keep_groups_separate(tmp_path):
    item={'partition':'test','synthetic_group':'pair-01','language':'fr','state':{},
          'candidates':[{'id':'ACT-001','text':'a'},{'id':'ACT-006','text':'b'}],
          'label':'ACT-001','relevance':{'ACT-001':3,'ACT-006':1},'review_ref':'fictitious-review'}
    path=tmp_path/'annotations.jsonl'
    path.write_text(json.dumps(item)+'\n',encoding='utf-8')
    assert annotations(path)==[item]
    scored=metrics({'ACT-006':0.6,'ACT-001':0.3,'insufficient':0.1},item['label'],item['relevance'])
    assert scored['precision_at_3']==pytest.approx(2/3)
    assert 0<scored['ndcg_at_3']<1
    path.write_text(json.dumps(item)+'\n'+json.dumps({**item,'partition':'train'})+'\n',encoding='utf-8')
    with pytest.raises(ValueError,match='multiple partitions'):
        annotations(path)


@pytest.mark.skipif(not os.getenv('MASAR_ACTIVITY_BENCHMARK_OUTPUT'),reason='Opt-in timing run')
def test_measure_synthetic_activity_workflow(client,monkeypatch):
    enable(monkeypatch)
    login(client)
    constraints={**request()['constraints'],'maxDuration':91}
    ranked,ranking_metrics=measure(lambda:generate(client,constraints=constraints))
    assert ranked['draftJobs']
    _,worker_metrics=measure(drain)
    with transaction(principal='admin') as db:
        queue=[dict(r) for r in rows(db,"""SELECT extract(epoch FROM leased_until-interval '3 minutes'-created_at)::float AS wait_seconds,
               status FROM activity_draft_jobs WHERE id::text=ANY(:ids) ORDER BY created_at,id""",ids=ranked['draftJobs'])]
    assert queue and all(item['status']=='ready' for item in queue)

    operations={
        'roadmap': f'/api/v1/cases/{CASE}/journey',
        'case': f'/api/v1/cases/{CASE}',
        'catalogue_workspace': '/api/v1/workspace',
        'stage_recommendations': f'/api/v1/cases/{CASE}/recommendations/stages/3',
        'job_and_draft': LIST+'/'+ranked['draftJobs'][0],
        'draft_list': LIST,
    }

    def read(task):
        session, operation=task
        started=time.perf_counter()
        response=session.get(operations[operation])
        return operation,response.status_code,round((time.perf_counter()-started)*1000,1)

    loads=[]
    with ExitStack() as stack:
        sessions=[]
        for _ in range(20):
            session=stack.enter_context(TestClient(app,raise_server_exceptions=False))
            session.headers['X-Masar-CSRF']=session.get('/api/v1/bootstrap').json()['csrf_token']
            sessions.append(login(session))
        for parallel in (1,5,10,20):
            def burst():
                tasks=[(sessions[0], operation) for operation in operations] if parallel==1 else [
                    (sessions[index], list(operations)[index%len(operations)]) for index in range(parallel)]
                with ThreadPoolExecutor(max_workers=parallel) as pool:
                    return list(pool.map(read,tasks))
            observed,resources=measure(burst)
            times=sorted(elapsed for _,_,elapsed in observed)
            loads.append({'parallel_reads':parallel,'http_errors':sum(status!=200 for _,status,_ in observed),
                          'median_ms':median(times),'max_ms':max(times),'operations':observed,**resources})
    report={'scope':'isolated synthetic PostgreSQL, deterministic mode, independent sessions of one authorized synthetic employee, in-process HTTP',
            'host_cpu_threads':psutil.cpu_count(),'host_ram_gib':round(psutil.virtual_memory().total/2**30,1),
            'ranking_and_enqueue':ranking_metrics,'queue_wait':queue,'worker':worker_metrics,'reads':loads}
    Path(os.environ['MASAR_ACTIVITY_BENCHMARK_OUTPUT']).write_text(
        json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    assert not any(result['http_errors'] for result in loads)
