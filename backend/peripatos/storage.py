from django.conf import settings
from django.core.files.storage import storages
from django.http import Http404
from django.views.static import serve


def private_storage():
    """Ficheros fuera de /media: nginx no los sirve y solo se descargan a través de la API."""
    return storages["private"]


def private_file(request, path):
    """Enlaces a ficheros privados en el admin. Siempre como descarga: pueden ser subidas de usuarios."""
    response = serve(request, path, document_root=settings.PRIVATE_ROOT)
    response["Content-Disposition"] = "attachment"
    return response


def page_not_found_view(request, *args, **kwargs):
    raise Http404
