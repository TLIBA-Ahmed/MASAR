"""Privacy projections; confidential originals never become a browser cache or AI context."""
import json
import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass,asdict
from datetime import date
from functools import lru_cache
from pathlib import Path
from sqlalchemy import text
from fastapi import HTTPException
from ..db import one
from ..authorization import AuthorizationService
from ..events import audit,publish


class PrivacyAccessLogFilter(logging.Filter):
    """HTTP access logs contain method/status, never free text from URLs or queries."""
    def filter(self,record):
        if isinstance(record.args,tuple) and len(record.args)==5:
            client,method,_path,protocol,status=record.args
            record.args=(client,method,'[api]',protocol,status)
        return True

logging.getLogger('uvicorn.access').addFilter(PrivacyAccessLogFilter())


@dataclass(frozen=True)
class ChildSummaryDTO:
    id: str
    child_code: str


@dataclass(frozen=True)
class ChildIdentityDTO:
    child_id: str
    child_code: str
    first_name: dict | None
    last_name: dict | None
    birth_date: str | None
    personal_information: dict
    version: int


@dataclass(frozen=True)
class ChildJourneyDTO:
    child_code: str
    caseId: str
    cycle: int
    checkpoints: list


class ChildPrivacyService:
    def __init__(self,c):self.db=c
    def project(self,value):
        return one(self.db,'SELECT privacy.project(CAST(:value AS jsonb)) AS value',value=json.dumps(value,ensure_ascii=False,default=lambda item:dict(item) if isinstance(item,Mapping) else item.isoformat() if hasattr(item,'isoformat') else str(item)))['value']
    def text(self,value):return self.project(str(value))


_VISIBLE_MASK = re.compile(r'(?<!\S)\[•••\][ \t]+|[ \t]*\[•••\]')


def omit_privacy_marker(value):
    """Format an already protected response without displaying the redaction marker."""
    if isinstance(value,str):
        return _VISIBLE_MASK.sub('',value) if '[•••]' in value else value
    if isinstance(value,list):
        return [omit_privacy_marker(item) for item in value]
    if isinstance(value,dict):
        return {key:omit_privacy_marker(item) for key,item in value.items()}
    return value


@lru_cache(maxsize=1)
def _reference_bundle():
    source=Path(__file__).resolve().parents[2]/'database'/'seed_data'/'demo.json'
    return json.loads(source.read_text(encoding='utf-8'))


@lru_cache(maxsize=1)
def _canonical_forms():
    return {form['id']:form for form in _reference_bundle()['forms']}


@lru_cache(maxsize=1)
def _public_catalogue():
    return {key:{item['id']:item for item in _reference_bundle()['data'][key]}
            for key in ('activities','resources','partners','centers')}


def project_workspace_with_canonical_forms(privacy_service,value):
    """Project protected data once, omitting catalogue fields already known to be public."""
    source_catalogue=value.get('backend',{}).get('formCatalogue') if isinstance(value,dict) else None
    if not isinstance(source_catalogue,list):return privacy_service.project(value)
    work=dict(value)
    form_catalogue=list(source_catalogue)
    work['backend']={**value['backend'],'formCatalogue':form_catalogue}
    public_forms={}
    canonical=_canonical_forms()
    for index,source in enumerate(source_catalogue):
        definition=source.get('definition') if isinstance(source,dict) else None
        if isinstance(definition,dict) and canonical.get(definition.get('id'))==definition:
            public_forms[index]=definition
            form_catalogue[index]={**source,'definition':None}

    public_fields={}
    for key, catalogue in _public_catalogue().items():
        if not isinstance(value.get(key),list):continue
        work[key]=list(value[key])
        for index,source in enumerate(value[key]):
            official=catalogue.get(source.get('id')) if isinstance(source,dict) else None
            if not official:
                continue
            fields={field:official[field] for field in ('name','title','description','region','source')
                    if field in official and source.get(field)==official[field]}
            if fields:
                public_fields[key,index]=fields
                work[key][index]={**source,**dict.fromkeys(fields)}
    projected=privacy_service.project(work)
    for index,definition in public_forms.items():
        projected['backend']['formCatalogue'][index]['definition']=definition
    for (key,index),fields in public_fields.items():
        projected[key][index].update(fields)
    return projected


def preserve_staff_names(db,original,projected):
    """Restore verified staff names on administration account responses.

    Staff surnames can coincide with synthetic child names, which the child
    dictionary would otherwise erase (e.g. "Khaled Jebali" -> "Khaled"). A field
    is restored only when the original value equals the authoritative
    employees record for that id, so no child narrative can ride along.
    """
    pairs=[]
    def collect(source,target):
        if isinstance(source,dict) and isinstance(target,dict):
            if isinstance(source.get('id'),str) and isinstance(source.get('roles'),list):
                pairs.append((source,target))
            for key,item in source.items():
                collect(item,target.get(key))
        elif isinstance(source,list) and isinstance(target,list):
            for item,other in zip(source,target):collect(item,other)
    collect(original,projected)
    if not pairs:return projected
    from ..db import rows
    staff={r['id']:r['payload'] for r in rows(db,'SELECT id,payload FROM employees WHERE id=ANY(:ids)',
                                                 ids=[source['id'] for source,_ in pairs])}
    for source,target in pairs:
        record=staff.get(source['id'])
        if not record:continue
        for field in ('name','specialty'):
            if field in source and source[field]==record.get(field):
                target[field]=source[field]
    return projected


def preserve_journey_labels(projected):
    """Use the public catalogue for fixed workflow labels on journey routes."""
    from ..journey.catalogue import STAGES

    stages={stage['id']:stage for stage in STAGES}
    if 'stage' in projected and 'contextIds' in projected and projected['stage'] in stages:
        projected['title']=stages[projected['stage']]['title']
    checkpoints=projected.get('checkpoints',[])
    if isinstance(projected.get('checkpoint'),dict):
        checkpoints=[projected['checkpoint']]
    for checkpoint in checkpoints:
        reference=stages.get(checkpoint['id'])
        if not reference:
            continue
        checkpoint.update({key:reference[key] for key in ('title','short','description')})
        steps={step['key']:step['title'] for step in reference['substeps']}
        for step in checkpoint.get('substeps',[]):
            if step['key'] in steps:
                step['title']=steps[step['key']]
    return projected


class ChildPseudonymizationService:
    @staticmethod
    def new_code(c):return one(c,'SELECT privacy.new_child_code() AS code')['code']
    @staticmethod
    def summary(c,child_id):
        row=one(c,'SELECT id,child_code FROM children WHERE id=:id',id=child_id)
        return asdict(ChildSummaryDTO(**dict(row))) if row else None


def can_read_identity_details(c,case_id):
    """Detailed identity needs social scope or the registrar's live direct case assignment."""
    return bool(one(c,"""SELECT authz.identity_permitted(:case,'read') AND (
        authz.has_role('social') OR EXISTS (
            SELECT 1 FROM cases ca JOIN case_assignments a ON a.case_id=ca.id
            JOIN assignment_scopes s ON s.case_assignment_id=a.id
            WHERE ca.id=:case AND ca.payload->>'referentId'=authz.employee_id()
              AND a.employee_id=authz.employee_id() AND a.assigned_by=authz.employee_id()
              AND a.role_id IN ('educator','psychologist') AND authz.has_role(a.role_id)
              AND a.assignment_status='ACTIVE' AND a.valid_from<=now()
              AND (a.valid_to IS NULL OR a.valid_to>now())
              AND s.scope_code='child.identity.read' AND s.revoked_at IS NULL
        )) AS allowed""",case=case_id)['allowed'])


class ChildIdentityService:
    def __init__(self,c,e):self.db=c;self.employee=e;self.policy=AuthorizationService(c,e)
    def require(self,case_id,operation='read'):
        self.policy.require_active_session()
        if not one(self.db,'SELECT authz.identity_allowed(:case,:op) AS ok',case=case_id,op=operation)['ok']:self.policy.deny('child_identity')
    def read(self,case_id):
        self.require(case_id)
        if not can_read_identity_details(self.db,case_id):
            self.policy.deny('child_identity')
        r=one(self.db,'SELECT i.*,ch.child_code FROM child_identities i JOIN children ch ON ch.id=i.child_id JOIN cases c ON c.child_id=ch.id WHERE c.id=:id',id=case_id)
        if not r:self.policy.deny('child_identity')
        audit(self.db,self.employee.employee_id,'identity.consult','case',case_id)
        return asdict(ChildIdentityDTO(r['child_id'],r['child_code'],r['first_name'],r['last_name'],r['birth_date'].isoformat() if r['birth_date'] else None,r['personal_information'],r['version']))
    def display(self,case_id):
        self.require(case_id)
        row=one(self.db,"""SELECT i.first_name,i.last_name,i.personal_information->'name' AS name,ch.child_code
            FROM child_identities i JOIN children ch ON ch.id=i.child_id JOIN cases c ON c.child_id=ch.id
            WHERE c.id=:id""",id=case_id)
        if not row:self.policy.deny('child_identity')
        audit(self.db,self.employee.employee_id,'identity.display','case',case_id)
        return {'child_code':row['child_code'],'name':self.display_name(row)}
    @staticmethod
    def display_name(row):
        original=row['name'] if isinstance(row['name'],dict) else {}
        first=row['first_name'] or {}
        last=row['last_name'] or {}
        return {lang:' '.join(part for part in (first.get(lang),last.get(lang)) if part) or original.get(lang,'') for lang in ('ar','fr')}
    def update(self,case_id,changes):
        self.require(case_id,'write')
        permitted={'name','birthDate','birthplace','gender','address','phone','father','mother','school','education','preferences','first_name','last_name'}
        if set(changes)-permitted:raise HTTPException(422,detail={'code':'IMMUTABLE_IDENTITY_RELATION'})
        row=one(self.db,'SELECT i.* FROM child_identities i JOIN cases c ON c.child_id=i.child_id WHERE c.id=:id FOR UPDATE OF i',id=case_id)
        if not row:self.policy.deny('child_identity')
        born=date.fromisoformat(changes['birthDate']) if changes.get('birthDate') else row['birth_date']
        if born and (born>date.today() or (date.today()-born).days>18*366):raise HTTPException(422,detail={'code':'INVALID_CHILD_AGE'})
        info={**row['personal_information'],**changes}
        first=changes.get('first_name',row['first_name']);last=changes.get('last_name',row['last_name'])
        self.db.execute(text('UPDATE child_identities SET personal_information=CAST(:p AS jsonb),birth_date=:born,first_name=CAST(:first AS jsonb),last_name=CAST(:last AS jsonb),version=version+1,updated_at=now() WHERE child_id=:id'),dict(p=json.dumps(info),born=born,first=json.dumps(first) if first else None,last=json.dumps(last) if last else None,id=row['child_id']))
        audit(self.db,self.employee.employee_id,'identity.update','case',case_id,fields=sorted(changes))
        publish(self.db,self.employee.employee_id,'CHILD_IDENTITY_UPDATED',row['child_id'])
        return {'id':case_id}
