import asyncio
from dataclasses import replace

import pytest
from fastapi import HTTPException
from sqlalchemy import text

import backend.recommendations as recommendations
from backend.ai_client import LocalModelError
from backend.db import one, rows, transaction
from backend.model_gateway.activity_models import ABSTAIN, GEMMA_ARTIFACT, GUIDANCE_FIELDS
from backend.recommendations import activity_proposals
from backend.tests.conftest import login
from backend.workers import activity_drafts

CASE = 'CDIS-024'
LIST = f'/api/v1/cases/{CASE}/recommendations/activity-proposals'


def test_professional_intent_breaks_catalogue_ties_without_changing_eligibility():
    activity = {'payload': {'title': {'fr': 'Jeu de coopération', 'ar': 'لعبة تعاون'},
                            'description': {'fr': 'Échanger des cartes ensemble.', 'ar': 'تبادل بطاقات معًا.'}}}
    assert recommendations.intent_overlap(activity, 'Préparer un jeu de coopération', 'fr') > 0
    assert recommendations.intent_overlap(activity, 'تنظيم لعبة تعاون', 'ar') > 0
    assert recommendations.intent_overlap(activity, 'Dessiner une maison', 'fr') == 0


def test_background_inference_yields_to_an_interactive_waiter(monkeypatch):
    from backend.model_gateway import app as gateway

    async def check():
        monkeypatch.setattr(gateway,'gate',asyncio.Semaphore(1))
        await gateway.acquire_compute(True)
        foreground=asyncio.create_task(gateway.acquire_compute(False))
        await asyncio.sleep(0)
        with pytest.raises(HTTPException) as busy:
            await gateway.acquire_compute(True)
        assert busy.value.status_code==429
        gateway.gate.release()
        await foreground
        assert gateway.gate.locked()
        gateway.gate.release()

    asyncio.run(check())


def enable(monkeypatch, *, ai='demo', draft='demo', ranker='existing', pregen=False):
    settings = replace(recommendations.settings, ai_mode=ai, recommendation_ranker=ranker,
                       activity_draft_model=draft, activity_pregeneration=pregen, activity_pilot_cases=(CASE,))
    for module in (recommendations, activity_proposals, activity_drafts):
        monkeypatch.setattr(module, 'settings', settings)


def request(language='fr', **change):
    with transaction(principal='admin') as c:
        goals=[g['id'] for g in rows(c,"SELECT id FROM roadmap_objectives WHERE case_id=:id ORDER BY id",id=CASE)]
    return {'caseId':CASE,'contextId':'workshops','stageId':3,'language':language,'goalIds':goals,
            'constraints':{'maxDuration':90,'format':'any','participants':1,'materials':['cards','paper','pencils','none']},**change}


def generate(client, language='fr', **change):
    response=client.post('/api/v1/recommendations/generate',json=request(language,**change))
    assert response.status_code==200,response.text
    return response.json()


def drain():
    for _ in range(12):
        if not activity_drafts.process_one(off_peak=True):
            break


def test_off_peak_deduplication_recovery_and_append_only_review(client,monkeypatch):
    enable(monkeypatch,pregen=True)
    login(client)
    scheduled=generate(client,offPeak=True)
    assert 0<len(scheduled['recommendations'])<=3
    assert len(scheduled['draftJobs'])==len(scheduled['recommendations'])
    assert not activity_drafts.process_one(off_peak=True)
    interactive=generate(client)
    assert set(scheduled['draftJobs'])==set(interactive['draftJobs'])
    with transaction(purpose=activity_drafts.QUEUE_PURPOSE) as db:
        abandoned=one(db,'SELECT * FROM activity_queue.claim(false)')
        assert not one(db,'SELECT * FROM activity_queue.claim(false)')
    with transaction(principal='admin') as db:
        db.execute(text("UPDATE activity_draft_jobs SET leased_until=now()-interval '1 second' WHERE id=:id"),{'id':abandoned['id']})
        plan=one(db,'SELECT count(*) AS total FROM planned_interventions')['total']
    drain()
    jobs=client.get(LIST).json()['jobs']
    job=next(j for j in jobs if j['id']==str(abandoned['id']))
    assert job['status']=='ready'
    assert job['versions'][0]['payload']['language']=='fr'
    url=LIST+'/'+job['id']+'/review'
    edited=client.post(url,json={'version':1,'status':'draft','notes':'Note professionnelle fictive.'})
    assert edited.status_code==200,edited.text
    approved=client.post(url,json={'version':2,'status':'approved','notes':'Note relue.','reason':'Revue synthétique.'})
    assert approved.status_code==200,approved.text
    assert client.post(url,json={'version':2,'status':'rejected','reason':'Ancienne version.'}).status_code==409
    history=next(j for j in client.get(LIST).json()['jobs'] if j['id']==job['id'])['versions']
    assert [(v['version'],v['status']) for v in history]==[(3,'approved'),(2,'draft'),(1,'draft')]
    assert client.get(LIST+'/'+job['id']).json()['versions']==history
    assert client.get(LIST.replace(CASE,'CDIS-025')+'/'+job['id']).status_code==404
    with transaction(principal='admin') as db:
        db.execute(text('UPDATE roadmaps SET version=version+1 WHERE case_id=:case'),{'case':CASE})
    try:
        historical=next(j for j in client.get(LIST).json()['jobs'] if j['id']==job['id'])
        assert historical['status']=='stale' and historical['versions'][0]['status']=='approved'
    finally:
        with transaction(principal='admin') as db:
            db.execute(text('UPDATE roadmaps SET version=version-1 WHERE case_id=:case'),{'case':CASE})
    login(client,'p5')
    assert client.get(LIST).status_code==404
    assert client.get(LIST+'/'+job['id']).status_code==404
    assert client.post(url,json={'version':3,'status':'draft'}).status_code==404
    with transaction(principal='admin') as db:
        assert one(db,'SELECT count(*) AS total FROM planned_interventions')['total']==plan


def test_kev_unavailable_and_abstention_are_explicit(client,monkeypatch):
    enable(monkeypatch,ai='local',draft='gemma4',ranker='kev_pilot')
    login(client)
    def unavailable(*args):
        raise LocalModelError('LOCAL_MODEL_UNAVAILABLE')
    monkeypatch.setattr(recommendations.gateway,'rank_activities',unavailable)
    assert generate(client)['status']=='model_unavailable'

    def abstains(language, context, candidates):
        assert 'child_code' not in context and 'narrative' not in context
        assert all(c['id'].startswith('ACT-') for c in candidates)
        return {'model_revision':'synthetic-test','result':{'adapter_revision':'synthetic-test',
            'distribution':{**{c['id']:0.0 for c in candidates},ABSTAIN:1.0}}}
    monkeypatch.setattr(recommendations.gateway,'rank_activities',abstains)
    assert generate(client,'ar',request='narrative')['status']=='abstained'


def test_project_request_returns_one_detailed_document_not_activity_cards(client,monkeypatch):
    enable(monkeypatch,ai='demo',draft='demo')
    login(client)
    response=generate(client,'fr',stageId=None,contextId='educational-project',
                      request='Préparer un projet individualisé détaillé pour soutenir la coopération.')
    assert response['status']=='completed'
    assert len(response['recommendations'])==1
    assert response['draftJobs']==[]
    proposal=response['recommendations'][0]
    assert proposal['kind']=='resource'
    document=proposal['document']
    assert document['kind']=='program-outline' and document['stage']==3
    assert document['childCode']
    paragraphs=' '.join(value['fr'] for section in document['sections']
                        for value in section['paragraphs']+section['bullets'])
    assert len(paragraphs.split())>=240
    assert 'coopération' in paragraphs
    assert client.post('/api/v1/recommendations/generate',json=request('fr',
        stageId=2,contextId='educational-project')).status_code==404


def test_objective_confirmation_updates_only_the_authorized_roadmap(client):
    login(client)
    goal_id=request()['goalIds'][0]
    with transaction(principal='admin') as c:
        initial=one(c,'SELECT version,payload FROM roadmaps WHERE case_id=:case',case=CASE)
    path=f'/api/v1/cases/{CASE}/roadmap/objectives/{goal_id}'
    response=client.patch(path,json={'confirmed':False})
    assert response.status_code==200,response.text
    version=response.json()['roadmapVersion']
    assert version==initial['version']+1
    assert not next(goal for goal in response.json()['goals'] if goal['id']==goal_id)['confirmed']
    assert client.patch(path,json={'confirmed':False}).json()['roadmapVersion']==version
    assert client.patch(path.rsplit('/',1)[0]+'/unknown',json={'confirmed':True}).status_code==404
    restored=client.patch(path,json={'confirmed':True}).json()
    goal=next(goal for goal in restored['goals'] if goal['id']==goal_id)
    assert goal['confirmedBy']=='p3' and goal['confirmedAt']
    with transaction(principal='admin') as c:
        assert one(c,'SELECT payload FROM roadmaps WHERE case_id=:case',case=CASE)['payload']==initial['payload']
    login(client,'p5')
    assert client.patch(path,json={'confirmed':False}).status_code==404


def test_add_objective_is_a_focused_authorized_command(client):
    login(client)
    case_id='CDIS-025'
    path=f'/api/v1/cases/{case_id}/roadmap/objectives'
    body={'skill':'autonomy','description':{'ar':'الاستقلالية','fr':'Autonomie'}}
    with transaction(principal='admin') as c:
        case=one(c,'SELECT payload FROM cases WHERE id=:id',id=case_id)['payload']
        initial=one(c,'SELECT payload,version FROM roadmaps WHERE case_id=:id',id=case_id)
    created=client.post(path,json=body)
    assert created.status_code==200,created.text
    projection=created.json()
    goal=next(goal for goal in projection['goals'] if goal['skill']=='autonomy')
    assert not goal['confirmed'] and goal['dueDate']==case['nextDue']
    assert projection['roadmapVersion']==initial['version']+1
    assert client.post(path,json=body).status_code==409
    with transaction(principal='admin') as c:
        assert one(c,'SELECT payload FROM roadmap_objectives WHERE id=:id',id=goal['id'])['payload']==goal
        assert one(c,'SELECT payload FROM roadmaps WHERE case_id=:id',id=case_id)['payload']==initial['payload']
    login(client,'p5')
    assert client.post(path,json=body).status_code==404


def test_revocation_hides_existing_jobs_and_blocks_processing(client,monkeypatch):
    enable(monkeypatch,ai='demo',draft='demo')
    login(client)
    result=generate(client,'ar')
    assert result['draftJobs']
    with transaction(principal='admin') as db:
        db.execute(text("""UPDATE group_assignment_scopes SET revoked_at=now()
            WHERE group_assignment_id='p3-group-a' AND scope_code='roadmap.read'"""))
    try:
        assert not client.get(LIST).json()['jobs']
        assert client.get(LIST+'/'+result['draftJobs'][0]).status_code==404
        drain()
        with transaction(principal='admin') as db:
            assert not one(db,"""SELECT id FROM activity_draft_jobs WHERE id::text=ANY(:ids) AND status='ready'""",
                ids=result['draftJobs'])
    finally:
        with transaction(principal='admin') as db:
            db.execute(text("""UPDATE group_assignment_scopes SET revoked_at=NULL
                WHERE group_assignment_id='p3-group-a' AND scope_code='roadmap.read'"""))


@pytest.mark.parametrize('language', ['ar','fr'])
def test_gemma_reuses_approved_archive_and_validates_guidance(client,monkeypatch,language):
    enable(monkeypatch,ai='local',draft='gemma4',ranker='kev_pilot')
    login(client)
    def ranking(lang, context, candidates):
        assert lang==language
        return {'model_revision':'synthetic-test','result':{'adapter_revision':'synthetic-test',
            'distribution':{**{c['id']:1/len(candidates) for c in candidates},ABSTAIN:0.0}}}
    monkeypatch.setattr(recommendations.gateway,'rank_activities',ranking)
    calls={}
    invalid_ids=set()
    def draft(**data):
        assert set(data)=={'activity_id','language','goal_skills','excerpts','repair','enrich','related_excerpts','session'}
        assert data['language']==language
        assert data['enrich'] and data['related_excerpts'] and data['session']['participants']==1
        key=data['activity_id']
        calls[key]=calls.get(key,0)+1
        if not invalid_ids:
            invalid_ids.add(key)
        verbs=['ابدأ','حضّر','لاحظ','كيّف','اختتم'] if language=='ar' else ['Préparer','Commencer','Adapter','Observer','Terminer']
        text = ('النشاط بعرض التعليمات شفهياً ثم أتح للمشاركين وقتاً للسؤال واختيار دور مناسب. '
                'قدّم مثالاً عملياً وامنح الجميع فرصة للتجربة وسجّل المقترحات لحوار قصير في ختام الجلسة مع مراجعة الأفكار الرئيسية.'
                if language=='ar' else
                'la séance en présentant les consignes et en laissant quelques instants pour choisir un rôle. '
                'Proposer une démonstration, donner du temps pour essayer et relever les remarques pour le bilan.')
        phrases=[f'{verb} {text}' for verb in verbs]
        answer={'activity_id':key,'language':language,'steps':list(range(min(3,len(data['excerpts'])))),
                'related_step':0,'guidance':dict(zip(GUIDANCE_FIELDS,phrases))}
        if key in invalid_ids:
            answer['guidance']['facilitation'] = 'Donner un exemple concret.' if language=='ar' else 'قدّم مثالاً واضحاً أولاً.'
        return {'model_revision':GEMMA_ARTIFACT['revision'],'result':answer}
    monkeypatch.setattr(recommendations.gateway,'activity_draft',draft)
    result=generate(client,language,projectLanguageHint=language)
    drain()
    jobs=[j for j in client.get(LIST).json()['jobs'] if j['id'] in result['draftJobs']]
    assert jobs and all(j['mode']=='gemma4' for j in jobs)
    assert any(j['status']=='failed' for j in jobs)
    assert all(count==(2 if key in invalid_ids else 1) for key,count in calls.items())
    ready=[j['versions'][0]['payload'] for j in jobs if j['status']=='ready']
    assert ready and all(p['language']==language and set(p['guidance'])==set(GUIDANCE_FIELDS) and
                         p['related_activity']['source']['path']!=p['source']['path'] for p in ready)
