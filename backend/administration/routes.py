from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from . import administration_context, case_codes, journey_cases, list_users, save_user, scope, user_details
from .statistics import Period, statistics
from .templates import router as template_router

router = APIRouter(prefix='/api/v1/admin')
router.include_router(template_router)
ManageableRole = Literal['social','psychologist','educator','regional_admin','national_admin']
CentreId = Annotated[str, StringConstraints(min_length=1,max_length=64)]
GovernorateFilter = Annotated[str | None, Query(pattern=r'^TN-\d{2}$')]
CentreFilter = Annotated[str | None, Query(min_length=1,max_length=64)]
RowLimit = Annotated[int, Query(ge=1,le=500)]
RowOffset = Annotated[int, Query(ge=0,le=100000)]


class AdminPayload(BaseModel):
    model_config = ConfigDict(extra='forbid',str_strip_whitespace=True)


class BilingualLabel(AdminPayload):
    ar: str = Field(min_length=1,max_length=150)
    fr: str = Field(min_length=1,max_length=150)


class UserCreate(AdminPayload):
    name: BilingualLabel
    specialty: BilingualLabel
    role_id: ManageableRole
    centre_ids: list[CentreId] = Field(min_length=1,max_length=24)
    is_demo_identity: bool = False


class UserUpdate(AdminPayload):
    expected_version: int = Field(ge=1)
    name: BilingualLabel | None = None
    specialty: BilingualLabel | None = None
    role_id: ManageableRole | None = None
    centre_ids: list[CentreId] | None = Field(default=None,min_length=1,max_length=24)
    active: bool | None = None
    is_demo_identity: bool | None = None


@router.get('/scope')
def get_scope(request: Request):
    with administration_context(request) as (connection,employee):
        return scope(connection,employee)


@router.get('/users')
def get_users(request: Request, governorate_id:GovernorateFilter=None, centre_id:CentreFilter=None,
              role_id:Annotated[str | None,Query(min_length=1,max_length=30)]=None,active:bool | None=None,
              q:Annotated[str | None,Query(max_length=150)]=None,limit:RowLimit=100,offset:RowOffset=0):
    with administration_context(request) as (connection,employee):
        return list_users(connection,employee,governorate_id,centre_id,role_id,active,q,limit=limit,offset=offset)


@router.get('/users/{employee_id}')
def get_user(employee_id:str,request:Request):
    with administration_context(request) as (connection,employee):
        return user_details(connection,employee,employee_id)


@router.post('/users',status_code=201)
def create_user(body:UserCreate,request:Request):
    with administration_context(request,write=True) as (connection,employee):
        return save_user(connection,employee,body.model_dump())


@router.patch('/users/{employee_id}')
def update_user(employee_id:str,body:UserUpdate,request:Request):
    with administration_context(request,write=True) as (connection,employee):
        return save_user(connection,employee,body.model_dump(),employee_id)


@router.get('/cases')
def get_cases(request:Request,governorate_id:GovernorateFilter=None,centre_id:CentreFilter=None,
              q:Annotated[str | None, Query(pattern=r'^[A-Za-z0-9-]{0,40}$')]=None,
              stage:Annotated[int | None,Query(ge=1,le=5)]=None,
              limit:RowLimit=100,offset:RowOffset=0):
    with administration_context(request) as (connection,employee):
        return case_codes(connection,employee,governorate_id,centre_id,q,stage,limit,offset)


@router.get('/journeys/cases')
def get_journey_cases(request:Request, q:Annotated[str | None,Query(pattern=r'^[A-Za-z0-9-]{0,40}$')]=None,
                      stage:Annotated[int | None,Query(ge=1,le=5)]=None,
                      group_id:Annotated[str | None,Query(min_length=1,max_length=100)]=None,
                      limit:RowLimit=100,offset:RowOffset=0):
    with administration_context(request) as (connection,employee):
        return journey_cases(connection,employee,q,group_id,stage,limit,offset)


@router.get('/cases/{child_code}')
def get_child_cases(child_code:Annotated[str,Path(pattern=r'^[A-Za-z0-9-]{1,40}$')],request:Request):
    with administration_context(request) as (connection,employee):
        return journey_cases(connection,employee,child_code,exact=True)


@router.get('/stats')
def get_statistics(request:Request,governorate_id:GovernorateFilter=None,centre_id:CentreFilter=None,
                   start:date | None=None,end:date | None=None,period:Period='monthly'):
    with administration_context(request) as (connection,employee):
        return statistics(connection,employee,governorate_id=governorate_id,centre_id=centre_id,
                          start=start,end=end,period=period)
