# Changelog

Every PR adds its own entry in the same commit as the code. CI fails the PR if this
file is untouched — apply the `no-changelog` label to skip that for genuine
non-changes.

**Add your bullet under `## Unreleased` → `### Changes`, not directly under
`## Unreleased`.** One bullet per change, ending with the PR number:

```
- fix(consultation): planning ref no longer lost on save (#832)
```

Use `### Notes` only for things a reader of the release needs to know beyond the
change itself — a manual step, a caveat, a follow-up.

`## Unreleased` is the only section you ever edit. On release, `./release` moves
everything under it into `changelogs/vX.Y.Z.md` and leaves the headings empty again.

---

## Unreleased

### Changes
- fix(controlled_list): Assessment Type and Area or Feature list their "1." to "22." items in numeric order, not 1, 10, 11, 2
- fix(workflows): Risk Assessment's risk evaluation is severity × likelihood again (#964)
- fix(workflows): granting a licence on Record Decision moves to the Letter step without waiting for the banner, and no longer leaves Undo showing
- fix(workflows): granting a licence no longer 500s on the workflow history save, and the licence number is stored in the history
- feat(migrations): Heritage Asset Category Type offers Vernacular on existing databases (#968)
- fix(resource-instance-select): a resource created from a picker shows its name straight away instead of Undefined
- ci: the static and final images build only on dev, main and the prod branch, and still build there when the ZAP scan is skipped
- fix(activity): Activity search results show the site address (county, town or city, postcode) as their description again instead of "Undefined"; existing records refresh on resave or `manage.py es index_database`
- perf(dashboards): the excavation dashboard reads its licence cards off tiles like the other dashboards; the dashboard finds a user's person and groups in one query each and no longer caches, so group changes show straight away
- fix(workflows): Licensing grants a licence number again with legacy numbers present, its Summary and cover letter read the v8 nodes, licence letters find their templates, Communications rows save, and Record Decision fills Valid Until again
- fix(workflows): a double click on a multi-row step's save no longer creates every new row twice
- fix(workflows): multi-row steps keep their field defaults for every row, not just the first
- fix(workflows): an empty multi-row step can be skipped again, a rejected save can be retried, and date fields clear between entries
- fix(workflows): Communication Date starts on today, Extension Applied is read-only, Actual Start Date can be in the future, and Record Decision keeps an extension's Valid Until
- test(cypress): the licensing spec follows its UAT checklist, with seeded directors for the open-application counts
- fix(workflows): an approved licence extension updates Valid Until, a declined transfer of licence no longer moves the licence, and saving a licence report no longer takes ~8s
- fix(workflows): the licence cover letter loads in full, shows who decided it, and escapes names and addresses; the open-applications check no longer errors
- fix(security): the ORM endpoint no longer echoes an unknown model name back as HTML
- fix(workflows): State Care Initial Step shows the asset's SMR number locked, and Open Selected lists every survey for the chosen asset
- test(cypress): archive cataloguing spec follows its UAT checklist
- fix(workflows): Excavation Site Visit shows the licence details, and its launcher lists every site visit by its ESV reference
- fix(workflows): merges complete (the merged asset is marked deleted with the v8 node), the merge map loads, and Relate only offers assets with an SMR number
- test(cypress): HA designation spec follows its UAT checklist, on its own seeded asset
- fix(workflows): Evaluation Meeting's launcher lists every meeting for a building
- fix(dashboard): Counter on the dashboard correctly displays each item in the list

### Notes
- Numbered list order (migration 8024) is not part of the list XML: a re-run of `load_package` puts Assessment Type and Area or Feature back in alphabetical order until the alizarin sort order fix lands.
- State Care: run `python manage.py plugin update -s coral/plugins/state-care-condition-survey-workflow.json` after deploying.
- Excavation Site Visit: run `python manage.py plugin update -s coral/plugins/excavation-site-visit-workflow.json` after deploying.
