from django.apps import AppConfig as BaseAppConfig


class AppConfig(BaseAppConfig):
    name = "peripatos"
    verbose_name = "Peripatos"

    def ready(self):
        from . import mcp_tools  # noqa: F401 — registra las herramientas MCP de la app
