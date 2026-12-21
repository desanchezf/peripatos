from django.db import transaction
from rest_framework import serializers

from peripatos.editing import NestedId, StaffEditViewSet, assign, sync_children

from .models import Choice, Question, Quiz, Topic


class ChoiceEdit(serializers.Serializer):
    id = NestedId()
    text = serializers.CharField(max_length=500)
    is_correct = serializers.BooleanField(default=False)


class QuestionEdit(serializers.Serializer):
    id = NestedId()
    text = serializers.CharField()
    explanation = serializers.CharField(allow_blank=True, required=False, default="")
    choices = ChoiceEdit(many=True)

    def validate_choices(self, choices):
        if len(choices) < 2:
            raise serializers.ValidationError("Cada pregunta necesita al menos dos respuestas.")
        if not any(choice["is_correct"] for choice in choices):
            raise serializers.ValidationError("Marca al menos una respuesta correcta.")
        return choices


class QuizEditSerializer(serializers.ModelSerializer):
    topic_name = serializers.CharField(max_length=120, allow_blank=True, required=False, default="")
    questions = QuestionEdit(many=True, required=False, default=list)

    class Meta:
        model = Quiz
        fields = ["id", "title", "description", "topic_name", "questions"]

    def to_representation(self, quiz):
        return {
            "id": quiz.id,
            "title": quiz.title,
            "description": quiz.description,
            "topic_name": quiz.topic.name if quiz.topic else "",
            "questions": [
                {
                    "id": q.id,
                    "text": q.text,
                    "explanation": q.explanation,
                    "choices": [{"id": c.id, "text": c.text, "is_correct": c.is_correct} for c in q.choices.all()],
                }
                for q in quiz.questions.all()
            ],
        }

    @transaction.atomic
    def save(self, **kwargs):
        data = self.validated_data
        quiz = self.instance or Quiz()
        assign(quiz, data, ["title", "description"])
        name = data.get("topic_name", "").strip()
        quiz.topic = Topic.objects.get_or_create(name=name)[0] if name else None
        quiz.save()

        def save_question(question, item, index):
            question = question or Question(quiz=quiz)
            assign(question, item, ["text", "explanation"])
            question.order = index
            question.save()

            def save_choice(choice, choice_item, _):
                choice = choice or Choice(question=question)
                assign(choice, choice_item, ["text", "is_correct"]).save()
                return choice

            sync_children(question.choices, item["choices"], save_choice)
            return question

        sync_children(quiz.questions, data.get("questions", []), save_question)
        self.instance = quiz
        return quiz


class QuizEditViewSet(StaffEditViewSet):
    queryset = Quiz.objects.select_related("topic").prefetch_related("questions__choices")
    serializer_class = QuizEditSerializer
