"""Order in which unfinished processing tasks run.

Running tasks come first. Waiting tasks follow the stage queue, so moving a song up
also moves it up the preparation line. Tasks with no queue item (party prep, library
jobs) wait behind every queued song.
"""
from __future__ import annotations

from typing import Iterable

from sqlalchemy.orm import Session

from models import ProcessingTask, ProcessingTaskStatus, QueueItem

RUNNING_STATUSES = (
    ProcessingTaskStatus.DOWNLOADING.value,
    ProcessingTaskStatus.PROCESSING.value,
)
UNFINISHED_STATUSES = (ProcessingTaskStatus.PENDING.value, *RUNNING_STATUSES)


def waiting_sort_key(task_id: int, queue_position: float | None) -> tuple:
    if queue_position is None:
        return (1, 0, task_id)
    return (0, queue_position, task_id)


def ordered_task_ids(db: Session, task_ids: Iterable[int]) -> list[int]:
    """Sort waiting task ids by their song's place in the stage queue."""
    ids = list(task_ids)
    if not ids:
        return []
    positions = dict(
        db.query(ProcessingTask.id, QueueItem.position)
        .outerjoin(QueueItem, QueueItem.id == ProcessingTask.target_queue_item_id)
        .filter(ProcessingTask.id.in_(ids))
        .all()
    )
    return sorted(ids, key=lambda task_id: waiting_sort_key(task_id, positions.get(task_id)))


def ordered_unfinished_tasks(db: Session) -> list[ProcessingTask]:
    """Unfinished tasks in the order the worker will run them."""
    rows = (
        db.query(ProcessingTask, QueueItem.position)
        .outerjoin(QueueItem, QueueItem.id == ProcessingTask.target_queue_item_id)
        .filter(ProcessingTask.status.in_(UNFINISHED_STATUSES))
        .all()
    )
    return [
        task
        for task, position in sorted(
            rows,
            key=lambda row: (
                row[0].status not in RUNNING_STATUSES,
                *waiting_sort_key(row[0].id, row[1]),
            ),
        )
    ]
