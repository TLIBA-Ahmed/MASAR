"""Restrict the new confidential CDIS form records to psychologists."""
from alembic import op

revision='021'
down_revision='020'
branch_labels=None
depends_on=None


def upgrade():
    connection=op.get_bind()
    definition=connection.exec_driver_sql("SELECT pg_get_functiondef('authz.record_allowed(text,text,integer,text,text)'::regprocedure)").scalar_one()
    marker="SELECT authz.case_allowed(case_key,'general','read')"
    guard=""" AND (resource_key NOT IN (case_key||'-F18',case_key||'-F19',case_key||'-F20',case_key||'-F21',case_key||'-F22')
      OR (category_key='psychological' AND sensitivity_level>=3 AND authz.has_role('psychologist')
          AND authz.has_scope(case_key,'psychological.'||operation)
          AND authz.has_scope(case_key,'confidential.'||operation)
          AND current_setting('masar.purpose',true) NOT IN ('browser.read','recommendation.generate')))"""
    if definition.count(marker)!=1:raise RuntimeError('Review the record policy before adding the CDIS form guard')
    connection.connection.driver_connection.execute(definition.replace(marker,marker+guard,1))


def downgrade():
    raise RuntimeError('Keep protection for confidential CDIS form records')
