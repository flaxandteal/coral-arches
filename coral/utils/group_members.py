"""Group membership read off tiles, without hydrating the groups or the members."""

from querysets_shim.values import EMPTY, values_by_resource, related_resource_ids


def group_member_ids(group_ids):
    """{group id: its member resource ids}; a group with no members tile is left out."""
    from querysets_shim.models import Group

    group_ids = [str(id) for id in group_ids]
    groups = values_by_resource(Group, group_ids, ['members'])
    return {
        id: [member for tile in groups[id].all('members') for member in related_resource_ids(tile)]
        for id in group_ids
        if id in groups
    }


def person_members(group_ids):
    """{person id: full name} for the people in these groups.

    A group can contain other groups, and those have no tile in Person's name
    nodegroup, so asking Person for the name drops them.
    """
    from querysets_shim.models import Person

    if not group_ids:
        return {}

    member_ids = [id for ids in group_member_ids(group_ids).values() for id in ids]

    names = values_by_resource(Person, member_ids, ['full_name'])
    people = {}
    for id in member_ids:
        name = names.get(id, EMPTY).get('full_name')
        if name and id not in people:
            people[id] = name
    return people


def groups_containing(member_id):
    """Ids of the groups that list this resource directly among their members."""
    from arches.app.models.models import TileModel
    from querysets_shim.models import Group

    node = Group._._node_objects_by_alias()['members']
    tiles = TileModel.objects.filter(
        nodegroup_id=node.nodegroup_id,
        **{f'data__{node.nodeid}__contains': [{'resourceId': str(member_id)}]},
    )
    return [str(id) for id in tiles.values_list('resourceinstance_id', flat=True).distinct()]
