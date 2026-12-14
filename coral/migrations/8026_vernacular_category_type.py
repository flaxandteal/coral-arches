from django.db import migrations

CATEGORY_TYPE_LIST = "7b0414f7-8871-5a31-93f5-28114fecb428"
# Concept and prefLabel value ids from coral-graphs coral_extra_rdm/concepts/nihed_category_type_extension.xml.
VERNACULAR_ITEM = "415b4487-7747-4e05-8b56-1b5c53ce4151"
VERNACULAR_VALUE = "fa141adf-fcf5-469a-a859-254746dba905"

# A fresh build runs migrations before load_package, so the tables or the list may not exist yet.
# Keyed on the item, not the value: import_reference_data gives the label a random value id.
forward = f"""
DO $$
BEGIN
    -- Separate IF: PL/pgSQL plans a whole OR, so a missing table would throw.
    IF to_regclass('arches_controlled_lists_list') IS NULL THEN
        RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM arches_controlled_lists_list WHERE id = '{CATEGORY_TYPE_LIST}')
       OR EXISTS (SELECT 1 FROM arches_controlled_lists_listitem WHERE id = '{VERNACULAR_ITEM}') THEN
        RETURN;
    END IF;
    INSERT INTO arches_controlled_lists_listitem (id, uri, sortorder, guide, list_id)
    SELECT '{VERNACULAR_ITEM}', 'https://coral-her.flaxandteal.co.uk/{VERNACULAR_ITEM}',
           COALESCE(MAX(sortorder) + 1, 0), false, '{CATEGORY_TYPE_LIST}'
    FROM arches_controlled_lists_listitem
    WHERE list_id = '{CATEGORY_TYPE_LIST}' AND parent_id IS NULL;
    INSERT INTO arches_controlled_lists_listitemvalue (id, value, languageid, list_item_id, valuetype_id)
    VALUES ('{VERNACULAR_VALUE}', 'Vernacular', 'en', '{VERNACULAR_ITEM}', 'prefLabel');
END $$;
"""

reverse = f"""
DO $$
BEGIN
    IF to_regclass('arches_controlled_lists_listitem') IS NULL OR to_regclass('tiles') IS NULL THEN
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM tiles WHERE tiledata::text LIKE '%{VERNACULAR_ITEM}%') THEN
        RAISE NOTICE 'Vernacular is in use by tiles; leaving it in the Category Type list';
        RETURN;
    END IF;
    DELETE FROM arches_controlled_lists_listitemvalue WHERE list_item_id = '{VERNACULAR_ITEM}';
    DELETE FROM arches_controlled_lists_listitem WHERE id = '{VERNACULAR_ITEM}';
END $$;
"""


class Migration(migrations.Migration):

    dependencies = [
        ("coral", "8025_activity_address_description"),
    ]

    operations = [
        migrations.RunSQL(forward, reverse),
    ]
