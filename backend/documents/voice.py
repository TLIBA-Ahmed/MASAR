import re
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from ..ai_client import LocalModelError, gateway
from ..authorization import AuthorizationService, Purpose
from ..case_management import form_write_context
from ..config import settings
from ..db import transaction
from ..identity import resolve_employee
from ..voice_audio import AudioError, read_audio, stop_on_disconnect

router = APIRouter(prefix='/api/v1')


class VoiceContext(BaseModel):
    model_config = ConfigDict(extra='forbid')

    stage: int = Field(ge=1, le=5)
    cycle: int = Field(ge=1)
    definition_version: int = Field(ge=1)
    language: Literal['ar', 'fr']
    draft_id: str | None = Field(default=None, max_length=100)
    condition_value: str | None = Field(default=None, max_length=100)


def require_voice_write(request, case_id, form_id, field_key, context):
    employee = resolve_employee(request)
    with transaction(employee.employee_id, Purpose.FORM_WRITE) as connection:
        policy = AuthorizationService(connection, employee)
        policy.require_active_session()
        body = dict(caseId=case_id, formId=form_id, stage=context.stage, cycle=context.cycle,
                    definitionVersion=context.definition_version)
        if context.draft_id is not None:
            body['id'] = context.draft_id
        *_, prior, updating, definition = form_write_context(connection, employee, body)
        if context.draft_id is not None and (not updating or prior['id'] != context.draft_id):
            policy.deny('form_field')
        field = next((item for section in definition['sections'] for item in section['fields']
                      if item['key'] == field_key), None)
        if (not field or field['type'] not in ('text', 'textarea') or field.get('shared')
                or re.search(r'^(?:id|code)$|(?:Id|ID|Code)$|^demo(?:Identity|Membership|Card)', field_key)):
            policy.deny('form_field')
        if field.get('condition') and field['condition']['value'] != context.condition_value:
            policy.deny('form_field')


@router.get('/forms/voice/status')
def voice_status(request: Request):
    resolve_employee(request)
    if settings.ai_mode != 'local':
        return {'available': False}
    try:
        return gateway.request('/internal/models/voice/status', timeout=5)
    except LocalModelError:
        return {'available': False}


@router.post('/cases/{case_id}/forms/{form_id}/fields/{field_key}/transcription')
async def transcribe_field(case_id: str, form_id: str, field_key: str, request: Request,
                           context: Annotated[VoiceContext, Query()]):
    await run_in_threadpool(require_voice_write, request, case_id, form_id, field_key, context)
    if settings.ai_mode != 'local':
        raise HTTPException(503, 'VOICE_MODEL_UNAVAILABLE')
    try:
        audio = await read_audio(request)
        result = await stop_on_disconnect(request, gateway.transcribe(audio, context.language))
    except AudioError as error:
        raise HTTPException(error.status, error.code) from None
    except LocalModelError:
        raise HTTPException(503, 'VOICE_MODEL_UNAVAILABLE') from None
    # A long transcription never holds an authorization transaction open.
    await run_in_threadpool(require_voice_write, request, case_id, form_id, field_key, context)
    return result
