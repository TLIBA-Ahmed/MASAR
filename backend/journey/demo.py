"""Additive, explicitly synthetic historical examples for the local demo."""
import json
from datetime import datetime, timezone, timedelta
from sqlalchemy import text
from ..config import ROOT, settings
from ..db import engine, one
from ..seed import insert, record


def preserve_historical_integrations():
    """Preserve the original synthetic orientations as authorized historical events."""
    if settings.identity_mode != 'demo':
        return
    data = json.loads((ROOT/'database/seed_data/demo.json').read_text(encoding='utf-8'))['data']
    with engine('admin').begin() as c:
        for original in data['integrations']:
            case_id = original['caseId']
            if not one(c, 'SELECT id FROM cases WHERE id=:id', id=case_id):
                continue
            payload = {**original, 'integrationType': original['type'], 'type': 'integration',
                       'stage': 5, 'historicalDemo': True, 'note': original['notes'],
                       'title': {'ar': 'توجيه موثق — سجل تاريخي اصطناعي', 'fr': 'Orientation documentée — historique synthétique'}}
            # Original identifiers, narratives, results and author are preserved.
            # No case stage/status is changed, including for already-closed examples.
            record(c, 'intervention_events', original['id'], case_id, payload, 'administrative',
                   original['professionalId'], created_at=original['date'])


def prepare_journey_demo():
    if settings.identity_mode != 'demo':
        return
    case_id = 'CDIS-014'
    marker = 'journey-demo-extension-'+case_id
    with engine('admin').begin() as c:
        if one(c, 'SELECT id FROM case_status_history WHERE id=:id', id=marker):
            return
        case = one(c, 'SELECT payload FROM cases WHERE id=:id FOR UPDATE', id=case_id)
        roadmap = one(c, 'SELECT id,version,payload FROM roadmaps WHERE case_id=:id FOR UPDATE', id=case_id)
        # Never overwrite a plan/case that has already been edited or extended.
        if not case or not roadmap or roadmap['version'] != 1 or case['payload'].get('cycle', 1) != 1 or case['payload']['stage'] != 3:
            return
        now = datetime.now(timezone.utc)
        evaluation = {'id': 'journey-demo-evaluation-'+case_id, 'caseId': case_id, 'type': 'assessment',
                      'stage': 4, 'date': (now-timedelta(minutes=5)).isoformat(), 'professionalId': 'p4',
                      'phase': 'final', 'historicalDemo': True,
                      'title': {'ar': 'حوصلة دورة أولى — مثال اصطناعي', 'fr': 'Bilan du cycle initial — exemple synthétique'},
                      'note': 'Exemple synthétique historique : participation aux ateliers documentée. La commission fictive propose de poursuivre les objectifs de coopération ; aucun score individuel n’est produit.'}
        record(c, 'initial_assessments', evaluation['id'], case_id, evaluation, 'assessment', 'p4', created_at=evaluation['date'])
        decision = {'id': marker, 'caseId': case_id, 'kind': 'extend', 'from': 4, 'to': 3, 'stage': 4,
                    'cycle': 2, 'date': now.isoformat(), 'professionalId': 'p4', 'historicalDemo': True,
                    'title': {'ar': 'تمديد أول للتأهيل — قرار تاريخي اصطناعي', 'fr': 'Première prolongation — décision historique synthétique'},
                    'reason': 'Décision humaine fictive et motivée : prolonger le travail de coopération dans un deuxième cycle. L’évaluation initiale et la première version du plan sont conservées. Aucune orientation ni clôture n’est décidée.'}
        record(c, 'case_status_history', marker, case_id, decision, 'administrative', 'p4', created_at=now)
        c.execute(text("UPDATE cases SET payload=jsonb_set(payload,'{cycle}','2'::jsonb) WHERE id=:id"), {'id': case_id})
        goals = [r[0] for r in c.execute(text('SELECT payload FROM roadmap_objectives WHERE case_id=:id ORDER BY id'), {'id': case_id})]
        record(c, 'roadmap_versions', 'journey-demo-cycle2-'+case_id, case_id,
               {**roadmap['payload'], 'goals': goals, 'cycle': 2, 'historicalDemo': True}, 'roadmap', 'p4',
               status='APPROVED', version=2, roadmap_id=roadmap['id'], created_at=now)
        c.execute(text('UPDATE roadmaps SET version=2 WHERE id=:id'), {'id': roadmap['id']})
        print('Synthetic historical second rehabilitation cycle prepared for '+case_id+'.')


def seed_completed_journey():
    if settings.identity_mode != 'demo':
        return
    fixture = json.loads((ROOT/'database/seed_data/completed_journey.json').read_text(encoding='utf-8'))
    child = fixture['child']
    key = child['id']
    centre = fixture['centreId']
    referent = fixture['referentId']
    stages = fixture['stages']
    opened = stages[0]['openedAt']
    closure = fixture['closure']
    with engine('admin').begin() as c:
        c.execute(text('SELECT pg_advisory_xact_lock(hashtextextended(:key,0))'), {'key':key})
        if one(c, 'SELECT id FROM children WHERE id=:id', id=key):
            return
        if not one(c, 'SELECT id FROM centres WHERE id=:id AND is_demo', id=centre):
            return
        # Use the usual case sequence and child-code trigger, including on a populated demo database.
        number = one(c, "SELECT nextval('case_number') AS n")['n']
        case_id = f'CDIS-{number:03}'
        family_id = key+'-family'
        insert(c, 'children', {'id':key, 'payload':{**child, 'familyId':family_id}}, ignore_conflicts=False)
        insert(c, 'cases', {'id':case_id, 'child_id':key, 'centre_id':centre, 'created_at':opened, 'payload':{
            'id':case_id, 'childId':key, 'centerId':centre, 'referentId':referent, 'openedAt':opened,
            'stage':5, 'status':'closed', 'nextDue':'', 'cycle':1, 'supervised':True, 'historicalDemo':True,
            'subStages':dict.fromkeys(fixture['legacyValidatedSubsteps'],'validated'),
            'stageReviews':{f'1:{number}':'validated' for number in range(1,6)},
        }}, ignore_conflicts=False)
        insert(c, 'families', {'id':family_id, 'centre_id':centre, 'author_id':referent, 'payload':{
            'id':family_id, 'label':{'ar':'أسرة اصطناعية','fr':'Famille fictive'}, 'members':[], 'notes':'',
        }})
        insert(c, 'case_family_links', {'case_id':case_id, 'family_id':family_id, 'confirmed_by':referent})
        record(c, 'case_profiles', f'social-{case_id}', case_id, {'familyId':family_id}, 'social', referent)
        for employee, access in fixture['readers'].items():
            assignment = f'{key}-{employee}'
            insert(c, 'case_assignments', {'id':assignment, 'case_id':case_id, 'employee_id':employee,
                'role_id':access['role'], 'assignment_status':'ACTIVE', 'assigned_by':'p4'})
            for scope in access['scopes']:
                insert(c, 'assignment_scopes', {'case_assignment_id':assignment, 'scope_code':scope, 'granted_by':'p4'})

        for stage, item in enumerate(stages, 1):
            event = {field:item[field] for field in ('type','title','note','phase','result') if field in item}
            event.update(id=f'{key}-evidence-{stage}', caseId=case_id, stage=stage,
                date=item['openedAt'] if item['type'] == 'registration' else item['validatedAt'],
                professionalId=item['author'], historicalDemo=True)
            table = 'initial_assessments' if item['type'] == 'assessment' else 'intervention_events'
            record(c, table, event['id'], case_id, event, item['category'], item['author'], created_at=event['date'])
            transition = dict(kind='validate_stage', date=item['validatedAt'], stage=stage, cycle=1, historicalDemo=True,
                title={'ar':'تمت المصادقة على المرحلة','fr':'Étape validée'}, reason=item['note'], **{'from':stage,'to':stage})
            record(c, 'case_status_history', f'{key}-validation-{stage}', case_id, transition,
                'general', item['author'], created_at=transition['date'])
            if stage > 1:
                advance = dict(kind='advance', date=item['openedAt'], stage=stage, cycle=1, historicalDemo=True,
                    title={'ar':'الانتقال إلى المرحلة التالية','fr':'Passage à l’étape suivante'},
                    reason=stages[stage-2]['note'], **{'from':stage-1,'to':stage})
                record(c, 'case_status_history', f'{key}-entry-{stage}', case_id, advance,
                    'general', item['author'], created_at=advance['date'])

        plan = {'notes':stages[2]['note'], 'goals':[], 'cycle':1, 'historicalDemo':True}
        roadmap = key+'-roadmap'
        record(c, 'roadmaps', roadmap, case_id, plan, 'roadmap', 'p3', created_at=stages[2]['openedAt'])
        record(c, 'roadmap_versions', roadmap+'-v1', case_id, plan, 'roadmap', 'p3',
            status='APPROVED', roadmap_id=roadmap, created_at=stages[2]['validatedAt'])
        decision = dict(**closure, kind='close', stage=5, cycle=1, historicalDemo=True, **{'from':5,'to':5})
        record(c, 'case_status_history', key+'-close', case_id, decision, 'administrative', 'p4', created_at=closure['date'])
