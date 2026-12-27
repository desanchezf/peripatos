from django.contrib import admin

from .models import Training, TrainingStep


class TrainingStepInline(admin.TabularInline):
    model = TrainingStep
    extra = 1


@admin.register(Training)
class TrainingAdmin(admin.ModelAdmin):
    list_display = ["title", "target_date", "order"]
    search_fields = ["title", "description"]
    inlines = [TrainingStepInline]
