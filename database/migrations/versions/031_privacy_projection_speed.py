"""Apply the same privacy rules without repeated array indexing or concatenation."""
from pathlib import Path

from alembic import op

revision = '031_privacy_projection_speed'
down_revision = '030_activity_proposals'
branch_labels = None
depends_on = None


def upgrade():
    source = (Path(__file__).resolve().parents[2] / 'schema' / '005_child_privacy.sql').read_text(encoding='utf-8')
    start = source.index('CREATE FUNCTION privacy.apply(')
    end = source.index('CREATE FUNCTION privacy.project(', start)
    function = source[start:end].replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION', 1)
    op.get_bind().connection.driver_connection.execute(function)


def downgrade():
    # The same policy and signature are compatible with the previous schema.
    pass
