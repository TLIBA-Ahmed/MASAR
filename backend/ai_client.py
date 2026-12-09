"""Only internal backend-to-gateway HTTP is permitted; no cloud provider exists."""
import httpx
from urllib.parse import urlparse
from .config import settings
from .voice_audio import AudioError
class LocalModelError(RuntimeError):pass
class ModelGatewayClient:
    def base_url(self):
        destination=urlparse(settings.gateway_url)
        if destination.scheme not in ('http','https') or destination.hostname not in ('127.0.0.1','localhost','model-gateway'):raise LocalModelError('NONLOCAL_MODEL_ENDPOINT_REFUSED')
        return settings.gateway_url
    def request(self,path,body=None,*,timeout=125):
        try:
            with httpx.Client(base_url=self.base_url(),headers={'X-Model-Key':settings.gateway_token},timeout=timeout,trust_env=False) as c:
                r=c.get(path) if body is None else c.post(path,json=body)
                if r.status_code==429:raise LocalModelError('CPU_WORKER_BUSY')
                if r.status_code!=200:raise LocalModelError('LOCAL_MODEL_UNAVAILABLE')
                return r.json()
        except (httpx.HTTPError,ValueError):raise LocalModelError('LOCAL_MODEL_UNAVAILABLE') from None
    async def transcribe(self, audio, language):
        try:
            async with httpx.AsyncClient(base_url=self.base_url(), timeout=115, trust_env=False,
                                        headers={'X-Model-Key': settings.gateway_token}) as client:
                response = await client.post('/internal/models/voice', params={'language': language},
                                             content=audio, headers={'Content-Type': 'audio/wav'})
            if response.status_code == 200:
                result = response.json()
                if (isinstance(result, dict) and isinstance(result.get('text'), str)
                        and 0 < len(result['text']) <= 16000
                        and isinstance(result.get('language_mismatch'), bool)):
                    return {'text': result['text'], 'language_mismatch': result['language_mismatch']}
            errors = {422: 'VOICE_NO_SPEECH', 429: 'VOICE_BUSY', 504: 'VOICE_TIMEOUT'}
            if response.status_code in errors:
                raise AudioError(response.status_code, errors[response.status_code])
        except httpx.TimeoutException:
            raise AudioError(504, 'VOICE_TIMEOUT') from None
        except (httpx.HTTPError, ValueError):
            pass
        raise LocalModelError('LOCAL_MODEL_UNAVAILABLE')
    def embeddings(self,texts,kind,*,background=False):
        return self.request('/internal/models/embeddings',{'texts':texts,'kind':kind,'background':background})['result']
    def score(self,context,candidates):return self.request('/internal/models/system-one/score',{'context':context,'candidates':candidates})['result']
    def generate(self,task,context,language,source_ids,evidence_options=None):return self.request('/internal/models/slm/generate',dict(task=task,context=context,language=language,source_ids=source_ids,evidence_options=evidence_options or []))['result']
    def rank_activities(self,language,context,candidates):
        return self.request('/internal/models/kev/score',dict(language=language,context=context,candidates=candidates))
    def activity_draft(self,**context):
        try:
            with httpx.Client(base_url=self.base_url(), headers={'X-Model-Key':settings.gateway_token},
                              timeout=125,trust_env=False) as client:
                response=client.post('/internal/models/gemma/activity-draft',json=context)
                value=response.json()
        except (httpx.HTTPError,ValueError):
            raise LocalModelError('LOCAL_MODEL_UNAVAILABLE') from None
        detail=value.get('detail',{})
        if response.status_code==429:
            raise LocalModelError('CPU_WORKER_BUSY')
        if response.status_code==504 or (isinstance(detail,dict) and detail.get('reason')=='GEMMA_CPU_TIMEOUT'):
            raise LocalModelError('LOCAL_CPU_TIMEOUT')
        if isinstance(detail,dict) and detail.get('reason')=='INVALID_ACTIVITY_DRAFT':
            raise ValueError('INVALID_ACTIVITY_DRAFT')
        if response.status_code!=200:
            raise LocalModelError('LOCAL_MODEL_UNAVAILABLE')
        return value
gateway=ModelGatewayClient()
