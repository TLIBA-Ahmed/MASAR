"""Keep canonical child codes in structured projections after the faster privacy helper."""
from pathlib import Path

from alembic import op

revision = '032_structured_child_codes'
down_revision = '031_privacy_projection_speed'
branch_labels = None
depends_on = None


def upgrade():
    source = (Path(__file__).resolve().parents[2] / 'schema' / '005_child_privacy.sql').read_text(encoding='utf-8')
    start = source.index('CREATE FUNCTION privacy.apply(')
    end = source.index('CREATE FUNCTION privacy.project(', start)
    function = source[start:end].replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION', 1)
    op.get_bind().connection.driver_connection.execute(function)


def downgrade():
    raise RuntimeError('Restoring the canonical child-code projection is required for privacy-safe navigation.')

