from django.db import migrations

ASSESSMENT_TYPE_LIST = "b877bbef-ee8c-591e-96f1-3313762f8ed1"
AREA_OR_FEATURE_LIST = "3a7d2a5e-608b-57ca-b1df-a0f1ae6652aa"

# Items are stored alphabetical (1, 10, 11, 2...) because the import gave them all the
# same sortorder. Order them by the number in their "N. text" label. A fresh build runs
# migrations before load_package, so a missing list is skipped, as is one with any label
# lacking a number or repeating one.
numbered_sortorder = r"""
    DO $$
    DECLARE
        target_list uuid;
        total integer;
        numbered integer;
        distinct_numbers integer;
    BEGIN
        IF to_regclass('arches_controlled_lists_listitem') IS NULL THEN
            RETURN;
        END IF;
        FOREACH target_list IN ARRAY ARRAY['{assessment}', '{area}']::uuid[] LOOP
            SELECT count(*), count(m.num), count(DISTINCT m.num) INTO total, numbered, distinct_numbers
            FROM arches_controlled_lists_listitem i
            LEFT JOIN arches_controlled_lists_listitemvalue v
                ON v.list_item_id = i.id AND v.valuetype_id = 'prefLabel' AND v.languageid = 'en'
            LEFT JOIN LATERAL (SELECT (regexp_match(v.value, '^(\d+)\.'))[1]::int AS num) m ON true
            WHERE i.list_id = target_list;
            IF total = 0 THEN
                CONTINUE;
            END IF;
            IF numbered <> total OR distinct_numbers <> total THEN
                RAISE NOTICE 'List %: labels are not uniquely numbered, left in place', target_list;
                CONTINUE;
            END IF;
            UPDATE arches_controlled_lists_listitem i
            SET sortorder = (regexp_match(v.value, '^(\d+)\.'))[1]::int - 1
            FROM arches_controlled_lists_listitemvalue v
            WHERE v.list_item_id = i.id AND v.valuetype_id = 'prefLabel' AND v.languageid = 'en'
            AND i.list_id = target_list;
        END LOOP;
    END $$;
    """.format(assessment=ASSESSMENT_TYPE_LIST, area=AREA_OR_FEATURE_LIST)


class Migration(migrations.Migration):

    dependencies = [
        ("coral", "8023_letter_template_lists"),
    ]

    operations = [
        migrations.RunSQL(numbered_sortorder, migrations.RunSQL.noop),
    ]
