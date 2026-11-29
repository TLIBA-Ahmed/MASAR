"""Administrative indicators sourced entirely from scoped PostgreSQL aggregates."""
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from . import check_scope
from ..db import one, rows

Period = Literal['weekly','monthly','quarterly','annual','custom']

METHODS = {
    'centres':'active_centres_in_scope', 'registered':'case_openings_during_period',
    'active':'current_active_cases_open_by_period_end', 'stages':'current_stages_of_cases_open_by_period_end',
    'activities':'completed_sessions_by_session_date', 'assessments':'initial_assessment_records_by_creation_date',
    'pending_actions':'current_active_cases_with_due_date_or_incomplete_task_by_period_end',
    'present':'present_participations_in_completed_sessions', 'absent':'absent_participations_in_completed_sessions',
    'excused':'excused_participations_in_completed_sessions',
    'complete_documents':'latest_form_versions_in_period_with_completed_or_approved_status',
    'recorded_documents':'latest_form_version_for_each_form_document_recorded_during_period',
    'trend':'case_openings_and_completed_sessions_by_period_bucket',
}


def period_dates(period: Period, start: date | None, end: date | None):
    today = datetime.now(ZoneInfo('Africa/Tunis')).date()
    if period == 'custom' or start is not None or end is not None:
        if start is None or end is None or end < start or (end - start).days > 366:
            raise HTTPException(422, detail={'code':'INVALID_ADMINISTRATIVE_PERIOD'})
        return start, end, 'custom'
    if period == 'weekly':
        start = today - timedelta(days=today.weekday())
    elif period == 'monthly':
        start = today.replace(day=1)
    elif period == 'quarterly':
        start = today.replace(month=((today.month - 1) // 3) * 3 + 1, day=1)
    else:
        start = today.replace(month=1, day=1)
    return start, today, period


def statistics(connection, employee, *, start=None, end=None, period='monthly', governorate_id=None, centre_id=None):
    level = check_scope(connection, employee, governorate_id, centre_id)['level']
    first_day,last_day,kind = period_dates(period,start,end)
    days = (last_day - first_day).days + 1
    granularity = 'day' if kind == 'weekly' or days <= 7 else 'month' if kind == 'annual' or days > 100 else 'week'
    result = one(connection, '''SELECT authz.admin_stats(CAST(:session AS uuid),:governorate,:centre,
        :start,:end,:granularity) AS stats''',session=employee.session_id,governorate=governorate_id,
        centre=centre_id,start=first_day,end=last_day,granularity=granularity)['stats']
    if result is None:
        raise HTTPException(403, detail={'code':'ADMINISTRATION_REQUIRED'})
    return {
        **result, 'level':level, 'period':{'start':first_day,'end':last_day,'kind':kind},
        'scope':{'governorate_id':governorate_id,'centre_id':centre_id}, 'methods':METHODS,
        'trend_granularity':granularity,
        'saturated_codes':[dict(row) for row in rows(connection,'''SELECT * FROM
            authz.admin_saturated_child_codes(CAST(:session AS uuid)) WHERE
            (CAST(:governorate AS text) IS NULL OR governorate_id=:governorate)''',
            session=employee.session_id,governorate=governorate_id)],
    }
