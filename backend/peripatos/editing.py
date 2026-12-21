"""Edición del catálogo desde la web: solo staff. El resto de usuarios sigue con las vistas de lectura."""

from rest_framework import permissions, serializers, viewsets


class StaffEditViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAdminUser]
    pagination_class = None


class NestedId(serializers.IntegerField):
    """id de un hijo existente; sin él se crea uno nuevo."""

    def __init__(self, **kwargs):
        super().__init__(required=False, allow_null=True, **kwargs)


def sync_children(manager, items, save):
    """Deja en `manager` exactamente `items`, en orden.

    Actualiza los que traen id (así no se pierde el progreso que cuelga de ellos),
    crea los nuevos y borra los que ya no vienen. `save(obj | None, item, index)` devuelve el objeto guardado.
    """
    existing = {obj.id: obj for obj in manager.all()}
    keep = []
    for index, item in enumerate(items):
        obj = save(existing.get(item.get("id")), item, index)
        keep.append(obj.id)
    manager.exclude(id__in=keep).delete()


def assign(obj, data, fields):
    for field in fields:
        if field in data:
            setattr(obj, field, data[field])
    return obj
