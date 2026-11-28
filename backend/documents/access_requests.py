from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from ..authorization import AuthorizationService, Purpose
from ..db import one, rows, transaction
from ..identity import resolve_employee

router = APIRouter(prefix='/api/v1')


class FormAccessRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    purpose: str = Field(min_length=3,max_length=800)
    hours: int = Field(ge=1,le=168)


class Review(BaseModel):
    model_config = ConfigDict(extra='forbid')
    decision: Literal['approved','rejected','revoked']


@router.get('/form-access-requests')
def inbox(request: Request):
    employee=resolve_employee(request)
    with transaction(employee.employee_id,Purpose.FORM_READ) as connection:
        AuthorizationService(connection,employee).require_active_session()
        requests=[dict(row) for row in rows(connection,'SELECT * FROM authz.visible_form_access_requests()')]
        return {'requests':requests,'pending_review':sum(row['can_decide'] and row['status']=='pending' for row in requests)}


@router.post('/cases/{case_id}/forms/{form_id}/access-requests',status_code=201)
def create(case_id: str, form_id: str, body: FormAccessRequest, request: Request):
    employee=resolve_employee(request)
    with transaction(employee.employee_id,Purpose.FORM_READ) as connection:
        policy=AuthorizationService(connection,employee);policy.require_active_session()
        result=one(connection,'SELECT authz.create_form_access_request(:case,:form,:purpose,:hours) AS id',
                   case=case_id,form=form_id,purpose=body.purpose,hours=body.hours)['id']
        if not result:policy.deny('form_access_request')
        return {'id':str(result),'status':'pending'}


@router.get('/cases/{case_id}/forms/{form_id}/access-requests/availability')
def availability(case_id: str, form_id: str, request: Request):
    employee=resolve_employee(request)
    with transaction(employee.employee_id,Purpose.FORM_READ) as connection:
        AuthorizationService(connection,employee).require_active_session()
        allowed=one(connection,'SELECT authz.may_request_form_access(:case,:form) AS allowed',case=case_id,form=form_id)
        return {'allowed':bool(allowed['allowed'])}


@router.post('/form-access-requests/{request_id}/review')
def review(request_id: UUID, body: Review, request: Request):
    employee=resolve_employee(request)
    with transaction(employee.employee_id,Purpose.FORM_WRITE) as connection:
        policy=AuthorizationService(connection,employee);policy.require_active_session()
        result=one(connection,'SELECT authz.form_access_review(:id,:decision) AS ok',
                   id=request_id,decision=body.decision)['ok']
        if not result:raise HTTPException(404,detail={'code':'FORM_ACCESS_DECISION_UNAVAILABLE'})
        return {'id':str(request_id),'status':body.decision}
