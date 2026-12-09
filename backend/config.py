from dataclasses import dataclass, field
from pathlib import Path
import os
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent


def load_environment():
    path = ROOT / '.env'
    if path.exists():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            if line.strip() and not line.lstrip().startswith('#') and '=' in line:
                key, value = line.split('=', 1)
                os.environ.setdefault(key.strip(), value.strip())


load_environment()


def configured_origins() -> tuple[str, ...]:
    allowed = os.getenv('ALLOWED_ORIGINS', 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174')
    origins = [origin.strip() for origin in allowed.split(',') if origin.strip()]
    local_port = os.getenv('MASAR_LOCAL_FRONTEND_PORT')
    if local_port is not None:
        if not (local_port.isascii() and local_port.isdecimal() and len(local_port) <= 5 and 1024 <= int(local_port) <= 65535):
            raise ValueError('MASAR_LOCAL_FRONTEND_PORT must be between 1024 and 65535.')
        port = int(local_port)
        origins.extend((f'http://127.0.0.1:{port}', f'http://localhost:{port}'))
    return tuple(dict.fromkeys(origins))


@dataclass(frozen=True)
class Settings:
    db_name: str = field(default_factory=lambda: os.getenv('POSTGRES_DB', 'masar'))
    db_app_pool_size: int = field(default_factory=lambda: max(1,min(12,int(os.getenv('POSTGRES_APP_POOL_SIZE', '8')))))
    db_app_pool_overflow: int = field(default_factory=lambda: max(0,min(4,int(os.getenv('POSTGRES_APP_POOL_OVERFLOW', '4')))))
    identity_mode: str = field(default_factory=lambda: os.getenv('IDENTITY_MODE', 'demo'))
    simple_demo_login: bool = field(default_factory=lambda: os.getenv('MASAR_SIMPLE_DEMO_LOGIN', 'true').lower() == 'true')
    ai_mode: str = field(default_factory=lambda: os.getenv('AI_MODE', 'demo'))
    recommendation_ranker: str = field(default_factory=lambda: os.getenv('RECOMMENDATION_RANKER', 'existing'))
    activity_draft_model: str = field(default_factory=lambda: os.getenv('ACTIVITY_DRAFT_MODEL', 'disabled'))
    activity_pregeneration: bool = field(default_factory=lambda: os.getenv('ACTIVITY_PREGENERATION_ENABLED', 'false').lower() == 'true')
    activity_pregeneration_window: str = field(default_factory=lambda: os.getenv('ACTIVITY_PREGENERATION_WINDOW', '22:00-06:00'))
    activity_pilot_cases: tuple[str, ...] = field(default_factory=lambda: tuple(
        value.strip() for value in os.getenv('ACTIVITY_PREGENERATION_CASES', '').split(',') if value.strip()))
    professional_network: bool = field(default_factory=lambda: os.getenv('ENABLE_PROFESSIONAL_NETWORK', 'true').lower() == 'true')
    cookie_secure: bool = field(default_factory=lambda: os.getenv('COOKIE_SECURE', 'false') == 'true')
    origins: tuple[str, ...] = field(default_factory=configured_origins)
    secret: str = field(default_factory=lambda: os.getenv('SESSION_SECRET', ''), repr=False)
    gateway_token: str = field(default_factory=lambda: os.getenv('MODEL_GATEWAY_TOKEN', ''), repr=False)
    gateway_url: str = field(default_factory=lambda: os.getenv('MODEL_GATEWAY_URL', 'http://127.0.0.1:8001'))
    private_path: Path = field(default_factory=lambda: Path(os.getenv('MASAR_PRIVATE_PATH',str(ROOT / '.local-data' / 'private'))))
    models_path: Path = ROOT / 'infrastructure' / 'model_artifacts'
    max_candidates: int = 8
    max_passages: int = 4
    max_context_chars: int = 6000
    voice_max_seconds: int = field(default_factory=lambda: max(1, min(60, int(os.getenv('MASAR_VOICE_MAX_SECONDS', '60')))))

    def db_url(self, principal='app'):
        user = {'app': 'masar_app', 'worker': 'masar_indexer', 'admin': os.getenv('POSTGRES_USER', 'masar_migrator')}[principal]
        variable = {'app': 'POSTGRES_APP_PASSWORD', 'worker': 'POSTGRES_WORKER_PASSWORD', 'admin': 'POSTGRES_PASSWORD'}[principal]
        password = os.getenv(variable)
        if not password or password == 'GENERATE_WITH_SETUP_SCRIPT':
            raise RuntimeError('MASAR_CONFIG_MISSING: run scripts/setup-local.ps1')
        return f"postgresql+psycopg://{user}:{quote(password, safe='')}@{os.getenv('POSTGRES_HOST', '127.0.0.1')}:{os.getenv('POSTGRES_PORT', '55432')}/{self.db_name}"


settings = Settings()
