from abc import ABC,abstractmethod
import hashlib,secrets
from unicodedata import category, normalize
from fastapi import HTTPException,Request
from ..config import settings
from ..db import transaction,one,rows
from ..authorization import AuthenticatedEmployee
from ..events import audit


def token_hash(token): return hashlib.sha256(token.encode()).hexdigest()

SESSION_PREFIX='masar2.'
DEMO_ACCESS_CODE='1234'
DEMO_NATIONAL_ADMIN='demo-national-admin'


def normalized_name(value):
    folded=normalize('NFKD',value.casefold())
    return ' '.join(''.join(letter for letter in folded if not category(letter).startswith('M')).split())


def invalid_identity():
    raise HTTPException(401,detail={'code':'INVALID_IDENTITY'})


class IdentityProvider(ABC):
    @abstractmethod
    def establish_session(self,identity): ...


class DemoIdentityProvider(IdentityProvider):
    def establish_session(self,identity,access_code,governorate_id=None,centre_id=None,*,by_name=False):
        if settings.identity_mode!='demo': raise HTTPException(403,detail={'code':'DEMO_DISABLED'})
        if by_name!=settings.simple_demo_login:
            raise HTTPException(403,detail={'code':'DEMO_LOGIN_METHOD_UNAVAILABLE'})
        name_key=normalized_name(identity) if by_name else ''
        is_admin=name_key=='admin'
        password='admin' if is_admin else DEMO_ACCESS_CODE
        if not secrets.compare_digest(access_code.encode(),password.encode()):
            invalid_identity()
        if len(settings.secret.encode())<32 or settings.secret=='GENERATE_WITH_SETUP_SCRIPT':
            raise HTTPException(503,detail={'code':'DEMO_ACCESS_NOT_CONFIGURED'})
        from .entry import authorized_centres
        if by_name:
            with transaction() as c:
                candidates=rows(c,'SELECT * FROM authz.demo_identities()')
            matches=[p['id'] for p in candidates if (p['id']==DEMO_NATIONAL_ADMIN if is_admin else
                p['id']!=DEMO_NATIONAL_ADMIN and name_key and any(
                    normalized_name(name)==name_key for name in p['payload']['name'].values()))]
            if len(matches)!=1:
                invalid_identity()
            identity=matches[0]
        with transaction(identity,'identity') as c:
            candidates=rows(c,'SELECT * FROM authz.demo_identities()')
            profile=next((p for p in candidates if p['id']==identity),None)
            if not profile or (by_name and bool(one(c,"SELECT authz.has_role('national_admin') AS ok")['ok']) != is_admin):
                invalid_identity()
            centres=authorized_centres(c,identity)
            allowed=[p for p in centres if p['isDemo'] and (centre_id is None or p['id']==centre_id) and (governorate_id is None or p['governorateId']==governorate_id)]
            if not allowed or bool(centre_id)!=bool(governorate_id):raise HTTPException(403,detail={'code':'WORKPLACE_MISMATCH'})
            selected=next((p for p in allowed if p['id']==profile['payload']['centerId']),allowed[0])
            token=SESSION_PREFIX+secrets.token_urlsafe(48)
            session=one(c,'SELECT authz.create_demo_session(:id,:hash) AS id',id=identity,hash=token_hash(token))['id']
            if not one(c,'SELECT authz.set_entry_centre(:session,:employee,:centre,:governorate) AS ok',session=session,employee=identity,centre=selected['id'],governorate=selected['governorateId'])['ok']:
                raise HTTPException(403,detail={'code':'WORKPLACE_MISMATCH'})
            audit(c,identity,'session.start','session')
        return token,str(session)


class EHouwiyaIdentityProvider(IdentityProvider):
    def establish_session(self,identity):
        raise HTTPException(501,detail={'code':'EHOUWIYA_NOT_CONFIGURED','message':'No operational government integration or real identity is collected.'})


def resolve_employee(request: Request, *, bind_session=True):
    token=request.cookies.get('masar_session','')
    if not token.startswith(SESSION_PREFIX): raise HTTPException(401,detail={'code':'SESSION_REQUIRED'})
    with transaction() as c:
        resolved=one(c,'SELECT * FROM authz.resolve_session(:hash)',hash=token_hash(token))
    if not resolved: raise HTTPException(401,detail={'code':'SESSION_REQUIRED'})
    session_id=str(resolved['session_id'])
    if bind_session and request.headers.get('x-masar-session',session_id)!=session_id:
        raise HTTPException(401,detail={'code':'SESSION_REQUIRED'})
    return AuthenticatedEmployee(resolved['employee_id'],session_id)
