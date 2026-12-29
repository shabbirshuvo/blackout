from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.dialects.sqlite import insert

from .deps import Db, RateLimit, Strict, is_on
from .models import Usage, now

router = APIRouter(prefix="/api", tags=["usage"])
# Small, so that nobody can push the public number up quickly.
Number = Annotated[int, Field(ge=0, le=10)]


class Counts(Strict):
    """Only small numbers. There is no field in which a text would fit."""

    model: Annotated[str, StringConstraints(pattern=r"^own-[0-9]{1,3}$")]
    visits: Number = 0
    opened: Number = 0
    cleaned: Number = 0
    refused: Number = 0
    failed: Number = 0


EVENTS = [name for name in Counts.model_fields if name != "model"]


def cleaned_files(db: Db) -> int:
    return db.scalar(select(func.sum(Usage.number)).where(Usage.event == "cleaned")) or 0


@router.post("/count", status_code=204, dependencies=[Depends(RateLimit("count", 60, 3600))])
def count(body: Counts, db: Db) -> None:
    if not is_on(db, "counting"):
        return
    for event in EVENTS:
        if number := getattr(body, event):
            new = insert(Usage).values(
                day=now().date(), model=body.model, event=event, number=number
            )
            db.execute(
                new.on_conflict_do_update(
                    index_elements=["day", "model", "event"],
                    set_={"number": Usage.number + new.excluded.number},
                )
            )
    db.commit()
