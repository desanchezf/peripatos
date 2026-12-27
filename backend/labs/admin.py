from django.contrib import admin

from .models import Lab, LabCompletion


@admin.register(Lab)
class LabAdmin(admin.ModelAdmin):
    list_display = ["title", "updated_at"]
    search_fields = ["title", "statement", "theory"]


@admin.register(LabCompletion)
class LabCompletionAdmin(admin.ModelAdmin):
    list_display = ["lab", "owner_sub", "completed_at"]
    list_filter = ["lab"]
    readonly_fields = ["owner_sub", "lab", "completed_at"]

    def has_add_permission(self, request):
        return False
