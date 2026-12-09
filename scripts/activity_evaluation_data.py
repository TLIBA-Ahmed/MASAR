"""Generate paired, rule-labelled synthetic cases without reading child records."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ACTIVITY_PAIRS = (
    ('ACT-001', 'ACT-006', 'communication', 'Verbaliser un ressenti', 'التعبير عن الشعور بالكلام'),
    ('ACT-008', 'ACT-012', 'regulation', 'Revenir au calme par la respiration', 'استعادة الهدوء باستعمال التنفس'),
    ('ACT-008', 'ACT-006', 'confidence', 'Identifier ses points forts', 'التعرّف على نقاط القوة'),
    ('ACT-002', 'ACT-009', 'creativity', 'Produire un dessin collectif', 'إنجاز رسم جماعي'),
    ('ACT-007', 'ACT-004', 'responsibility', 'Assumer une tâche dans le jardin', 'تحمّل مسؤولية مهمة في الحديقة'),
    ('ACT-009', 'ACT-004', 'social', 'S’exprimer devant les autres', 'التحدّث أمام الآخرين'),
)
PARTITIONS = {'train': (0, 1, 4), 'validation': (2,), 'test': (3, 5)}


def catalogue():
    data = json.loads((ROOT / 'database/seed_data/demo.json').read_text(encoding='utf-8'))
    return {activity['id']: activity for activity in data['data']['activities']}


def paired_records():
    activities = catalogue()
    for partition, count in (('train', 8), ('validation', 6), ('test', 10)):
        templates = PARTITIONS[partition]
        for index in range(count):
            preferred, alternative, skill, french, arabic = ACTIVITY_PAIRS[templates[index % len(templates)]]
            insufficient = index % 4 == 3
            if skill == 'regulation':
                preferred, alternative = alternative, preferred
            ids = (preferred, alternative) if index % 2 == 0 else (alternative, preferred)
            for language, lexical, objective, format_label in (
                ('fr', 'fr', french, 'Cadre autorisé'),
                ('ar', 'ar-standard', arabic, 'الإطار المسموح به'),
                ('ar', 'ar-cdis-synthetic', 'الهدف التربوي المصادق عليه: ' + arabic, 'شروط حصة التأهيل'),
            ):
                state = ({'fr': 'Objectifs confirmés indisponibles.', 'ar': 'الأهداف المؤكدة غير متاحة.'}[language]
                         if insufficient else objective)
                texts = [{'id': key, 'text': activities[key]['title'][language] + '\n' +
                          activities[key]['description'][language]} for key in ids]
                yield {'partition': partition, 'synthetic_group': f'{partition}-{index:02}',
                       'language': language, 'variant': lexical,
                       'state': {'request': state, 'goal_skills': [] if insufficient else [skill],
                                 format_label: activities[preferred]['format']},
                       'candidates': texts, 'label': 'insufficient' if insufficient else preferred}
