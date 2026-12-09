import asyncio,hmac,json,logging,os,re,sys,time
from fastapi import FastAPI,Header,HTTPException,Request
from pydantic import BaseModel,ConfigDict,Field
from typing import Literal
from ..config import settings,ROOT
from .providers import manifest,ModelUnavailable
from .integrity import verify
from .prompts import GROUNDING_PROMPT_VERSION
from .voice import speech_to_text, voice_assets
from .activity_models import kev_assets
from contextlib import asynccontextmanager
from ..voice_audio import AudioError, read_audio, stop_on_disconnect
@asynccontextmanager
async def lifespan(_app):
    if os.getenv('ACTIVITY_DRAFT_MODEL')=='gemma4':
        for model in ('llama.cpp','system-one','gemma4'):
            try:
                await asyncio.to_thread(verify,model,allow_pilot=model=='gemma4')
            except ModelUnavailable as error:
                inference_log.warning(json.dumps({'event':'cpu.artifact','model':model,'status':'unavailable','code':str(error)}))
    yield


app=FastAPI(title='MASAR private CPU model gateway',docs_url=None,redoc_url=None,openapi_url=None,lifespan=lifespan)
inference_log=logging.getLogger('masar.cpu')
inference_log.setLevel(logging.INFO);inference_log.propagate=False
if not inference_log.handlers:inference_log.addHandler(logging.StreamHandler())
gate=asyncio.Semaphore(1)
foreground_waiters=0


@app.get('/internal/models/voice/status')
def voice_status(x_model_key: str | None = Header(default=None)):
    authenticate(x_model_key)
    try:
        voice_assets()
    except AudioError:
        return {'available': False}
    return {'available': True, 'max_seconds': settings.voice_max_seconds}


@app.post('/internal/models/voice')
async def voice(request: Request, language: Literal['ar', 'fr'],
                x_model_key: str | None = Header(default=None)):
    authenticate(x_model_key)
    try:
        assets = await asyncio.to_thread(voice_assets)
        audio = await read_audio(request)
        try:
            await asyncio.wait_for(gate.acquire(), timeout=2)
        except TimeoutError:
            raise AudioError(429, 'VOICE_BUSY') from None
        try:
            return await stop_on_disconnect(request, speech_to_text(audio, language, assets))
        finally:
            gate.release()
    except AudioError as error:
        raise HTTPException(error.status, error.code) from None


class Strict(BaseModel):model_config=ConfigDict(extra='forbid')
class Candidate(Strict):
    id:str=Field(max_length=100)
    text:str=Field(max_length=700)
class Score(Strict):
    context:str=Field(max_length=3000)
    candidates:list[Candidate]=Field(min_length=1,max_length=8)
class Generate(Strict):
    task:str=Field(max_length=1000)
    context:str=Field(max_length=6000)
    language:Literal['ar','fr']
    source_ids:list[str]=Field(min_length=1,max_length=8)
    evidence_options:list[dict[str,str]]=Field(default_factory=list,max_length=8)
class Embed(Strict):
    texts:list[str]=Field(min_length=1,max_length=16)
    kind:Literal['query','passage']
    background:bool=False
class KevScore(Strict):
    language:Literal['ar','fr']
    context:str=Field(max_length=2000)
    candidates:list[Candidate]=Field(min_length=1,max_length=48)
class ActivitySession(Strict):
    duration:int=Field(ge=1,le=240)
    participants:int=Field(ge=1,le=30)
    format:Literal['individual','group']
    materials:list[str]=Field(max_length=24)
class ActivityDraft(Strict):
    activity_id:str=Field(pattern=r'^ACT-[0-9]+$',max_length=40)
    language:Literal['ar','fr']
    goal_skills:list[str]=Field(max_length=24)
    excerpts:list[str]=Field(min_length=1,max_length=8)
    enrich:bool=False
    related_excerpts:list[str]=Field(default_factory=list,max_length=2)
    session:ActivitySession|None=None
    repair:bool=False
    background:bool=False
def authenticate(key):
    if not settings.gateway_token or not hmac.compare_digest(key or '',settings.gateway_token):raise HTTPException(403,'PRIVATE_SERVICE_ONLY')


async def acquire_compute(background):
    global foreground_waiters
    if background:
        if foreground_waiters or gate.locked():
            raise HTTPException(429,'CPU_WORKER_BUSY')
        await gate.acquire()
        return
    if foreground_waiters>=4:
        raise HTTPException(429,'CPU_WORKER_BUSY')
    foreground_waiters+=1
    try:
        await asyncio.wait_for(gate.acquire(),timeout=15)
    except TimeoutError:
        raise HTTPException(429,'CPU_WORKER_BUSY') from None
    finally:
        foreground_waiters-=1


async def infer(kind,body,key,*,background=False):
    authenticate(key)
    if kind=='embeddings' and (any(len(t)>4000 for t in body['texts']) or sum(map(len,body['texts']))>20000):raise HTTPException(422,'CONTEXT_TOO_LARGE')
    if kind=='slm' and any(set(o)!={'source_id','text'} or o['source_id'] not in body['source_ids'] or len(o['text'])>300 for o in body['evidence_options']):raise HTTPException(422,'INVALID_EVIDENCE_OPTIONS')
    try:
        if kind=='kev':
            await asyncio.to_thread(kev_assets)
        else:
            await asyncio.to_thread(verify,kind,allow_pilot=kind=='gemma4')
        if kind in ('slm','gemma4'):await asyncio.to_thread(verify,'llama.cpp')
    except ModelUnavailable as error:raise HTTPException(503,{'code':str(error)}) from None
    started=time.perf_counter()
    await acquire_compute(background)
    process=None;outcome='failed';revision=None
    try:
        revision=manifest(kind)[0]['revision']
        # Positive environment allowlist keeps PostgreSQL and session secrets out of inference workers.
        env={k:v for k,v in os.environ.items() if k.upper() in {'PATH','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','PROGRAMFILES','PROGRAMFILES(X86)'}}
        env.update(MASAR_MODELS_PATH=str(settings.models_path),MODEL_THREADS=os.getenv('MODEL_THREADS','4'),PYTHONUTF8='1',OMP_NUM_THREADS=os.getenv('MODEL_THREADS','4'))
        if kind=='gemma4':
            env['GEMMA_CPU_TIMEOUT_SECONDS']=os.getenv('GEMMA_CPU_TIMEOUT_SECONDS','100')
        executable=sys.executable
        if kind=='kev' and os.getenv('MASAR_KEV_PYTHON'):
            from pathlib import Path
            configured=Path(os.environ['MASAR_KEV_PYTHON'])
            if not configured.is_absolute() or not configured.is_file():
                raise ModelUnavailable('KEV_RUNTIME_UNAVAILABLE')
            executable=str(configured)
        process=await asyncio.create_subprocess_exec(executable,'-m','backend.model_gateway.worker',stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.DEVNULL,cwd=ROOT,env=env)
        remaining=max(1,120-(time.perf_counter()-started))
        out,_=await asyncio.wait_for(process.communicate(json.dumps({'kind':kind,'body':body},ensure_ascii=False).encode()),timeout=remaining)
        result=json.loads(out)
        if result['status']!='completed':raise HTTPException(503,{'code':'LOCAL_MODEL_UNAVAILABLE','model':kind,'reason':result.get('error_code')})
        if kind=='slm':
            value=result.get('result',{})
            if set(value)!=set(('answer','source_ids')) or not isinstance(value['answer'],str) or len(value['answer'])>1200 or not isinstance(value['source_ids'],list) or not value['source_ids'] or any(s not in body['source_ids'] for s in value['source_ids']):raise HTTPException(503,'INVALID_MODEL_OUTPUT')
            if body['evidence_options'] and not any(value['answer']==o['text'] and value['source_ids']==[o['source_id']] for o in body['evidence_options']):raise HTTPException(503,'UNGROUNDED_MODEL_OUTPUT')
        result['model_revision']=revision
        if kind=='slm':result['prompt_version']=GROUNDING_PROMPT_VERSION
        outcome='completed'
        return result
    except ModelUnavailable as error:raise HTTPException(503,{'code':str(error)}) from None
    except TimeoutError:
        if process:
            import psutil
            try:
                for child in psutil.Process(process.pid).children(recursive=True):child.kill()
                process.kill();await process.wait()
            except psutil.Error:pass
        raise HTTPException(504,'LOCAL_CPU_TIMEOUT')
    finally:
        inference_log.info(json.dumps({'event':'cpu.inference','model':kind,'revision':revision,'prompt_version':GROUNDING_PROMPT_VERSION if kind=='slm' else None,'status':outcome,'elapsed_ms':round((time.perf_counter()-started)*1000)}))
        gate.release()
@app.post('/internal/models/embeddings')
async def embeddings(body:Embed,x_model_key:str|None=Header(default=None)):
    return await infer('embeddings',body.model_dump(exclude={'background'}),x_model_key,background=body.background)
@app.post('/internal/models/system-one/score')
async def score(body:Score,x_model_key:str|None=Header(default=None)):return await infer('system-one',body.model_dump(),x_model_key)
@app.post('/internal/models/slm/generate')
async def generate(body:Generate,x_model_key:str|None=Header(default=None)):return await infer('slm',body.model_dump(),x_model_key)
@app.post('/internal/models/reranker/score')
async def rerank(body:Score,x_model_key:str|None=Header(default=None)):
    authenticate(x_model_key);raise HTTPException(503,{'code':'OPTIONAL_RERANKER_DEFERRED'})
@app.post('/internal/models/kev/score')
async def kev_rank(body:KevScore,x_model_key:str|None=Header(default=None)):
    authenticate(x_model_key)
    ids = [candidate.id for candidate in body.candidates]
    if len(set(ids)) != len(ids) or any(not re.fullmatch(r'ACT-[0-9]+', key) for key in ids):
        raise HTTPException(422,'INVALID_CANDIDATES')
    return await infer('kev',body.model_dump(),x_model_key)

@app.post('/internal/models/gemma/activity-draft')
async def gemma_draft(body:ActivityDraft,x_model_key:str|None=Header(default=None)):
    authenticate(x_model_key)
    context_keys=body.goal_skills+(body.session.materials if body.session else [])
    if any(len(value)>320 for value in body.excerpts+body.related_excerpts) or any(not re.fullmatch(r'[a-zA-Z0-9_-]{1,50}', key) for key in context_keys):
        raise HTTPException(422,'INVALID_ACTIVITY_CONTEXT')
    return await infer('gemma4',body.model_dump(exclude={'background'}),x_model_key,background=body.background)

@app.get('/internal/models/status')
def status(x_model_key:str|None=Header(default=None)):
    authenticate(x_model_key);models={}
    for key in ['system-one','slm','embeddings','llama.cpp','gemma4','kev']:
        try:
            entry=kev_assets()[0] if key=='kev' else verify(key,allow_pilot=key=='gemma4')
            models[key]={k:entry[k] for k in ['revision','status','runtime','quantization'] if k in entry}
        except ModelUnavailable as error:models[key]={'status':'unavailable','reason':str(error)}
    return {'models':models,'device':'CPU','concurrency':1,'external_fallback':False}
