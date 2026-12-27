from celery import shared_task


@shared_task(name="generation.tasks.run_job")
def run_job(job_id: int) -> None:
    from .services import run

    run(job_id)
