from django.db import migrations

ACTIVITY_GRAPHID = "b9e0701e-5463-11e9-b5f5-000d3ab1e588"
DESCRIPTOR_FUNCTION = "60000000-0000-0000-0000-000000000001"
ADDRESSES_NODEGROUP = "a5416b3d-f121-11eb-85b4-a87eeabdefba"
ACTIVITY_DESCRIPTION_NODEGROUP = "a472226f-9937-11ea-966a-f875a44e0e11"
ADDRESS_TEMPLATE = "<County Value> <Town or City Value> <Postcode Value>"
STALE_TEMPLATE = "<Activity Description>"


def set_description(new_nodegroup, new_template, old_nodegroup):
    return f"""
    UPDATE functions_x_graphs SET config = jsonb_set(config, '{{descriptor_types,description}}',
        '{{"nodegroup_id": "{new_nodegroup}", "string_template": "{new_template}"}}')
    WHERE graphid = '{ACTIVITY_GRAPHID}' AND functionid = '{DESCRIPTOR_FUNCTION}'
    AND config->'descriptor_types'->'description'->>'nodegroup_id' = '{old_nodegroup}';
    """


class Migration(migrations.Migration):

    dependencies = [
        ("coral", "8024_numbered_list_sortorder"),
    ]

    operations = [
        migrations.RunSQL(
            set_description(ADDRESSES_NODEGROUP, ADDRESS_TEMPLATE, ACTIVITY_DESCRIPTION_NODEGROUP),
            set_description(ACTIVITY_DESCRIPTION_NODEGROUP, STALE_TEMPLATE, ADDRESSES_NODEGROUP),
        ),
    ]
