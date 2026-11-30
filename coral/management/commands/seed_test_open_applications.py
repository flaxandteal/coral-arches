import uuid

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.test import RequestFactory

from arches.app.models.models import Node, ResourceInstance
from arches.app.models.resource import Resource
from arches.app.models.tile import Tile

from coral.management.commands.seed_test_issue_report import (
    PERSON_FULL_NAME_NODE,
    PERSON_GRAPH,
    PERSON_NAME_NODEGROUP,
)
from coral.utils.reference_values import reference_value
from coral.utils.test_seed_guard import require_test_environment

LICENCE_GRAPH = "cc5da227-24e7-4088-bb83-a564c4331efd"
LICENCE_NAME_NODEGROUP = "59d65ec0-48b9-11ee-84da-0242ac140007"
LICENCE_NAME_NODE = "59d6676c-48b9-11ee-84da-0242ac140007"
CONTACTS_NODEGROUP = "6d290832-5891-11ee-a624-0242ac120004"
LICENSEE_NODE = "6d294784-5891-11ee-a624-0242ac120004"
APPLICATION_DETAILS_NODEGROUP = "4f0f655c-48cf-11ee-8e4e-0242ac140007"
REPORT_CLASSIFICATION_NODE = "ff3de496-7117-11ef-83a1-0242ac120006"
NOT_RECEIVED = "36218b55-7847-59eb-8033-5f2fa3d77da8"
FINAL = "85b08591-c202-5ef2-9017-b56cc32dfefd"

# The Nominated Excavation Director check counts a person's licences (the grey box) and
# those whose report is still Not Received (open, the coloured box; limit 6).
PEOPLE = {
    "Open Apps Four": (4, 0),
    "Open Apps Five": (5, 0),
    "Open Apps Six": (6, 0),
    "Open Apps Seven": (7, 0),
    "Closed Apps One": (0, 1),
    "Closed Apps Three": (0, 3),
}


def text(value):
    return {"en": {"value": value, "direction": "ltr"}}


def seed_id(*parts):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "coral-e2e:open-applications:" + ":".join(parts)))


class Command(BaseCommand):
    help = (
        "Create people with a set number of open (report Not Received) and closed "
        "licences, for the licensing spec's director checks. Re-running updates them in "
        "place. TEST ENVIRONMENTS ONLY - never run this against a real deployment."
    )

    def handle(self, *args, **options):
        require_test_environment("seed_test_open_applications")

        classifications = {item: reference_value(item) for item in (NOT_RECEIVED, FINAL)}
        if not all(classifications.values()):
            raise CommandError("The report classification list items are not loaded")

        # Tile functions dereference request.user; escape_function keeps notifications and
        # licence numbers out of the seed.
        request = RequestFactory().post("/")
        request.user = User.objects.filter(is_superuser=True).order_by("id").first()
        context = {"escape_function": True}

        for name, (open_count, closed_count) in PEOPLE.items():
            person_id = seed_id(name)
            self._resource(person_id, PERSON_GRAPH, request)
            self._tile(person_id, PERSON_NAME_NODEGROUP, {PERSON_FULL_NAME_NODE: text(name)}, request, context)
            Resource.objects.get(pk=person_id).index()

            licences = [(n, NOT_RECEIVED) for n in range(open_count)] + [(n, FINAL) for n in range(closed_count)]
            for n, classification in licences:
                licence_id = seed_id(name, classification, str(n))
                self._resource(licence_id, LICENCE_GRAPH, request)
                self._tile(licence_id, LICENCE_NAME_NODEGROUP,
                           {LICENCE_NAME_NODE: text(f"Excavation Licence {name} {n + 1}")}, request, context)
                self._tile(licence_id, CONTACTS_NODEGROUP,
                           {LICENSEE_NODE: [{"resourceId": person_id}]}, request, context)
                self._tile(licence_id, APPLICATION_DETAILS_NODEGROUP,
                           {REPORT_CLASSIFICATION_NODE: classifications[classification]}, request, context)
                # The director check searches Elasticsearch.
                Resource.objects.get(pk=licence_id).index()

        self.stdout.write(self.style.SUCCESS(f"Seeded {len(PEOPLE)} people with open and closed licences"))

    def _resource(self, resource_id, graph_id, request):
        if not ResourceInstance.objects.filter(pk=resource_id).exists():
            Resource(resourceinstanceid=resource_id, graph_id=graph_id).save(request=request)

    def _tile(self, resource_id, nodegroup_id, values, request, context):
        tile = Tile.objects.filter(resourceinstance_id=resource_id, nodegroup_id=nodegroup_id).first()
        if tile is None:
            tile = Tile(
                tileid=uuid.uuid5(uuid.NAMESPACE_URL, f"coral-e2e:{resource_id}:{nodegroup_id}"),
                resourceinstance_id=resource_id,
                nodegroup_id=nodegroup_id,
                data={
                    str(node.pk): None
                    for node in Node.objects.filter(nodegroup_id=nodegroup_id).exclude(datatype="semantic")
                },
            )
        tile.data.update(values)
        tile.save(request=request, context=context)
