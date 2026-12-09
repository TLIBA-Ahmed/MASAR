"""Run one durable activity draft at a time using the originating employee's live scope."""
import argparse
import time
from datetime import datetime, time as clock_time
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from ..ai_client import LocalModelError, gateway
from ..authorization import AuthenticatedEmployee, Purpose
from ..browser import unsafe
from ..config import settings
from ..db import one, transaction
from ..model_gateway.activity_models import GEMMA_ARTIFACT, validate_selection
from ..privacy import ChildPrivacyService
from ..recommendations.activity_proposals import append, fingerprint, finish, mode, read_job, current_context

QUEUE_PURPOSE = 'activity.queue.worker'

def process_one(*, off_peak=False):
    if mode() not in ('demo','gemma4'):
        return False
    with transaction(purpose=QUEUE_PURPOSE) as c:
        claim=one(c,'SELECT * FROM activity_queue.claim(:off_peak)',off_peak=off_peak and settings.activity_pregeneration)
    if not claim:
        return False
    actor=AuthenticatedEmployee(claim['employee_id'],str(claim['session_id']))
    job_id=claim['id']
    try:
        with transaction(actor.employee_id,Purpose.RECOMMENDATION) as c:
            job=one(c,'SELECT * FROM activity_draft_jobs WHERE id=:id AND lease=:lease AND leased_until>now()',
                    id=job_id,lease=claim['lease'])
            if not job or mode()!=job['mode']:
                raise HTTPException(409)
            case_id=job['snapshot']['case']
            read_job(c,actor,case_id,job_id)
            snapshot,draft=current_context(c,actor,job['candidate_id'],case_id,job['mode'])
            if fingerprint(snapshot)!=job['fingerprint']:
                raise HTTPException(409)
        if job['mode']=='gemma4':
            excerpts=draft['steps']
            related=draft.get('related_activity')
            related_excerpts=related.pop('excerpts') if related else []
            if not excerpts:
                raise ValueError('ACTIVITY_SOURCE_MISSING')
            for attempt in range(2):
                try:
                    context=dict(activity_id=draft['activity_id'],language=draft['language'],
                                 goal_skills=draft['goal_skills'],excerpts=excerpts,repair=bool(attempt),
                                 enrich=True,related_excerpts=related_excerpts,
                                 session={key:draft[key] for key in ('duration','participants','format','materials')})
                    if job['priority']==0:
                        context['background']=True
                    result=gateway.activity_draft(**context)
                    if result['model_revision']!=GEMMA_ARTIFACT['revision']:
                        raise LocalModelError('MODEL_REVISION_MISMATCH')
                    selection=validate_selection(result['result'],draft['activity_id'],draft['language'],excerpts,
                                                 enrich=True,related_excerpts=related_excerpts)
                    if any(unsafe(line) for line in selection['guidance'].values()):
                        raise ValueError('INVALID_ACTIVITY_DRAFT')
                    break
                except ValueError:
                    if attempt:
                        raise
            draft['steps']=[excerpts[index] for index in sorted(selection['steps'])]
            draft['guidance']=selection['guidance']
            if related:
                related['step']=related_excerpts[selection['related_step']]
        with transaction(actor.employee_id,Purpose.RECOMMENDATION) as c:
            active=one(c,"""SELECT id FROM activity_draft_jobs
                WHERE id=:id AND lease=:lease AND status='running' AND leased_until>now() FOR UPDATE""",
                id=job_id,lease=claim['lease'])
            if not active:
                raise HTTPException(409)
            read_job(c,actor,case_id,job_id)
            latest,_=current_context(c,actor,job['candidate_id'],case_id,job['mode'],render=False)
            if fingerprint(latest)!=job['fingerprint']:
                raise HTTPException(409)
            if 'guidance' in draft:
                draft['guidance']=ChildPrivacyService(c).project(draft['guidance'])
            append(c,actor,job_id,1,'draft',draft)
            finish(c,job_id)
    except (HTTPException, LocalModelError, ValueError, KeyError) as error:
        if isinstance(error,HTTPException):
            status,code='stale','ACTIVITY_CONTEXT_CHANGED'
        elif isinstance(error,LocalModelError):
            if str(error) in ('CPU_WORKER_BUSY','LOCAL_CPU_TIMEOUT'):
                status,code='queued',str(error)
            else:
                status,code='model_unavailable','LOCAL_MODEL_UNAVAILABLE'
        else:
            status,code='failed','INVALID_ACTIVITY_DRAFT'
        with transaction(purpose=QUEUE_PURPOSE) as c:
            one(c,'SELECT activity_queue.fail(:id,:lease,:status,:code)',id=job_id,
                lease=claim['lease'],status=status,code=code)
    return True


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--once',action='store_true')
    parser.add_argument('--off-peak',action='store_true')
    args=parser.parse_args()
    window=settings.activity_pregeneration_window if args.off_peak and settings.activity_pregeneration else None
    start,end=(clock_time.fromisoformat(value) for value in window.split('-')) if window else (None,None)
    if window and start==end:
        parser.error('The pre-generation window must have distinct start and end times')
    timezone=ZoneInfo('Africa/Tunis') if window else None
    while True:
        off_peak=False
        if timezone:
            now=datetime.now(timezone).time()
            off_peak=(start<=now<end) if start<end else (now>=start or now<end)
        processed=process_one(off_peak=off_peak)
        if args.once:
            return
        if not processed:
            time.sleep(2)


if __name__=='__main__':
    main()
