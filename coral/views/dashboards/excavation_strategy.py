from django.db.models import Count, Exists, F, OuterRef, Q, Subquery
from django.db.models.fields.json import KeyTextTransform
from arches.app.models.models import ResourceInstance, TileModel
from coral.views.dashboards.base_strategy import TaskStrategy
from coral.views.dashboards.dashboard_utils import Utilities, format_date
from coral.utils.reference_values import reference_label
from querysets_shim.adapter import admin
from querysets_shim.values import EMPTY, active_language, values_by_resource, related_resource_ids

LICENCE_ALIASES = [
    'name', 'licence_number_value', 'cm_reference_number', 'valid_until_date',
    'report_classification_type', 'licensee', 'employing_body', 'associated_activities',
]
SORT_COLUMNS = {'resourceinstance__createdtime': 'createdtime', 'valid_until_date': 'sort_valid_until'}


class ExcavationTaskStrategy(TaskStrategy):
    def get_tasks(self, groupId, userResourceId, page=1, page_size=8, sort_by='resourceinstance__createdtime', sort_order='desc', filter='all'):
        from querysets_shim.models import Activity, License, Organization, Person
        with admin():
            language = active_language()
            nodes = License._._node_objects_by_alias()

            def tiles_of(alias):
                return TileModel.objects.filter(
                    resourceinstance_id=OuterRef('pk'), nodegroup_id=nodes[alias].nodegroup_id)

            # Licence applications carry an EL/ reference; other Licence resources are not dashboard items.
            reference = nodes['resourceid']
            applications = TileModel.objects.filter(
                nodegroup_id=reference.nodegroup_id,
                **{f'data__{reference.nodeid}__{language}__value__startswith': 'EL/'})
            licences = ResourceInstance.objects.filter(
                graph_id=License._graphid, pk__in=Subquery(applications.values('resourceinstance_id')))

            report = nodes['report_classification_type']

            def has_status(status):
                return Exists(tiles_of('report_classification_type').filter(
                    **{f'data__{report.nodeid}__contains': [{'labels': [{'value': status}]}]}))

            # One query counts every status and the total; aggregate names must be plain
            # identifiers, so each status gets a slot name.
            statuses = [option['id'] for option in self.get_filter_options() if option['id'] != 'all']
            slots = {f'status_{index}': status for index, status in enumerate(statuses)}
            tallies = licences.aggregate(
                total=Count('pk'),
                **{slot: Count('pk', filter=Q(has_status(status))) for slot, status in slots.items()},
            )
            counts = {status: tallies[slot] for slot, status in slots.items()}

            if filter != 'all':
                licences = licences.filter(has_status(filter))

            # A licence can hold several decision tiles; use the first one with a date, as the card does.
            valid_until = tiles_of('valid_until_date').annotate(
                valid_until_date=KeyTextTransform(str(nodes['valid_until_date'].nodeid), 'data'),
            ).filter(valid_until_date__isnull=False).order_by('sortorder', 'tileid')
            licences = licences.annotate(sort_valid_until=Subquery(valid_until.values('valid_until_date')[:1]))

            total_resources = counts.get(filter, tallies['total'])

            column = SORT_COLUMNS.get(sort_by, 'createdtime')
            # Licences without a date go last whichever way the list is sorted.
            sort_column = F(column).desc(nulls_last=True) if sort_order == 'desc' else F(column).asc(nulls_last=True)
            order = [sort_column, 'resourceinstanceid']
            start_index = (page - 1) * page_size
            rows = list(licences.order_by(*order).values('resourceinstanceid', 'createdtime')[start_index:start_index + page_size])
            ids = [str(row['resourceinstanceid']) for row in rows]

            fields = values_by_resource(License, ids, LICENCE_ALIASES)
            person_ids, body_ids, activity_ids = [], [], []
            for values in fields.values():
                person_ids += related_resource_ids(values.get('licensee'))
                body_ids += related_resource_ids(values.get('employing_body'))
                activity_ids += related_resource_ids(values.get('associated_activities'))

            prefetched = {
                'fields': fields,
                'created': {str(row['resourceinstanceid']): row['createdtime'] for row in rows},
                'people': values_by_resource(Person, person_ids, ['full_name']),
                'bodies': values_by_resource(Organization, body_ids, ['organization_name']),
                'activities': values_by_resource(Activity, activity_ids, ['activity_name']),
                'response_slug': Utilities().get_response_slug(groupId) if groupId else None,
            }

            tasks = [self.build_data(id, groupId, prefetched) for id in ids]

            return tasks, total_resources, {'Report Status': counts}

    def get_sort_options(self):
        return [
            {'id': 'resourceinstance__createdtime', 'name': 'Created At'},
            {'id': 'valid_until_date', 'name': 'Valid Until'}
        ]

    def get_filter_options(self, groupId=None):
        return [
            {'id': 'all', 'name': 'All'},
            {'id': 'Final', 'name': 'Final'},
            {'id': 'Preliminary', 'name': 'Preliminary'},
            {'id': 'Interim', 'name': 'Interim'},
            {'id': 'Unclassified', 'name': 'Unclassified'},
            {'id': 'Summary', 'name': 'Summary'},
            {'id': 'Not Received', 'name': 'Not Received'}
        ]

    def build_data(self, resource_id, groupId, prefetched):
        values = prefetched['fields'].get(resource_id, EMPTY)

        display_name = values.get('name') or ''
        if display_name.startswith("Excavation Licence"):
            display_name = display_name[len("Excavation Licence"):].strip()

        site_names = (prefetched['activities'].get(id, EMPTY).get('activity_name')
                      for id in related_resource_ids(values.get('associated_activities')))

        return {
            'id': resource_id,
            'state': 'Excavation',
            'displayname': display_name,
            'sitename': next((name for name in site_names if name), None),
            'createdat': str(prefetched['created'][resource_id]),
            'cmreference': values.get('cm_reference_number'),
            'validuntildate': format_date(next((date for date in values.all('valid_until_date') if date), None)),
            'employingbody': self.names(values.get('employing_body'), prefetched['bodies'], 'organization_name'),
            'nominateddirectors': self.names(values.get('licensee'), prefetched['people'], 'full_name'),
            'reportstatus': reference_label(values.get('report_classification_type')) or None,
            'licencenumber': values.get('licence_number_value'),
            'responseslug': prefetched['response_slug'],
        }

    def names(self, value, resources, alias):
        names = [resources.get(id, EMPTY).get(alias) for id in related_resource_ids(value)]
        return [name for name in names if name]
