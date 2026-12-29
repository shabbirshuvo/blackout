from alembic import context

from blackout.app import make_engine
from blackout.config import Settings
from blackout.models import Base, UtcTime

url = context.config.attributes.get("url") or Settings().database_url


def render_item(type_, obj, autogen_context):
    if type_ == "type" and isinstance(obj, UtcTime):
        return "sa.DateTime()"
    return False


def compare_type(_context, _inspected, _column, inspected_type, model_type):
    return False if isinstance(model_type, UtcTime) else None


with make_engine(url).connect() as connection:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        render_as_batch=True,
        render_item=render_item,
        compare_type=compare_type,
    )
    with context.begin_transaction():
        context.run_migrations()
