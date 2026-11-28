"""Versioned form definitions, with source validation before administrative writes."""
from datetime import datetime
import json
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

from . import administration_context
from ..db import one, rows


router = APIRouter(prefix='/templates')
FORM_KEY_PATTERN = r'^F(0[1-9]|[1-9][0-9])$'
FormKey = Annotated[str, StringConstraints(pattern=FORM_KEY_PATTERN)]
FieldKey = Annotated[str, StringConstraints(pattern=r'^[A-Za-z][A-Za-z0-9_\-]{0,79}$')]
ColumnKey = Annotated[str, StringConstraints(pattern=r'^[A-Za-z0-9][A-Za-z0-9_\-]{0,79}$')]
SourceReference = Annotated[str, StringConstraints(min_length=1,max_length=350)]
Category = Literal['administrative','assessment','educational','psychological','roadmap','social']
FieldType = Literal['text','textarea','number','date','time','select','radio','checkbox','multi','table','matrix']
Role = Literal['administration','educator','psychologist','social']
Decision = Literal['publish','archive','restore']


class TemplateModel(BaseModel):
    model_config = ConfigDict(extra='forbid',str_strip_whitespace=True)


class TemplateLabel(TemplateModel):
    ar: str = Field(min_length=1,max_length=500)
    fr: str = Field(min_length=1,max_length=500)


class Option(TemplateModel):
    value: str = Field(min_length=1,max_length=100)
    label: TemplateLabel


class Column(TemplateModel):
    key: ColumnKey
    label: TemplateLabel
    type: FieldType | None = None


class Condition(TemplateModel):
    field: FieldKey
    value: str = Field(max_length=100)


class TemplateField(TemplateModel):
    key: FieldKey
    label: TemplateLabel
    type: FieldType
    required: bool | None = None
    options: list[Option] | None = Field(default=None,max_length=60)
    shared: FieldKey | None = None
    columns: list[Column] | None = Field(default=None,max_length=30)
    rows: list[TemplateLabel] | None = Field(default=None,max_length=60)
    condition: Condition | None = None
    help: TemplateLabel | None = None
    min: float | None = None
    max: float | None = None
    sourceReference: SourceReference | None = None
    justification: str | None = Field(default=None,min_length=3,max_length=500)


class TemplateSection(TemplateModel):
    id: FieldKey
    title: TemplateLabel
    fields: list[TemplateField] = Field(min_length=1,max_length=100)
    note: TemplateLabel | None = None


class TemplateDefinition(TemplateModel):
    id: FormKey | None = None
    version: int | None = Field(default=None,ge=1)
    title: TemplateLabel
    stages: list[Literal[1,2,3,4,5]] = Field(min_length=1,max_length=5)
    sections: list[TemplateSection] = Field(min_length=1,max_length=30)
    role: Role
    reference: list[SourceReference] = Field(min_length=1,max_length=35)


class Reason(TemplateModel):
    reason: str = Field(min_length=3,max_length=1000)


class TemplateCreate(Reason):
    form_id: FormKey
    category: Category | None = None
    definition: TemplateDefinition


class TemplateUpdate(Reason):
    definition: TemplateDefinition
    expected_updated_at: AwareDatetime


def invalid_definition(code='INVALID_FORM_TEMPLATE'):
    raise HTTPException(422,detail={'code':code})


def validate_definition(connection, form_id, definition, category=None):
    published = one(connection,'SELECT payload,category FROM form_definitions WHERE id=:id',id=form_id)
    if published and (definition['role'] != published['payload']['role'] or category and category != published['category']):
        invalid_definition('FORM_TEMPLATE_POLICY_IMMUTABLE')
    if not published and not category:
        invalid_definition('FORM_TEMPLATE_CATEGORY_REQUIRED')
    sources = {row['reference'] for row in rows(connection,'''SELECT DISTINCT jsonb_array_elements_text(definition->'reference') AS reference
       FROM form_definition_versions WHERE status IN ('published','archived')
       UNION SELECT source_reference FROM institutional_sources WHERE status IN ('APPROVED','DEMO_APPROVED')''')}
    references = set(definition['reference'])
    if references - sources:
        invalid_definition('FORM_TEMPLATE_SOURCE_UNAVAILABLE')
    sections = definition['sections']
    fields = {field['key']:(section['id'],field) for section in sections for field in section['fields']}
    if len(definition['stages']) != len(set(definition['stages'])) or len(sections) != len({s['id'] for s in sections}) or len(fields) != sum(len(s['fields']) for s in sections):
        invalid_definition('DUPLICATE_FORM_TEMPLATE_KEY')
    baseline = {field['key']:(section['id'],field) for section in (published['payload']['sections'] if published else ()) for field in section['fields']}
    for key,(section_id,field) in fields.items():
        old_section,old_field = baseline.get(key,(None,{}))
        if field.get('shared') != old_field.get('shared'):
            invalid_definition('FORM_TEMPLATE_SHARED_FIELD_IMMUTABLE')
        structure = {k:v for k,v in field.items() if k not in ('sourceReference','justification')}
        old_structure = {k:v for k,v in old_field.items() if k not in ('sourceReference','justification')}
        if (section_id,structure) != (old_section,old_structure) and (field.get('sourceReference') not in references or not field.get('justification')):
            invalid_definition('FORM_FIELD_SOURCE_REQUIRED')
        if field.get('sourceReference') and field['sourceReference'] not in references:
            invalid_definition('FORM_FIELD_SOURCE_REQUIRED')
        options = [option['value'] for option in field.get('options',[])]
        columns = [column['key'] for column in field.get('columns',[])]
        if len(options) != len(set(options)) or len(columns) != len(set(columns)):
            invalid_definition('DUPLICATE_FORM_TEMPLATE_KEY')
        if field['type'] in ('select','radio','multi','matrix') and not options:
            invalid_definition('FORM_FIELD_OPTIONS_REQUIRED')
        if field['type'] == 'matrix' and not field.get('rows') or field['type'] == 'table' and not columns:
            invalid_definition('FORM_FIELD_COLUMNS_REQUIRED')
        if field.get('condition'):
            target = field['condition']['field']
            if target == key or target not in fields:
                invalid_definition('INVALID_FORM_FIELD_CONDITION')
            allowed = fields[target][1].get('options',[])
            if allowed and field['condition']['value'] not in {item['value'] for item in allowed}:
                invalid_definition('INVALID_FORM_FIELD_CONDITION')
    return definition


def template_versions(connection, employee, form_id=None):
    return [dict(row) for row in rows(connection,'''SELECT * FROM authz.admin_template_versions(CAST(:session AS uuid),:id)''',
                                      session=employee.session_id,id=form_id)]


def change_template(connection, employee, form_id, operation, reason, *, version=None, definition=None,
                    category=None, expected_updated_at:datetime|None=None):
    if definition is not None:
        if operation == 'update' and category is None:
            existing = next((row for row in template_versions(connection,employee,form_id) if row['version']==version and row['editable']),None)
            if existing is None:
                raise HTTPException(404,detail={'code':'FORM_TEMPLATE_UNAVAILABLE'})
            category = existing['category']
        validate_definition(connection,form_id,definition,category)
    outcome = one(connection,'''SELECT * FROM authz.admin_change_form_template(CAST(:session AS uuid),:form,:version,
        :operation,CAST(:expected AS timestamptz),:category,CAST(:definition AS jsonb),:reason)''',session=employee.session_id,
        form=form_id,version=version,operation=operation,expected=expected_updated_at,category=category,
        definition=json.dumps(definition,ensure_ascii=False) if definition else None,reason=reason)
    failures = {
        'conflict':(409,'FORM_TEMPLATE_VERSION_CONFLICT'),
        'invalid':(422,'INVALID_FORM_TEMPLATE'),
        'unavailable':(404,'FORM_TEMPLATE_UNAVAILABLE'),
    }
    if outcome['result'] in failures:
        status,code = failures[outcome['result']]
        raise HTTPException(status,detail={'code':code})
    return next(row for row in template_versions(connection,employee,form_id) if row['version']==outcome['changed_version'])


@router.get('')
def catalogue(request:Request):
    with administration_context(request) as (connection,employee):
        return {'templates':template_versions(connection,employee)}


@router.post('',status_code=201)
def create_template(body:TemplateCreate,request:Request):
    with administration_context(request,write=True) as (connection,employee):
        return change_template(connection,employee,body.form_id,'create',body.reason,
                               category=body.category,definition=body.definition.model_dump(exclude_none=True))


@router.patch('/{form_id}/{version}')
def update_template(body:TemplateUpdate,request:Request,form_id:Annotated[str,Path(pattern=FORM_KEY_PATTERN)],
                    version:Annotated[int,Path(ge=1)]):
    with administration_context(request,write=True) as (connection,employee):
        return change_template(connection,employee,form_id,'update',body.reason,version=version,
                               definition=body.definition.model_dump(exclude_none=True),expected_updated_at=body.expected_updated_at)


@router.post('/{form_id}/{version}/{operation}')
def decide_template(body:Reason,request:Request,form_id:Annotated[str,Path(pattern=FORM_KEY_PATTERN)],
                    version:Annotated[int,Path(ge=1)],operation:Decision):
    with administration_context(request,write=True) as (connection,employee):
        return change_template(connection,employee,form_id,operation,body.reason,version=version)
