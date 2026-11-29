"""Add scoped administrative accounts and aggregate supervision."""
from pathlib import Path

from alembic import op

revision = '022'
down_revision = '021'
branch_labels = None
depends_on = None


def replace_policy(connection, signature, replacements):
    definition = connection.exec_driver_sql(
        f"SELECT pg_get_functiondef('{signature}'::regprocedure)"
    ).scalar_one()
    for old, new in replacements:
        if old not in definition:
            raise RuntimeError(f'Review changed authorization policy {signature}')
        definition = definition.replace(old, new)
    connection.connection.driver_connection.execute(definition)


def upgrade():
    connection = op.get_bind()
    connection.exec_driver_sql('ALTER TABLE employee_roles ADD COLUMN active boolean NOT NULL DEFAULT true')
    replace_policy(connection, 'authz.valid_purpose()', [
        ("'identity','case.read'", "'administration.read','administration.write','identity','case.read'"),
    ])
    for signature, old, new in (
        ('authz.has_role(text)', 'r.role_id=role_code', 'r.role_id=role_code AND r.active'),
        ('authz.capability(text)', 'rp.permission=code', 'rp.permission=code AND er.active'),
        ('authz.group_allowed(text)', 'er.role_id=ga.role_id', 'er.role_id=ga.role_id AND er.active'),
        ('authz.has_scope(text,text)', 'er.role_id=a.role_id', 'er.role_id=a.role_id AND er.active'),
        ('authz.forum_allowed(text,text)', 'r.role_id=a.role_id', 'r.role_id=a.role_id AND r.active'),
    ):
        replace_policy(connection, signature, [(old, new)])
    schema = Path(__file__).resolve().parents[2] / 'schema'
    for filename in ('009_administration.sql','010_form_template_versions.sql'):
        connection.connection.driver_connection.execute((schema / filename).read_text(encoding='utf-8'))


def downgrade():
    raise RuntimeError('Retain administrative decisions and membership history; use a reviewed forward migration')
