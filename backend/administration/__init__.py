"""Authenticated administration projections and synthetic staff setup."""
import json
from contextlib import contextmanager
from uuid import uuid4

from fastapi import HTTPException

from ..db import engine, one, rows, transaction
from ..identity import resolve_employee
from ..seed import insert


@contextmanager
def administration_context(request, *, write=False):
    employee = resolve_employee(request)
    purpose = 'administration.write' if write else 'administration.read'
    with transaction(employee.employee_id, purpose) as connection:
        require_level(connection, employee)
        yield connection, employee


def require_level(connection, employee):
    level = one(connection, 'SELECT authz.admin_level(CAST(:session AS uuid)) AS level', session=employee.session_id)['level']
    if not level:
        raise HTTPException(403, detail={'code': 'ADMINISTRATION_REQUIRED'})
    return level


def scope(connection, employee):
    level = require_level(connection, employee)
    centres = rows(connection, '''SELECT * FROM authz.admin_centres(CAST(:session AS uuid))
        ORDER BY governorate_id,id''', session=employee.session_id)
    return {'level':level, 'centres':[dict(row) for row in centres]}


def check_scope(connection, employee, governorate_id, centre_id):
    administrative_scope = scope(connection, employee)
    centres = administrative_scope['centres']
    if (governorate_id or centre_id) and not any(
        (not governorate_id or row['governorate_id'] == governorate_id)
        and (not centre_id or row['id'] == centre_id) for row in centres
    ):
        raise HTTPException(404, detail={'code':'ADMINISTRATIVE_SCOPE_UNAVAILABLE'})
    return administrative_scope


def list_users(connection, employee, governorate_id=None, centre_id=None, role_id=None, active=None,
               q=None, employee_id=None, limit=100, offset=0):
    check_scope(connection, employee, governorate_id, centre_id)
    found = rows(connection, '''SELECT * FROM authz.admin_users(CAST(:session AS uuid),:governorate,:centre,
        :role,:active,:search,:employee,:row_limit,:row_offset)''', session=employee.session_id,
        governorate=governorate_id, centre=centre_id, role=role_id, active=active, search=q or None,
        employee=employee_id, row_limit=limit, row_offset=offset)
    return {'users':[dict(row) for row in found], 'limit':limit, 'offset':offset}


def user_details(connection, employee, employee_id):
    matches = list_users(connection, employee, employee_id=employee_id, limit=1)['users']
    if not matches:
        raise HTTPException(404, detail={'code':'ADMINISTRATIVE_USER_UNAVAILABLE'})
    history = rows(connection, 'SELECT * FROM authz.admin_user_history(CAST(:session AS uuid),:employee)',
                   session=employee.session_id, employee=employee_id)
    return {'user':matches[0], 'history':[dict(row) for row in history]}


def save_user(connection, employee, payload, employee_id=None):
    employee_id = employee_id or f'staff-{uuid4().hex}'
    result = one(connection, '''SELECT authz.admin_save_user(CAST(:session AS uuid),:id,:expected_version,
        CAST(:name AS jsonb),CAST(:specialty AS jsonb),:role_id,CAST(:centre_ids AS text[]),:active,:is_demo_identity) AS result''',
        session=employee.session_id, id=employee_id, expected_version=payload.get('expected_version'),
        name=json.dumps(payload['name'],ensure_ascii=False) if payload.get('name') else None,
        specialty=json.dumps(payload['specialty'],ensure_ascii=False) if payload.get('specialty') else None,
        role_id=payload.get('role_id'), centre_ids=payload.get('centre_ids'), active=payload.get('active'),
        is_demo_identity=payload.get('is_demo_identity'))['result']
    failures = {
        'conflict':(409,'ADMINISTRATIVE_USER_VERSION_CONFLICT'),
        'invalid':(422,'INVALID_ADMINISTRATIVE_USER'),
        'unavailable':(404,'ADMINISTRATIVE_USER_UNAVAILABLE'),
    }
    if result in failures:
        status, code = failures[result]
        raise HTTPException(status, detail={'code':code})
    return user_details(connection, employee, employee_id)


def case_codes(connection, employee, governorate_id=None, centre_id=None, q=None, stage=None, limit=100, offset=0):
    check_scope(connection, employee, governorate_id, centre_id)
    result = one(connection, '''SELECT authz.admin_cases(CAST(:session AS uuid),:governorate,:centre,
        :search,:stage,:row_limit,:row_offset) AS cases''', session=employee.session_id, governorate=governorate_id,
        centre=centre_id, search=q or None, stage=stage, row_limit=limit, row_offset=offset)['cases']
    if result is None:
        raise HTTPException(403,detail={'code':'ADMINISTRATION_REQUIRED'})
    return {**result, 'limit':limit, 'offset':offset}


def journey_cases(connection, employee, q=None, group_id=None, stage=None, limit=100, offset=0, *, exact=False):
    result = one(connection, '''SELECT authz.admin_journey_cases(CAST(:session AS uuid),:group,
        :query,:stage,:exact,:row_limit,:row_offset) AS cases''', session=employee.session_id,
        group=group_id, query=q or None, stage=stage, exact=exact, row_limit=limit, row_offset=offset)['cases']
    if result is None or (exact and not result['total']):
        raise HTTPException(404,detail={'code':'ADMINISTRATIVE_CASE_UNAVAILABLE'})
    return result


def seed_administration():
    """Keep legacy synthetic profiles unchanged and provision explicit role-only examples."""
    accounts = (
        ('demo-regional-admin','regional_admin','إدارة جهوية تجريبية','Administration régionale fictive'),
        ('demo-national-admin','national_admin','إدارة وطنية تجريبية','Administration nationale fictive'),
    )
    with engine('admin').begin() as connection:
        if not one(connection, "SELECT id FROM centres WHERE id='siliana' AND active AND is_demo"):
            return
        for employee_id, role, arabic, french in accounts:
            if one(connection, 'SELECT id FROM employees WHERE id=:id', id=employee_id):
                continue
            name = {'ar':arabic, 'fr':french}
            payload = {'id':employee_id,'role':role,'name':name,'specialty':name,'centerId':'siliana'}
            insert(connection, 'employees', {'id':employee_id, 'payload':payload, 'is_demo_identity':True})
            insert(connection, 'employee_roles', {'employee_id':employee_id, 'role_id':role})
            insert(connection, 'employee_centres', {'employee_id':employee_id, 'centre_id':'siliana'})
