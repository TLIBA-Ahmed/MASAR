"""CPU providers for the optional activity proposal workflow."""
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path
from unicodedata import name

from .integrity import verify
from .providers import ModelUnavailable, manifest

PROMPT_VERSION = 'activity-session-guide-v4'
SCHEMA_VERSION = 'activity-proposal-v3'
GUIDANCE_FIELDS = ('preparation', 'facilitation', 'adaptation', 'observation', 'closing')
GUIDANCE_MAX_CHARS = 650
GUIDANCE_MIN_WORDS = 140
KEV_CODE = '0588f85f17efe63b02b759afce26e2a40e5fad52'
KEV_SOURCE = '9a45d25eb2ab761841196625383fa1dff0e56c1e'
KEV_BASE = 'dc7cdfe2ee4154fa7e30f5b51ca41bfa40174e68'
ABSTAIN = 'insufficient'
GEMMA_FILE = 'gemma-4-E2B_q4_0-it.gguf'
GEMMA_SIZE = 3_349_516_256
GEMMA_ARTIFACT = {
    'repo': 'google/gemma-4-E2B-it-qat-q4_0-gguf',
    'revision': '675cff42a74c774d6cb76f76d8eacb49b48c9b93',
    'path': 'gemma4', 'status': 'pilot', 'runtime': 'llama.cpp-cpu',
    'licence': 'Apache-2.0', 'quantization': 'Q4_0',
    'files': {GEMMA_FILE: {'sha256': 'fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634'},
              'README.md': {'sha256': '942e93b96c2f7f2b5fdd8d5578f0f1215e4a354f12e202999b4fbc864bb02ef5'}},
}


def kev_assets(*, evaluation=False):
    entry = verify('kev', allow_pilot=True)
    if entry.get('code_revision') != KEV_CODE or entry.get('base_revision') != KEV_BASE:
        raise ModelUnavailable('KEV_PROVENANCE_UNVERIFIED')
    _, root = manifest('kev')
    root = root.resolve()
    for filename in ('code/kev/serve.py', 'adapter/adapter_model.safetensors', 'adapter/head.pt'):
        if filename not in entry['files']:
            raise ModelUnavailable('KEV_PROVENANCE_UNVERIFIED')
    if not evaluation:
        gate = entry.get('bilingual_validation', {})
        if not (entry.get('adapter_revision') and gate.get('adapter_revision') == entry['adapter_revision']
                and gate.get('dataset_kind') == 'professionally_reviewed'
                and all(gate.get(lang) == 'passed' for lang in ('ar', 'fr'))):
            raise ModelUnavailable('KEV_BILINGUAL_VALIDATION_REQUIRED')
    return entry, root


def kev_request(language, context, candidates):
    instruction = {
        'ar': 'اختر النشاط الأنسب للأهداف المؤكدة. اختر عدم كفاية المعلومات إذا لم يناسب أي نشاط.',
        'fr': 'Choisir l’activité pertinente pour les objectifs confirmés. S’abstenir si les éléments sont insuffisants.',
    }[language]
    criteria = {candidate['id']: candidate['text'] for candidate in candidates}
    criteria[ABSTAIN] = {'ar': 'معلومات غير كافية', 'fr': 'Informations insuffisantes'}[language]
    return {'state': context, 'questions': {'activity': {
        'type': 'choice', 'instructions': instruction, 'criteria': criteria
    }}}


def validate_distribution(value, candidate_ids):
    expected = set(candidate_ids) | {ABSTAIN}
    if (not isinstance(value, dict) or set(value) != expected
            or any(type(p) not in (int, float) or not math.isfinite(p) or not 0 <= p <= 1 for p in value.values())
            or not math.isclose(sum(value.values()), 1, abs_tol=0.02)):
        raise ValueError('INVALID_KEV_DISTRIBUTION')
    return value


class KevRankingProvider:
    @contextmanager
    def open(self, *, evaluation=False, experimental_adapter=None):
        entry, root = kev_assets(evaluation=evaluation)
        if experimental_adapter is not None and not evaluation:
            raise ModelUnavailable('KEV_BILINGUAL_VALIDATION_REQUIRED')
        os.environ.update(HF_HOME=str(root / 'hf'), HF_HUB_OFFLINE='1',
                          TRANSFORMERS_OFFLINE='1', KEV_PREFIX_CACHE='0', KEV_DEVICE='cpu')
        if str(root / 'code') not in sys.path:
            sys.path.insert(0, str(root / 'code'))
        import torch
        from kev.api import SystemOneRequest
        from kev.checkpoint import Checkpoint, LoadOptions
        from kev.serve import Server

        torch.set_num_threads(int(os.getenv('MODEL_THREADS', '4')))
        checkpoint = Checkpoint(str(experimental_adapter or root / 'adapter'))
        if checkpoint.meta.base != 'Qwen/Qwen3.5-0.8B-Base' or checkpoint.meta.base_revision != KEV_BASE:
            raise ModelUnavailable('KEV_BASE_MISMATCH')
        tokenizer, model = checkpoint.load('cpu', LoadOptions())
        server = Server(checkpoint, tokenizer, model, 'cpu', release_date='pinned')

        def score(language, context, candidates):
            request = SystemOneRequest.model_validate(kev_request(language, context, candidates))
            result = server.answer(request)
            output = {'distribution': validate_distribution(result['answers']['activity']['probabilities'],
                        [candidate['id'] for candidate in candidates]),
                    'adapter_revision': entry.get('adapter_revision', entry['revision'])}
            if evaluation:
                from kev.api import to_record
                encoded = tokenizer.encode(json.dumps(to_record(request)[0], ensure_ascii=False), add_special_tokens=False)
                output['tokens'] = len(encoded)
                output['unknown_tokens'] = encoded.count(tokenizer.unk_token_id)
            return output

        try:
            yield score
        finally:
            server.close()

    def score(self, language, context, candidates, *, evaluation=False):
        with self.open(evaluation=evaluation) as score:
            return score(language, context, candidates)


def text_language(text):
    scripts = [name(letter, '').split(' ', 1)[0] for letter in text if letter.isalpha()]
    arabic, latin = scripts.count('ARABIC'), scripts.count('LATIN')
    if arabic != latin:
        return 'ar' if arabic > latin else 'fr'
    return None


def validate_selection(value, activity_id, language, excerpts, *, enrich=False, related_excerpts=()):
    fields = {'activity_id', 'language', 'steps'}
    if enrich:
        fields.add('guidance')
    if related_excerpts:
        fields.add('related_step')
    if not excerpts or not isinstance(value, dict) or set(value) != fields:
        raise ValueError('INVALID_ACTIVITY_DRAFT')
    indexes = value['steps']
    if (value['activity_id'] != activity_id or value['language'] != language
            or not isinstance(indexes, list) or not min(3, len(excerpts)) <= len(indexes) <= min(6, len(excerpts))
            or any(type(index) is not int or index not in range(len(excerpts)) for index in indexes)
            or len(indexes) != len(set(indexes))):
        raise ValueError('INVALID_ACTIVITY_DRAFT')
    if related_excerpts and (type(value['related_step']) is not int
                             or value['related_step'] not in range(len(related_excerpts))):
        raise ValueError('INVALID_ACTIVITY_DRAFT')
    if enrich:
        guidance = value['guidance']
        if (not isinstance(guidance, dict) or set(guidance) != set(GUIDANCE_FIELDS)
                or any(not isinstance(line, str) or len(line.split()) < 18 or len(line) > GUIDANCE_MAX_CHARS
                       or any(ord(letter) < 32 for letter in line) or text_language(line) != language
                       for line in guidance.values())
                or sum(len(line.split()) for line in guidance.values()) < GUIDANCE_MIN_WORDS
                or len(set(guidance.values())) != len(GUIDANCE_FIELDS)):
            raise ValueError('INVALID_ACTIVITY_DRAFT')
    return value


class GemmaActivityDraftProvider:
    def generate(self, activity_id, language, goal_skills, excerpts, repair=False, enrich=False,
                 related_excerpts=(), session=None):
        _, model_path = manifest('gemma4')
        _, runtime_path = manifest('llama.cpp')
        executable = runtime_path / ('llama-completion.exe' if os.name == 'nt' else 'llama-completion')
        if os.name != 'nt' and not executable.is_file():
            executable = Path('/usr/local/bin/llama-completion')
        if not executable.is_file():
            raise ModelUnavailable('LLAMA_CPP_EXECUTABLE_MISSING')
        schema = {'type': 'object', 'additionalProperties': False, 'required': ['activity_id', 'language', 'steps'],
                  'properties': {'activity_id': {'const': activity_id}, 'language': {'const': language},
                                 'steps': {'type': 'array', 'minItems': min(3,len(excerpts)), 'maxItems': min(6,len(excerpts)),
                                           'items': {'enum': list(range(len(excerpts)))}}}}
        instructions = {
            'ar': 'اختر خطوات تكوّن تسلسلاً عملياً كاملاً للنشاط، من التحضير إلى التطبيق والختام، حسب المقتطفات المتاحة. احتفظ بترتيب المصدر وأرجع JSON بأرقام المقتطفات فقط.',
            'fr': 'Choisir des étapes qui couvrent le déroulement complet, de la préparation à la pratique et à la clôture, selon les extraits disponibles. Garder leur ordre et renvoyer uniquement le JSON avec les indices.',
        }[language]
        if enrich:
            schema['required'].append('guidance')
            schema['properties']['guidance'] = {
                'type': 'object', 'additionalProperties': False, 'required': list(GUIDANCE_FIELDS),
                'properties': {field: {'type': 'string', 'minLength': 80, 'maxLength': GUIDANCE_MAX_CHARS}
                               for field in GUIDANCE_FIELDS},
            }
            instructions = {
                'ar': 'أنت تساعد مربّياً على تنفيذ النشاط. اكتب الناتج بالعربية فقط. اختر أرقام خطوات الأرشيف '
                      'بالترتيب، ثم اكتب في guidance دليلاً جديداً ومفصلاً من خمس فقرات، كل فقرة بين 35 و50 كلمة. '
                      'في preparation اشرح الهدف وكيفية تجهيز المكان والمواد المتاحة. في facilitation صف مراحل '
                      'التنفيذ بالترتيب مع توزيع تقريبي للوقت ومثال لعبارة يمكن أن يقولها المربّي. '
                      'في adaptation اقترح طريقتين عمليتين لتبسيط النشاط أو زيادة التحدي بنفس المواد. '
                      'في observation اذكر مؤشرين قابلين للملاحظة وطريقة لتسجيلهما. في closing اقترح سؤالين '
                      'لمراجعة النشاط وفكرة لتطبيق المهارة لاحقاً. استفد من معرفتك التربوية ولا تكرر نص الأرشيف. '
                      'احترم عدد المشاركين والوقت والمواد المحددة، ولا تفترض بيانات عن الطفل أو تقدّم تشخيصاً. أعد JSON فقط.',
                'fr': 'Rédige pour un éducateur en français. Sélectionne dans l’ordre les indices des étapes de '
                      'l’archive puis écris dans guidance un guide original et détaillé en cinq paragraphes '
                      'de 35 à 50 mots chacun. Dans preparation, explique l’objectif et comment installer l’espace '
                      'avec le matériel fourni. Dans facilitation, décris la séquence, son rythme et un exemple '
                      'de consigne à dire. Dans adaptation, propose deux variantes réalisables avec ce matériel. '
                      'Dans observation, donne deux comportements observables et une façon de les noter. Dans closing, '
                      'donne deux questions de bilan et une idée pour réutiliser la compétence. Mobilise tes connaissances '
                      'pédagogiques et développe les idées de l’archive. Respecte le temps et l’effectif. Évite toute '
                      'supposition sur l’enfant et tout diagnostic. Renvoie seulement le JSON.',
            }[language]
        if related_excerpts:
            schema['required'].append('related_step')
            schema['properties']['related_step'] = {'enum': list(range(len(related_excerpts)))}
            instructions += {
                'ar': ' اختر في related_step رقم فكرة واحدة من النشاط الأرشيفي المساند.',
                'fr': ' Dans related_step, indique l’indice d’une idée complémentaire de la deuxième activité.',
            }[language]
        if repair:
            instructions += {'ar': ' اذكر كل رقم مرة واحدة فقط. تحقق من بنية JSON قبل الإجابة.',
                             'fr': ' Indiquer chaque indice une seule fois et vérifier la structure JSON avant de répondre.'}[language]
        context = {'activity_id': activity_id, 'language': language, 'skills': goal_skills,
                   'excerpts': dict(enumerate(excerpts))}
        if related_excerpts:
            context['related_excerpts'] = dict(enumerate(related_excerpts))
        if session:
            context['session'] = session
        body = json.dumps(context, ensure_ascii=False).replace('<','\\u003c')
        prompt = f'<|turn>user\n{instructions}\n{body}<turn|>\n<|turn>model\n'
        self.last_metrics = {}
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'prompt.txt'
            path.write_text(prompt, encoding='utf-8')
            command = [str(executable), '-m', str(model_path / GEMMA_FILE), '-f', str(path),
                       '-t', os.getenv('MODEL_THREADS', '4'), '-c', '4096', '-n', '1152' if enrich else '96', '-ngl', '0',
                       '--temp', '0', '--seed', '42', '--no-display-prompt', '--simple-io',
                       '--no-warmup', '--no-conversation', '--json-schema', json.dumps(schema)]
            try:
                timeout = min(105, max(30, int(os.getenv('GEMMA_CPU_TIMEOUT_SECONDS','100'))))
                result = subprocess.run(command, capture_output=True, encoding='utf-8', errors='replace',
                                        timeout=min(timeout,40) if repair and not enrich else timeout,
                                        creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
            except subprocess.TimeoutExpired:
                raise ModelUnavailable('GEMMA_CPU_TIMEOUT') from None
            if result.returncode:
                raise ModelUnavailable('GEMMA_INFERENCE_FAILED')
            for label, key in [('load time', 'model_load_ms'), ('prompt eval time', 'prompt_eval_ms'),
                               ('eval time', 'generation_ms')]:
                match = re.search(r':\s+' + label + r'\s*=\s*([\d.]+) ms', result.stderr)
                if match:
                    self.last_metrics[key] = float(match[1])
            match = re.search(r':\s+eval time\s*=[^\r\n]*?([\d.]+) tokens per second', result.stderr)
            if match:
                self.last_metrics['generation_tokens_per_second'] = float(match[1])
            output = result.stdout.strip().removesuffix('[end of text]').strip()
            try:
                return validate_selection(json.loads(output), activity_id, language, excerpts,
                                          enrich=enrich, related_excerpts=related_excerpts)
            except (ValueError, TypeError):
                raise ValueError('INVALID_ACTIVITY_DRAFT') from None
