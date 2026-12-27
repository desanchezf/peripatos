from django.db.models import Avg, Count, F, FloatField
from django.db.models.functions import Cast
from django.utils import timezone

from labs.models import Lab, LabCompletion
from quizzes.models import Attempt, Quiz
from roadmap.services import build_roadmaps
from theory.models import Material, ReadingProgress

from .models import Notice


def _notices(user, roadmaps):
    today = timezone.localdate()
    notices = [
        {"id": f"notice-{n.id}", "notice_id": n.id, "title": n.title, "body": n.body, "level": n.level, "link": None}
        for n in Notice.objects.filter(active=True).exclude(dismissed_subs__contains=[user.sub])
    ]
    for roadmap in roadmaps:
        target = roadmap["target_date"]
        if target and target < today and not roadmap["completed"]:
            notices.append(
                {
                    "id": f"training-{roadmap['id']}",
                    "notice_id": None,
                    "title": f"Formación fuera de plazo: {roadmap['title']}",
                    "body": f"La fecha objetivo era el {target:%d/%m/%Y}.",
                    "level": "warning",
                    "link": f"/roadmap/{roadmap['id']}",
                }
            )
    return notices


def build_dashboard(user):
    roadmaps = build_roadmaps(user)
    pending_trainings = [roadmap for roadmap in roadmaps if not roadmap["completed"]]

    materials = list(Material.objects.all())
    progress = {p.material_id: p for p in ReadingProgress.objects.filter(owner_sub=user.sub)}
    pending_readings = [m for m in materials if m.id not in progress or progress[m.id].finished_at is None]
    # Primero lo empezado, y lo último que se leyó antes
    pending_readings.sort(
        key=lambda m: (progress[m.id].updated_at.timestamp() * -1 if m.id in progress else 0, m.title)
    )

    quizzes = (
        Quiz.objects.select_related("topic").annotate(question_count=Count("questions")).filter(question_count__gt=0)
    )
    attempted = set(Attempt.objects.filter(owner_sub=user.sub).values_list("quiz_id", flat=True))
    pending_quizzes = [quiz for quiz in quizzes if quiz.id not in attempted]
    average = Attempt.objects.filter(owner_sub=user.sub, total__gt=0).aggregate(
        value=Avg(Cast(F("score"), FloatField()) * 100 / F("total"))
    )["value"]

    done_labs = LabCompletion.objects.filter(owner_sub=user.sub).count()
    total_labs = Lab.objects.count()

    finished = len(materials) - len(pending_readings)
    in_progress = sum(1 for m in pending_readings if m.id in progress and progress[m.id].percent > 0)
    total_steps = sum(roadmap["total_steps"] for roadmap in roadmaps)
    done_steps = sum(roadmap["done_steps"] for roadmap in roadmaps)

    return {
        "metrics": {
            "readings": {
                "pending": len(pending_readings),
                "in_progress": in_progress,
                "finished": finished,
                "total": len(materials),
            },
            "trainings": {
                "pending": len(pending_trainings),
                "total": len(roadmaps),
                "percent": round(100 * done_steps / total_steps) if total_steps else 0,
            },
            "quizzes": {"pending": len(pending_quizzes), "total": len(quizzes)},
            "labs": {"pending": total_labs - done_labs, "total": total_labs},
            "average_score": round(average) if average is not None else None,
        },
        "notices": _notices(user, roadmaps),
        "pending_quizzes": [
            {
                "id": quiz.id,
                "title": quiz.title,
                "topic": quiz.topic.name if quiz.topic else None,
                "question_count": quiz.question_count,
            }
            for quiz in pending_quizzes
        ],
        "pending_readings": [
            {
                "id": m.id,
                "title": m.title,
                "kind_label": m.get_kind_display(),
                "format": m.format,
                "percent": progress[m.id].percent if m.id in progress else 0,
            }
            for m in pending_readings
        ],
    }
