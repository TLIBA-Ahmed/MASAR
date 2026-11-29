from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field
from sqlalchemy.exc import IntegrityError

from ..db import one, rows
from ..seed import j
from . import administration_context, check_scope
from .routes import AdminPayload, BilingualLabel, CentreFilter

router=APIRouter(prefix='/api/v1/admin')


class NewGroup(AdminPayload):
    centre_id: str=Field(min_length=1,max_length=64)
    code: str=Field(pattern=r'^[A-Za-z0-9][A-Za-z0-9-]{1,39}$')
    name: BilingualLabel


class GroupUpdate(AdminPayload):
    name: BilingualLabel


class GroupAssignment(AdminPayload):
    group_id: str=Field(min_length=1,max_length=100)
    operation: Literal['assign','revoke']
    scopes: list[str]=Field(default_factory=list,max_length=12)


class ChildCodeCorrection(AdminPayload):
    reference_centre_id: str=Field(min_length=1,max_length=64)
    reason: str=Field(min_length=8,max_length=800)


def group_change(connection, employee, group_id, operation, centre_id=None, code=None, name=None):
    try:
        allowed=one(connection,'''SELECT authz.admin_save_group(CAST(:session AS uuid),:group,:centre,:code,
            CAST(:name AS jsonb),:operation) AS ok''',session=employee.session_id,group=group_id,centre=centre_id,
            code=code,name=j(name) if name else None,operation=operation)['ok']
    except IntegrityError as error:
        if getattr(error.orig,'sqlstate',None)!='23505':raise
        raise HTTPException(409,detail={'code':'ADMINISTRATIVE_GROUP_CODE_EXISTS'}) from error
    if not allowed:raise HTTPException(404,detail={'code':'ADMINISTRATIVE_GROUP_UNAVAILABLE'})
    return {'id':group_id}


@router.get('/groups')
def list_groups(request: Request, centre_id: CentreFilter=None):
    with administration_context(request) as (connection, employee):
        check_scope(connection, employee, None, centre_id)
        groups=rows(connection,'SELECT * FROM authz.admin_group_catalogue(CAST(:session AS uuid),:centre)',
                    session=employee.session_id,centre=centre_id)
        return {'groups':[dict(group) for group in groups]}


@router.post('/groups',status_code=201)
def create_group(body: NewGroup, request: Request):
    with administration_context(request,write=True) as (connection, employee):
        return group_change(connection,employee,'group-'+uuid4().hex,'create',body.centre_id,body.code.upper(),body.name.model_dump())


@router.patch('/groups/{group_id}')
def update_group(group_id: str, body: GroupUpdate, request: Request):
    with administration_context(request,write=True) as (connection, employee):
        return group_change(connection,employee,group_id,'update',name=body.name.model_dump())


@router.post('/groups/{group_id}/archive')
def archive_group(group_id: str, request: Request):
    with administration_context(request,write=True) as (connection, employee):
        return group_change(connection,employee,group_id,'archive')


def group_context(connection,employee,staff_id):
    result=one(connection,'SELECT authz.admin_staff_group_context(CAST(:session AS uuid),:staff) AS details',
               session=employee.session_id,staff=staff_id)['details']
    if result is None:raise HTTPException(404,detail={'code':'ADMINISTRATIVE_USER_UNAVAILABLE'})
    return result


@router.get('/users/{staff_id}/group-assignments')
def list_group_assignments(staff_id: str, request: Request):
    with administration_context(request) as (connection,employee):
        return group_context(connection,employee,staff_id)


@router.post('/users/{staff_id}/group-assignments')
def save_group_assignment(staff_id: str, body: GroupAssignment, request: Request):
    with administration_context(request,write=True) as (connection,employee):
        allowed=one(connection,'''SELECT authz.admin_save_group_assignment(CAST(:session AS uuid),:staff,:group,
            CAST(:scopes AS text[]),:operation) AS ok''',session=employee.session_id,staff=staff_id,group=body.group_id,
            scopes=body.scopes,operation=body.operation)['ok']
        if not allowed:raise HTTPException(404,detail={'code':'ADMINISTRATIVE_ASSIGNMENT_UNAVAILABLE'})
        return group_context(connection,employee,staff_id)


@router.post('/codes/{child_code}/correction')
def correct_child_code(child_code: str, body: ChildCodeCorrection, request: Request):
    with administration_context(request,write=True) as (connection,employee):
        result=one(connection,'''SELECT authz.admin_correct_child_code(CAST(:session AS uuid),:code,:centre,:reason) AS details''',
                   session=employee.session_id,code=child_code,centre=body.reference_centre_id,reason=body.reason)['details']
        if not result:raise HTTPException(404,detail={'code':'CHILD_CODE_CORRECTION_UNAVAILABLE'})
        if result.get('error'):raise HTTPException(409,detail={'code':result['error']})
        return result
