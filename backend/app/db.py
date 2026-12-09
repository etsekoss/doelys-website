from collections.abc import Iterator
from functools import cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from app.config import DatabaseSettings


@cache
def get_engine() -> Engine:
    return create_engine(
        DatabaseSettings().database_url,
        pool_pre_ping=True,
        hide_parameters=True,  # Keeps customer data out of error logs.
        connect_args={"connect_timeout": 5},
    )


def get_session() -> Iterator[Session]:
    with Session(get_engine()) as session:
        yield session
