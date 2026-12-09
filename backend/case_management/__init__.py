"""Canonical case projections and explicit, authorized business mutations."""
import hashlib,json,uuid
from datetime import date,datetime,timezone
from fastapi import HTTPException
from sqlalchemy import text
from ..db import rows,one
from ..authorization import AuthorizationService
from ..events import audit,publish
from ..seed import record,insert,form_category
from ..config import settings
from ..privacy import ChildPrivacyService,ChildIdentityService,ChildSummaryDTO,can_read_identity_details
from dataclasses import asdict

def now():return datetime.now(timezone.utc).isoformat()
def uid(prefix):return prefix+'-'+uuid.uuid4().hex
def bi(ar,fr):return {'ar':ar,'fr':fr}
def error(code,status=422):raise HTTPException(status,detail={'code':code})
def payloads(c,table):return [r['payload'] for r in rows(c,f'SELECT payload FROM {table} ORDER BY id')]

def _case_projection(c,row):
    case=dict(row['payload']);case['goals']=[];case['projectNotes']='';case['decisions']=[]
    child={k:'' for k in ['address','phone','school','education','father','mother']};child.update(row['child']);child['familyId']='';child['preferences']=[]
    for p in rows(c,'SELECT payload FROM case_profiles WHERE case_id=:id',id=row['id']):child.update(p['payload'])
    child.update(asdict(ChildSummaryDTO(row['child_id'],row['child_code'])))
    child.update(name=bi(row['child_code'],row['child_code']),birthDate='',birthplace='',gender='',address='',phone='',father='',mother='',school='')
    case['goals']=[goal['payload'] for goal in rows(c,'SELECT payload FROM roadmap_objectives WHERE case_id=:id ORDER BY id',id=row['id'])]
    roadmap=one(c,'SELECT payload,version FROM roadmaps WHERE case_id=:id',id=row['id'])
    if roadmap:case['projectNotes']=roadmap['payload'].get('notes','');case['roadmapVersion']=roadmap['version']
    return case,child


def _case_events(c,stages,case_id=None):
    events=[]
    for table in ['observations','initial_assessments','professional_notes','intervention_events','case_status_history']:
        filters='WHERE case_id=:case_id' if case_id else ''
        for row in rows(c,f'SELECT id,case_id,author_id,created_at,payload FROM {table} {filters} ORDER BY created_at',case_id=case_id):
            if not one(c,'SELECT authz.journey_source_allowed(:case,:kind,:id) AS ok',case=row['case_id'],kind=table,id=row['id'])['ok']:continue
            p=row['payload']
            events.append(p if 'type' in p and 'title' in p else {'id':row['id'],'caseId':row['case_id'],'professionalId':row['author_id'],'date':row['created_at'].isoformat(),'type':'observation','title':bi('مساهمة مهنية','Contribution professionnelle'),'note':p.get('note',''),'stage':stages[row['case_id']]})
    return events


def case_folder(c,e,case_id):
    policy=AuthorizationService(c,e)
    policy.require_case(case_id)
    row=one(c,'''SELECT ca.id,ca.child_id,ca.payload,ch.payload AS child,ch.child_code
        FROM cases ca JOIN children ch ON ch.id=ca.child_id WHERE ca.id=:case_id''',case_id=case_id)
    if not row:
        policy.deny('case')
    case,child=_case_projection(c,row)
    events=_case_events(c,{case_id:case['stage']},case_id)
    submissions=[r['payload'] for r in rows(c,'''SELECT v.payload FROM document_versions v
        JOIN documents d ON d.id=v.document_id WHERE d.case_id=:case_id AND v.form_id IS NOT NULL ORDER BY v.id''',case_id=case_id)]
    audit(c,e.employee_id,'case.read','case',case_id)
    projected=ChildPrivacyService(c).project(dict(cases=[case],children=[child],events=events,submissions=submissions))
    return {'case':projected['cases'][0],'child':projected['children'][0],
            'observations':projected['events'],'documents':projected['submissions']}


def workspace(c,e,*,export=False):
    """Assemble the workspace for the API privacy boundary."""
    policy=AuthorizationService(c,e)
    cases=[];child_projections={};access={};templates={}
    recommendation_templates=rows(c,'SELECT * FROM recommendation_templates ORDER BY id')
    for row in rows(c,'SELECT ca.id,ca.child_id,ca.payload,ch.payload AS child,ch.child_code FROM cases ca JOIN children ch ON ch.id=ca.child_id ORDER BY ca.id'):
        case,child=_case_projection(c,row)
        cases.append(case)
        if case['status']=='active' or row['child_id'] not in child_projections:child_projections[row['child_id']]=child
        categories=rows(c,"""SELECT category,authz.case_allowed(:case,category,'read') AS readable,
            authz.case_allowed(:case,category,'write') AS writable
            FROM unnest(CAST(:categories AS text[])) AS category""",case=row['id'],
            categories=['general','social','psychological','educational','assessment','roadmap','administrative'])
        access[row['id']]={'categories':{value['category']:{'read':bool(value['readable']),'write':bool(value['writable'])}
                                          for value in categories}}
        form_access=rows(c,"""WITH forms AS (
            SELECT id,category,active,(:case || '-' || id) AS document, payload->'stages'->>0 AS first_stage,
                   CASE WHEN category='psychological' THEN 3 ELSE 1 END AS sensitivity FROM form_definitions
            ) SELECT f.id,authz.record_allowed(:case,f.category,f.sensitivity,f.document,'read') AS readable,
                :case_active AND authz.record_allowed(:case,f.category,f.sensitivity,f.document,'write') AND (f.active OR
                EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (COALESCE(payload->>'stage',f.first_stage)) status,author_id
                    FROM document_versions WHERE document_id=f.document AND COALESCE(payload->>'cycle','1')=:cycle
                    ORDER BY COALESCE(payload->>'stage',f.first_stage),version DESC) latest
                    WHERE latest.status='draft' AND latest.author_id=:employee)) AS writable FROM forms f ORDER BY f.id""",
                case=row['id'],case_active=case['status']=='active',employee=e.employee_id,cycle=str(case.get('cycle',1)))
        access[row['id']]['forms']={value['id']:bool(value['readable']) for value in form_access}
        access[row['id']]['formWrites']={value['id']:bool(value['writable']) for value in form_access}
        identity={op:bool(one(c,'SELECT authz.identity_permitted(:case,:operation) AS ok',case=row['id'],operation=op)['ok']) for op in ('read','write')}
        access[row['id']]['identity']={'display':identity['read'],'read':can_read_identity_details(c,row['id']),'write':identity['write']}
        templates[row['id']]=[t['payload'] for t in recommendation_templates if policy.can_use_recommendation_template(
            row['id'],t,case_status=case['status'],case_access=access[row['id']]['categories'])]
    children=list(child_projections.values())
    case_ids=[x['id'] for x in cases]
    events=_case_events(c,{case['id']:case['stage'] for case in cases})
    sessions=[]
    for s in rows(c,'SELECT id,payload FROM activity_sessions ORDER BY id'):
        sessions.append({**s['payload'],'participants':[p['payload'] for p in rows(c,'SELECT payload FROM session_participants WHERE session_id=:id ORDER BY case_id',id=s['id'])]})
    catalogue=rows(c,'SELECT id,kind,payload FROM interventions ORDER BY id')
    submissions=[r['payload'] for r in rows(c,"""SELECT v.payload FROM document_versions v
        JOIN documents d ON d.id=v.document_id WHERE v.form_id IS NOT NULL
        AND (NOT :export OR authz.case_allowed(d.case_id,d.category,'read')) ORDER BY v.id""",export=export)]
    # Access fingerprint derives from live authoritative scope, not search indexes.
    group_state=[dict(r) for r in rows(c,'SELECT id,group_id,case_id,membership_status,valid_to FROM child_group_memberships ORDER BY id')]
    fingerprint=hashlib.sha256(json.dumps([e.employee_id,case_ids,access,templates,[s['id'] for s in submissions],group_state],sort_keys=True,default=str).encode()).hexdigest()
    recommendations=[]
    for r in rows(c,'SELECT rc.id,rc.payload FROM recommendation_candidates rc WHERE rc.intervention_id IS NOT NULL ORDER BY id'):
        feedback=one(c,'SELECT status,reason FROM recommendation_feedback WHERE candidate_id=:id ORDER BY created_at DESC LIMIT 1',id=r['id'])
        if feedback:recommendations.append({**r['payload'],'status':{'ACCEPTED':'accepted','MODIFIED':'accepted','REJECTED':'rejected','DEFERRED':'deferred'}[feedback['status']],'feedback':feedback['reason']})
    roadmap_history=[{'id':r['id'],'caseId':r['case_id'],'version':r['version'],'date':r['created_at'].isoformat(),'authorId':r['author_id']} for r in rows(c,'SELECT id,case_id,version,created_at,author_id FROM roadmap_versions ORDER BY created_at DESC')]
    planned=[{'id':r['id'],'caseId':r['case_id'],**r['payload']} for r in rows(c,'SELECT id,case_id,payload FROM planned_interventions ORDER BY created_at DESC')]
    professionals=rows(c,"""SELECT CASE WHEN id=:employee THEN payload ELSE
        jsonb_build_object('id',id,'name',payload->'name','role',payload->'role','centerId',payload->'centerId')
        END AS payload FROM employees WHERE id=:employee OR NOT (authz.has_role('regional_admin') OR authz.has_role('national_admin'))
        ORDER BY id""",employee=e.employee_id)
    form_catalogue = [dict(row) for row in rows(c,'''SELECT v.definition, coalesce(f.active AND f.version=v.version,false) AS current
        FROM form_definition_versions v LEFT JOIN form_definitions f ON f.id=v.form_id ORDER BY v.form_id,v.version DESC''')]
    return dict(schemaVersion=1,demoDate='2026-11-16',children=children,families=payloads(c,'families'),centers=payloads(c,'centres'),professionals=[r['payload'] for r in professionals],assignments=[{'caseId':i,'professionalId':e.employee_id} for i in case_ids],cases=cases,events=events,submissions=submissions,activities=[r['payload'] for r in catalogue if r['kind']=='activity'],resources=[r['payload'] for r in catalogue if r['kind']=='resource'],partners=payloads(c,'partner_structures'),sessions=sessions,recommendations=recommendations,appointments=payloads(c,'appointments'),tasks=payloads(c,'tasks'),integrations=[],transfers=[],posts=[],conversations=[],searchHistory=[],searchHistories={},backend={'access':access,'templates':templates,'formCatalogue':form_catalogue,'fingerprint':fingerprint,'authority':'server','roadmapHistory':roadmap_history,'plannedInterventions':planned,'documentMetadata':[dict(r) for r in rows(c,'SELECT * FROM authz.document_metadata()')]})

def event(c,e,case_id,kind,title,note='',source=None,category='educational'):
    case=one(c,'SELECT payload FROM cases WHERE id=:id',id=case_id)
    item={'id':uid('event'),'caseId':case_id,'date':now(),'type':kind,'title':title,'note':note,'professionalId':e.employee_id,'stage':case['payload']['stage'],'sourceId':source}
    record(c,'intervention_events',item['id'],case_id,item,category,e.employee_id,source=source)

def create_case(c, e, body):
    policy = AuthorizationService(c, e)
    policy.require_active_session()
    if not policy.capability('cases.create'):
        policy.deny('case')
    today = date.today()
    previous = body.get('existingCaseId')
    if previous is None:
        try:
            born = date.fromisoformat(body['birthDate'])
        except ValueError:
            error('INVALID_CHILD')
        age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
        if born > today or age >= 18 or not body['name']['ar'].strip():
            error('INVALID_CHILD')
    result = one(c, '''SELECT authz.register_case(CAST(:session AS uuid),CAST(:admission AS jsonb),
        :previous,:opened_on) AS result''', session=e.session_id, admission=json.dumps(body), previous=previous,
        opened_on=today)['result']
    if result is None:
        policy.deny('case')
    if 'error' in result:
        error(result['error'], 409)
    publish(c, e.employee_id, 'CASE_CREATED', result['id'])
    audit(c, e.employee_id, 'case.create', 'case', result['id'])
    code = result['child_code']
    return {**result, 'child_code_pending': not (len(code) == 8 and code.isascii() and code.isdigit())}

def form_write_context(c,e,body,*,lock=False):
    case_id=body['caseId'];form_id=body['formId'];policy=AuthorizationService(c,e)
    form=one(c,'SELECT category FROM form_definitions WHERE id=:id',id=form_id)
    if not form:policy.deny('form')
    category=form['category'];did=case_id+'-'+form_id
    if not one(c,"SELECT authz.record_allowed(:case,:cat,:s,:id,'write') AS ok",case=case_id,cat=category,s=3 if category=='psychological' else 1,id=did)['ok']:policy.deny('form')
    # Serialize the document write with other edits, and pin new versions to the publication read here.
    if lock:
        c.execute(text('SELECT pg_advisory_xact_lock(hashtextextended(:id,0))'),{'id':did})
        c.execute(text('SELECT pg_advisory_xact_lock_shared(hashtextextended(:id,0))'),{'id':'template:'+form_id})
    case=one(c,'SELECT payload,centre_id FROM cases WHERE id=:id',id=case_id)
    if not case:policy.deny('form')
    if case['payload']['status']!='active':error('INACTIVE_CASE',409)
    template=one(c,'SELECT payload,active FROM form_definitions WHERE id=:id',id=form_id)
    stages=template['payload']['stages']
    default_stage=case['payload']['stage'] if case['payload']['stage'] in stages else stages[0]
    stage=body.get('stage',default_stage)
    cycle=case['payload'].get('cycle',1)
    if body.get('cycle',cycle)!=cycle:error('FORM_CONTEXT_CONFLICT',409)
    if stage>=4:error('FORM_STAGE_READ_ONLY',409)
    prior=one(c,"""SELECT id,version,status,author_id,payload->>'definitionVersion' AS definition_version
        FROM document_versions WHERE document_id=:id AND COALESCE(payload->>'stage',:first_stage)=:stage
            AND COALESCE(payload->>'cycle','1')=:cycle ORDER BY version DESC LIMIT 1""",
        id=did,first_stage=str(stages[0]),stage=str(stage),cycle=str(cycle))
    updating=prior and prior['status']=='draft' and prior['author_id']==e.employee_id
    if updating:
        if body.get('id',prior['id'])!=prior['id']:error('FORM_CONTEXT_CONFLICT',409)
        saved_version=prior['definition_version']
        pinned=int(saved_version) if saved_version and saved_version.isascii() and saved_version.isdigit() else None
        form=one(c,"""SELECT definition AS payload FROM form_definition_versions
            WHERE form_id=:id AND (CAST(:version AS integer) IS NULL OR version=:version) ORDER BY version LIMIT 1""",id=form_id,version=pinned)
        if not form:error('FORM_TEMPLATE_VERSION_UNAVAILABLE',409)
    else:
        if not template['active']:error('FORM_TEMPLATE_ARCHIVED',409)
        if 'id' in body and one(c,'SELECT id FROM document_versions WHERE id=:id',id=body['id']):error('FORM_CONTEXT_CONFLICT',409)
        form=template
    definition=form['payload']
    if stage not in definition['stages']:error('FORM_CONTEXT_CONFLICT',409)
    if body.get('definitionVersion') not in (None,definition['version']):error('FORM_TEMPLATE_VERSION_CONFLICT',409)
    return case, category, did, stage, cycle, prior, updating, definition

def save_form(c,e,body):
    case_id=body['caseId'];form_id=body['formId']
    case,category,did,stage,cycle,prior,updating,definition=form_write_context(c,e,body,lock=True)
    fields=[f for section in definition['sections'] for f in section['fields']];values=dict(body['values'])
    protected={'name','birthDate','birthplace','gender','address','phone','father','mother','school'}
    code=one(c,'SELECT ch.child_code FROM children ch JOIN cases ca ON ca.child_id=ch.id WHERE ca.id=:id',id=case_id)['child_code']
    for f in fields:
        if f.get('shared') in protected:values[f['key']]=code if f['shared']=='name' else ''
    allowed={f['key'] for f in fields}
    if set(values)-allowed:error('UNKNOWN_FORM_FIELD')
    for field in fields:
        if field['key'] not in values:continue
        value=values[field['key']];kind=field['type']
        if kind in ('text','textarea','date','time','select','radio') and not isinstance(value,str):error('INVALID_FORM_VALUE')
        if kind=='number' and not isinstance(value,(int,float,str)):error('INVALID_FORM_VALUE')
        if kind in ('multi','table') and not isinstance(value,list):error('INVALID_FORM_VALUE')
        if isinstance(value,str) and len(value)>16000:error('FORM_FIELD_TOO_LONG')
        if field.get('options') and kind in ('select','radio') and value and value not in [o['value'] for o in field['options']]:error('INVALID_FORM_OPTION')
        if int(form_id[1:])>=16 or definition['version']>1:
            if kind=='multi' and any(not isinstance(option,str) or option not in {o['value'] for o in field.get('options',[])} for option in value):error('INVALID_FORM_OPTION')
            if kind=='table':
                columns={column['key'] for column in field['columns']}
                if len(value)>250 or any(not isinstance(row,dict) or set(row)-columns or any(not isinstance(cell,str) or len(cell)>16000 for cell in row.values()) for row in value):error('INVALID_FORM_VALUE')
    if body['status']!='draft':
        for f in fields:
            if f.get('condition') and values.get(f['condition']['field'])!=f['condition']['value']:continue
            if f.get('required') and f.get('shared') not in protected and values.get(f['key']) in (None,'',[],{}):error('REQUIRED_FORM_FIELD')
    doc=one(c,'SELECT id FROM documents WHERE id=:id',id=did)
    if not doc:insert(c,'documents',{'id':did,'case_id':case_id,'centre_id':case['centre_id'],'category':category,'sensitivity':3 if category=='psychological' else 1,'title':definition['title'],'approval_status':'DRAFT','created_by':e.employee_id})
    version=prior['version'] if updating else one(c,'SELECT COALESCE(MAX(version),0)+1 AS next FROM document_versions WHERE document_id=:id',id=did)['next']
    vid=prior['id'] if updating else body.get('id',uid('document'))
    item={'id':vid,'caseId':case_id,'formId':form_id,'values':values,'status':body['status'],'date':now(),'authorId':e.employee_id,'version':version,'definitionVersion':definition['version'],'stage':stage,'cycle':cycle}
    raw=json.dumps(item,ensure_ascii=False,sort_keys=True).encode();sha=hashlib.sha256(raw).hexdigest();relative=f'{uuid.uuid4().hex}.json'
    settings.private_path.mkdir(parents=True,exist_ok=True);(settings.private_path/relative).write_bytes(raw)
    if updating:c.execute(text('UPDATE document_versions SET payload=CAST(:p AS jsonb),status=:status,storage_reference=:ref,sha256=:sha WHERE id=:id'),{'p':json.dumps(item),'status':body['status'],'ref':relative,'sha':sha,'id':vid})
    else:insert(c,'document_versions',{'id':vid,'document_id':did,'case_id':case_id,'form_id':form_id,'version':version,'language':body['language'],'status':body['status'],'author_id':e.employee_id,'payload':item,'storage_reference':relative,'sha256':sha},ignore_conflicts=False)
    publish(c,e.employee_id,'DOCUMENT_VERSION_CREATED',vid,version)
    if body['status']=='validated':c.execute(text('SELECT authz.mark_document_approved(:id)'),{'id':did})
    audit(c,e.employee_id,'form.save','document_version',vid,status=body['status'],version=version)
    return {'id':vid,'version':version,'definitionVersion':definition['version']}

def update_roadmap(c,e,case_id,goals,notes,expected_version):
    policy=AuthorizationService(c,e);policy.require_case(case_id,'roadmap','write')
    row=one(c,'SELECT id,payload,version FROM roadmaps WHERE case_id=:id FOR UPDATE',id=case_id)
    if not row or row['version']!=expected_version:error('VERSION_CONFLICT',409)
    existing={r['id']:r for r in rows(c,'SELECT id,payload FROM roadmap_objectives WHERE case_id=:id',id=case_id)}
    if set(existing)-{g['id'] for g in goals}:error('OBJECTIVES_MUST_BE_HISTORIZED')
    for goal in goals:
        previous=existing.get(goal['id']);g=dict(goal)
        if g.get('confirmed') and (not previous or not previous['payload'].get('confirmed')):g.update(confirmedBy=e.employee_id,confirmedAt=now())
        elif previous:
            for key in ['confirmedBy','confirmedAt']:
                if key in previous['payload']:g[key]=previous['payload'][key]
        if previous:c.execute(text('UPDATE roadmap_objectives SET payload=CAST(:p AS jsonb),author_id=:e,version=version+1,updated_at=now() WHERE id=:id'),{'p':json.dumps(g),'e':e.employee_id,'id':g['id']})
        else:record(c,'roadmap_objectives',g['id'],case_id,g,'roadmap',e.employee_id,roadmap_id=row['id'])
    version=row['version']+1
    c.execute(text("UPDATE roadmaps SET payload=CAST(:p AS jsonb),version=:v,author_id=:e,updated_at=now() WHERE id=:id"),{'p':json.dumps({'notes':notes}),'v':version,'e':e.employee_id,'id':row['id']})
    record(c,'roadmap_versions',uid('roadmap-version'),case_id,{'notes':notes,'goals':goals},'roadmap',e.employee_id,status='APPROVED',version=version,roadmap_id=row['id'])
    event(c,e,case_id,'goal',bi('مراجعة مهنية للخطة','Révision professionnelle du plan'),source=row['id'],category='roadmap')
    publish(c,e.employee_id,'ROADMAP_UPDATED',row['id'],version);audit(c,e.employee_id,'roadmap.update','roadmap',row['id'],version=version)
    return {'version':version}

def editable_roadmap(c,e,case_id):
    policy=AuthorizationService(c,e)
    policy.require_case(case_id,'roadmap','write')
    case=one(c,"SELECT payload FROM cases WHERE id=:id AND payload->>'status'='active'",id=case_id)
    if not case:
        error('INACTIVE',409)
    roadmap=one(c,'SELECT payload,version FROM roadmaps WHERE case_id=:id FOR UPDATE',id=case_id)
    if not roadmap:
        policy.deny('roadmap')
    return case['payload'],roadmap,roadmap_goals(c,case_id)

def roadmap_goals(c,case_id):
    return [r['payload'] for r in rows(c,'SELECT payload FROM roadmap_objectives WHERE case_id=:id ORDER BY id',id=case_id)]

def roadmap_result(c,goals,notes,version):
    return ChildPrivacyService(c).project({'goals':goals,'projectNotes':notes,'roadmapVersion':version})

def confirm_goal(c,e,case_id,goal_id,confirmed):
    _,roadmap,goals=editable_roadmap(c,e,case_id)
    target=next((goal for goal in goals if goal['id']==goal_id),None)
    if target is None:
        AuthorizationService(c,e).deny('roadmap_goal')
    version=roadmap['version']
    notes=roadmap['payload'].get('notes','')
    if target['confirmed'] != confirmed:
        target['confirmed']=confirmed
        version=update_roadmap(c,e,case_id,goals,notes,version)['version']
        goals=roadmap_goals(c,case_id)
    return roadmap_result(c,goals,notes,version)

def add_goal(c,e,case_id,skill,description):
    case,roadmap,goals=editable_roadmap(c,e,case_id)
    if len(goals)>=50 or any(goal['skill']==skill for goal in goals):
        error('OBJECTIVE_ALREADY_PRESENT_OR_LIMIT',409)
    goals.append({'id':uid('goal'),'skill':skill,'description':description,'confirmed':False,
                  'dueDate':case.get('nextDue','')})
    notes=roadmap['payload'].get('notes','')
    version=update_roadmap(c,e,case_id,goals,notes,roadmap['version'])['version']
    return roadmap_result(c,roadmap_goals(c,case_id),notes,version)

def add_observation(c,e,case_id,note,category):
    policy=AuthorizationService(c,e);policy.require_case(case_id,category,'write')
    case=one(c,'SELECT payload FROM cases WHERE id=:id',id=case_id)['payload']
    key=uid('observation');record(c,'observations',key,case_id,{'note':note,'stage':case['stage'],'cycle':case.get('cycle',1)},category,e.employee_id,sensitivity=3 if category=='psychological' else 1)
    publish(c,e.employee_id,'OBSERVATION_CREATED',key);audit(c,e.employee_id,'observation.create','observation',key)
    return {'id':key}

def update_identity(c,e,case_id,changes):
    return ChildIdentityService(c,e).update(case_id,changes)
