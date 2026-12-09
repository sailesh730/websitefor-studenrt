from fastapi import APIRouter, HTTPException, Response, status

from app.models.study import StudyTask
from app.schemas.api import StudyTaskCreate, StudyTaskResponse, StudyTaskUpdate
from app.utils.dependencies import CurrentUser, DbSession


router = APIRouter(tags=["study planner"])


@router.get("/tasks", response_model=list[StudyTaskResponse])
def list_tasks(user: CurrentUser, db: DbSession) -> list[StudyTask]:
    return db.query(StudyTask).filter(StudyTask.owner_id == user.id).order_by(
        StudyTask.due_date.is_(None), StudyTask.due_date, StudyTask.created_at.desc()
    ).all()


@router.post("/tasks", response_model=StudyTaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(payload: StudyTaskCreate, user: CurrentUser, db: DbSession) -> StudyTask:
    task = StudyTask(owner_id=user.id, **payload.model_dump())
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.patch("/tasks/{task_id}", response_model=StudyTaskResponse)
def update_task(
    task_id: str,
    payload: StudyTaskUpdate,
    user: CurrentUser,
    db: DbSession,
) -> StudyTask:
    task = db.query(StudyTask).filter(StudyTask.id == task_id, StudyTask.owner_id == user.id).first()
    if task is None:
        raise HTTPException(status_code=404, detail="Study task not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(task, key, value)
    db.commit()
    db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: str, user: CurrentUser, db: DbSession) -> Response:
    task = db.query(StudyTask).filter(StudyTask.id == task_id, StudyTask.owner_id == user.id).first()
    if task is None:
        raise HTTPException(status_code=404, detail="Study task not found.")
    db.delete(task)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/tasks/{task_id}/complete", response_model=StudyTaskResponse)
def toggle_task(task_id: str, user: CurrentUser, db: DbSession) -> StudyTask:
    task = db.query(StudyTask).filter(StudyTask.id == task_id, StudyTask.owner_id == user.id).first()
    if task is None:
        raise HTTPException(status_code=404, detail="Study task not found.")
    task.completed = not task.completed
    db.commit()
    db.refresh(task)
    return task
