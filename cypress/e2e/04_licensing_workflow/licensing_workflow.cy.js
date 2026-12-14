// Follows uat-checklists/licensing-workflow.md. Letters, file uploads and map drawing are
// left out, as in the other workflow specs, and so are the sheet's REMOVE sections.
describe('Going through the licensing Workflow', function () {
    const container = Cypress.env('CORAL_CONTAINER');

    before(() => {
        // CI seeds these in the workflow; locally the spec reseeds the stack it runs against.
        if (!container) return;
        cy.exec(
            `docker exec -e CORAL_ALLOW_TEST_SEED=1 ${container} sh -c ` +
            `"[ -f /web_root/ENV/bin/activate ] && . /web_root/ENV/bin/activate; cd /web_root/coral 2>/dev/null || cd /app; ` +
            `python manage.py seed_test_open_applications"`,
            { timeout: 180000, failOnNonZeroExit: true }
        );
    });

    beforeEach(() => {
        cy.login();
        cy.visit('/plugins/init-workflow', { timeout: 180000 });
    });

    // Seeded people and organisations (cypress/seed): the licence moves from one person to the other.
    const DIRECTOR = 'Test Person';
    const NEW_DIRECTOR = 'Another Person';
    const BODY = 'Test Organisation';
    const NEW_BODY = 'Another Organisation';
    const CREATED_BODY = `Created Organisation ${Date.now()}`;

    const FOOTER = '.tabbed-workflow-footer-button-container';
    const REAL_OPTIONS = '.select2-results__option:not(.loading-results):not(.select2-results__option--load-more):not(.select2-results__message)';
    const CALENDAR = '.bootstrap-datetimepicker-widget';
    const INFO_BOX = '.tabbed-workflow-step-information-box';
    const MANY_BUTTONS = '.btn-workflow-tile';
    const TILE_CARDS = '.wf-multi-tile-step-card';
    const ACTIVITY_GRAPH = 'b9e0701e-5463-11e9-b5f5-000d3ab1e588';
    const LICENCE_GRAPH = 'cc5da227-24e7-4088-bb83-a564c4331efd';

    // Set by the first test and used by the ones after it.
    const licence = {};

    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const todayString = () => `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;
    const firstOfMonth = () => `01-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;

    const widget = (alias) => `.widget-wrapper.${alias}`;
    const label = (alias, text) => cy.get(widget(alias), { timeout: 30000 }).should('contain.text', text);
    const notShown = (selector) => cy.get('body').should(($body) =>
        expect($body.find(selector).filter(':visible'), selector).to.have.length(0));
    const closeDropdown = () => {
        cy.get('.workflow-nav-tab.active').click();
        notShown('.select2-dropdown');
    };
    const openSelect = (alias) => {
        cy.document().then((doc) => doc.activeElement?.blur());
        cy.scrollToWidget(alias);
        cy.get(`${widget(alias)} .select2-selection`).first().click({ scrollBehavior: false });
        cy.get('.select2-dropdown', { timeout: 10000 }).should('be.visible');
    };
    const optionTexts = () => cy.get(REAL_OPTIONS, { timeout: 20000 })
        .then(($options) => $options.toArray().map((option) => option.textContent.trim()));

    // The dropdown offers exactly these options, in any order.
    const offers = (alias, expected) => {
        openSelect(alias);
        optionTexts().then((texts) => expect([...texts].sort()).to.deep.equal([...expected].sort()));
        closeDropdown();
    };

    // Searching for someone who doesn't exist offers "Create a new ..." only where creation is allowed.
    const createNew = (alias, offered, kinds = ['Person']) => {
        openSelect(alias);
        cy.get('.select2-container--open .select2-search__field:visible').first().type('xxxx');
        cy.wait(2500);
        kinds.forEach((kind) => cy.get('.select2-container--open .select2-results')
            .should(offered ? 'contain.text' : 'not.contain.text', `Create a new ${kind}`));
        closeDropdown();
    };

    // Creating from the picker's "Create a new ..." panel puts the typed name in the row at once.
    const createInline = (alias, kind, name) => {
        openSelect(alias);
        cy.get('.select2-container--open .select2-search__field:visible').first().type('xxxx');
        cy.get('.select2-container--open .select2-results', { timeout: 20000 }).contains(`Create a new ${kind}`).click();
        cy.get('[id="resource-creator-panel"]:visible input[type="text"]:visible', { timeout: 30000 }).first().type(name);
        cy.get('[id="resource-creator-panel"]:visible').contains('button', 'Add').click();
        cy.get('[id="resource-creator-panel"]:visible').contains('button', 'Return').click();
        selected(alias).should('contain.text', name).and('not.contain.text', 'Undefined');
    };

    const selected = (alias) => cy.get(`${widget(alias)} .rr-table-row`);
    const pick = (alias, name) => {
        cy.pickCardOption(alias, name);
        cy.wait(1500);
    };

    // A second pick replaces the first in a single picker and joins it in a multi picker.
    const single = (alias, first, second) => {
        pick(alias, first);
        pick(alias, second);
        selected(alias).should('have.length', 1).and('contain.text', second);
    };
    const multi = (alias, first, second) => {
        pick(alias, first);
        pick(alias, second);
        selected(alias).should('have.length', 2).and('contain.text', first).and('contain.text', second);
    };

    // Someone already picked can't be picked again.
    const noDuplicate = (alias, name) => {
        openSelect(alias);
        cy.select2Search(name);
        cy.get('.select2-results__option').contains(name).closest('.select2-results__option')
            .should('have.attr', 'aria-disabled', 'true');
        closeDropdown();
    };

    // The calendar opens on today; with maxDate: today the next month's days shown after this one are disabled.
    const futureDates = (alias, allowed) => {
        cy.scrollToWidget(alias);
        cy.get(`${widget(alias)} input.form-control`).first().click({ force: true });
        cy.get(`${CALENDAR} td.day.today:visible`).should('have.text', String(now.getDate()));
        cy.get(`${CALENDAR} td.day.new:visible`).first().should(allowed ? 'not.have.class' : 'have.class', 'disabled');
        cy.get('.workflow-nav-tab.active').click();
        notShown(CALENDAR);
    };

    const step = (title) => cy.get('.workflow-nav-tab.active', { timeout: 90000 }).should('contain.text', title);
    const forward = () => cy.workflowNext();

    const manyButton = (text) => cy.contains(MANY_BUTTONS, text);
    // A new selection reaches the tile a moment after select2 shows it; Add straight away keeps the old value.
    const addEntry = () => {
        cy.wait(2000);
        manyButton('Add').should('not.have.class', 'disabled').click();
        cy.wait(1000);
    };

    const infoBox = (heading, text) => {
        cy.get(INFO_BOX, { timeout: 30000 }).should('be.visible').and('contain.text', heading).and('contain.text', text);
        cy.get(`${INFO_BOX} .workflow-information-box-toggle`).should('be.visible').click();
        notShown(INFO_BOX);
    };

    const searchIds = (term) => cy.request({
        url: '/search/resources',
        qs: {
            'term-filter': JSON.stringify([{ inverted: false, type: 'string', context: '', context_label: '', id: term, text: term, value: term }]),
            'paging-filter': 1,
            tiles: false,
        },
    }).then((response) => response.body.results.hits.hits.map((hit) => hit._source.graph_id));
    // Indexing lags the save, so search until the licence and its activity both show up.
    const searchIndexed = (term, tries = 15) => searchIds(term).then((graphs) => {
        if ((graphs.includes(LICENCE_GRAPH) && graphs.includes(ACTIVITY_GRAPH)) || tries <= 1) return graphs;
        cy.wait(2000);
        return searchIndexed(term, tries - 1);
    });

    const closeLauncherDropdown = () => {
        cy.get('.select2-container--open .select2-search__field:visible').first().type('{esc}');
        notShown('.select2-dropdown');
    };

    const openLauncher = () => {
        cy.get('[href="/plugins/open-workflow?workflow-slug=licensing-workflow"] > .workflow-select-card', { timeout: 60000 }).click();
        cy.contains('button', 'Start New', { timeout: 60000 }).should('be.visible');
    };

    // Launch a new licence and save its Application ID.
    function initialiseLicence() {
        openLauncher();
        cy.contains('button', 'Start New').click();
        step('Initialise Excavation Licence');
        cy.get('[aria-label="Application ID"]', { timeout: 90000 }).should(($input) => expect($input.val()).to.match(/^EL\/\d{4}\//))
            .invoke('val').then((id) => { licence.pendingId = id; });
        // Initialisation runs server-side and can take a while on a busy machine.
        cy.workflowNext({ timeout: 360000 });
        step('Application Details');
    }

    function fillLocation() {
        cy.typeInCard('building_name_value', 'test building');
        cy.typeInCard('street_value', 'street');
        cy.typeInCard('town_or_city_value', 'city');
        cy.typeInCard('postcode_value', 'bt561ag');
        cy.pickCardOption('council', 'Causeway Coast and Glens');
    }

    it('Launches, initialises and records a granted, transferred and extended licence', function () {
        // Open Workflow
        openLauncher();
        cy.contains('Excavation Licensing').should('be.visible');
        cy.get('.select2-selection[aria-label^="Select Licence"]').first().should('contain.text', 'Start new or please select from below');
        cy.contains('button', 'Open Selected').should('be.disabled');
        cy.contains('button', 'Start New').click();

        // Initialise Excavation Licence
        step('Initialise Excavation Licence');
        cy.get('.workflow-name').should('have.text', 'Licensing');
        cy.get('.workflow-step-title').should('contain.text', 'Initialise Excavation Licence');
        infoBox('Important Information', 'Please note that it could take up to a minute to complete the initialisation for the Licence application.');
        label('resourceid', 'Application ID');
        cy.get('[aria-label="Application ID"]', { timeout: 90000 }).should('be.disabled')
            .and(($input) => expect($input.val()).to.match(/^EL\/\d{4}\//))
            .invoke('val').then((id) => { licence.appId = id; });
        cy.get(FOOTER).should('not.contain.text', 'Undo');
        // A double click still makes one licence.
        cy.get(FOOTER).find('button:not([disabled])').contains('Save and Continue').dblclick();
        step('Application Details');
        cy.then(() => searchIndexed(licence.appId)).then((graphs) => {
            expect(graphs.filter((graph) => graph === LICENCE_GRAPH), 'one licence').to.have.length(1);
            expect(graphs, 'its activity').to.include(ACTIVITY_GRAPH);
        });

        // Application Details
        label('activity_name', 'Site Name');
        cy.typeInCard('activity_name', 'Licensing Test Site');
        label('planning_reference', 'Planning Reference');
        cy.typeInCard('planning_reference', 'PLAN-TEST');
        label('cm_reference_number', 'CM Container Number');
        cy.typeInCard('cm_reference_number', 'CM-TEST');

        label('applicant', 'Applicant');
        createNew('applicant', true);
        single('applicant', NEW_DIRECTOR, DIRECTOR);

        label('licensee', 'Nominated Excavation Director(s)');
        createNew('licensee', true);
        pick('licensee', DIRECTOR);
        // A coloured box and a grey box per director; the grey box now counts every licence, not just approved ones.
        cy.get(`${widget('licensee')}`).invoke('text').should('match', /Ok\s*:\s*Test Person\s*This person has \d+ open applications\. It is ok to proceed\./)
            .and('match', /This licensee has had a total of \d+ licences\./);
        noDuplicate('licensee', DIRECTOR);
        pick('licensee', NEW_DIRECTOR);
        selected('licensee').should('have.length', 2);
        cy.get(`${widget('licensee')}`).invoke('text').should('match', /has \d+ open applications.*has \d+ open applications/s);
        // Removing one leaves the other's boxes; removing both leaves none.
        selected('licensee').contains(NEW_DIRECTOR).closest('.rr-table-row').find('button[data-bind*="deleteRelationship"]').first().click({ force: true });
        selected('licensee').should('have.length', 1);
        cy.get(`${widget('licensee')}`).invoke('text').should('not.match', /has \d+ open applications.*has \d+ open applications/s);

        label('employing_body', 'Employing Body');
        multi('employing_body', BODY, NEW_BODY);
        noDuplicate('employing_body', BODY);
        createInline('employing_body', 'Organization', CREATED_BODY);

        ['received_date_n1', 'acknowledged_date_n1'].forEach((alias) => futureDates(alias, false));
        ['proposed_start_date_n1', 'actual_start_date', 'actual_end_date'].forEach((alias) => futureDates(alias, true));
        label('received_date_n1', 'Received Date');
        label('acknowledged_date_n1', 'Acknowledged Date');
        label('proposed_start_date_n1', 'Proposed Start Date');
        label('actual_start_date', 'Actual Start Date');
        label('actual_end_date', 'Actual End Date');
        cy.replaceDate('received_date_n1', firstOfMonth());
        cy.replaceDate('acknowledged_date_n1', firstOfMonth());
        cy.fillDate('proposed_start_date_n1');
        cy.fillDate('actual_start_date');
        cy.fillDate('actual_end_date');
        label('duration', 'Duration');
        cy.typeInCard('duration', 'Two weeks');
        label('application_details_note', 'Notes');
        cy.get(`${widget('application_details_note')} .cke`).should('exist');
        cy.typeRichText('application_details_note', 'Application notes');

        // Out of the sheet (REMOVE), but Granted is what makes a licence number.
        cy.pickCardOption('application_stage_type', 'Granted');
        cy.get('[type="radio"]').first().click({ force: true });
        forward();

        // Location Details
        step('Location Details');
        fillLocation();
        forward();

        // Geospatial Details: drawing needs a Mapbox token, so only the fields around the map.
        step('Geospatial Details');
        label('geospatial_coordinates', 'Geospatial Coordinates');
        cy.get(widget('feature_shape')).should('exist');
        cy.pickCardOption('feature_shape');
        notShown('[aria-label*="Irish Grid"]');
        forward();

        // Additional Files
        step('Additional Files');
        [['application_form', 'Have you validated an Application Form?'], ['pow', 'Have you validated a POW file?'],
            ['council_letter', 'Have you validated a Council Letter?'], ['developer_funding_form', 'Have you validated a Developer Funding Form?']]
            .forEach(([alias, text]) => {
                label(alias, text);
                cy.setBooleanTrue(alias);
            });
        forward();

        // Communications
        step('Communications');
        cy.contains('.wf-step-multi-tile-container h4', 'Communications');
        cy.get(`${widget('date')} input.form-control`).first().should('have.value', todayString());
        futureDates('date', false);
        label('subject', 'Subject');
        label('communication_description', 'Email Content');
        label('attendees', 'Participants');
        createNew('attendees', true, ['Person', 'Organization']);
        cy.intercept('POST', '/tile').as('communicationSave');
        // First row on another date, then one left on the prefilled date.
        cy.replaceDate('date', firstOfMonth());
        cy.scrollToWidget('subject');
        cy.typeInCard('subject', 'First subject');
        cy.typeRichText('communication_description', 'First email');
        pick('attendees', DIRECTOR);
        addEntry();
        cy.get(TILE_CARDS).should('have.length', 1).and('contain.text', 'First subject').and('contain.text', firstOfMonth());
        cy.get(`${widget('date')} input.form-control`).first().should('have.value', todayString());
        cy.scrollToWidget('subject');
        cy.typeInCard('subject', 'Second subject');
        pick('attendees', NEW_DIRECTOR);
        addEntry();
        cy.get(TILE_CARDS).should('have.length', 2);
        cy.get(TILE_CARDS).first().should('contain.text', 'Second subject').and('contain.text', todayString());
        forward();
        cy.wait(['@communicationSave', '@communicationSave']).each((save) => expect(save.response.statusCode).to.eq(200));

        // Record Decision
        step('Record Decision');
        label('grade_e_decision', 'Cur Grade E Decision');
        offers('grade_e_decision', ['Grant licence', 'Do not grant licence']);
        cy.pickCardOption('grade_e_decision', 'Grant licence');
        label('grade_e_actor', 'Made By');
        createNew('grade_e_actor', false);
        multi('grade_e_actor', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_e_actor', DIRECTOR);
        label('grade_d_decision', 'Cur Grade D Decision');
        offers('grade_d_decision', ['Approved', 'Decline']);
        label('grade_d_actor', 'Made By');
        createNew('grade_d_actor', false);
        multi('grade_d_actor', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_d_actor', DIRECTOR);
        cy.get(`${widget('cm_reference_number')} input.form-control`).first().should('have.value', 'CM-TEST');

        // Issue Date: no future dates; Valid Until follows six months on.
        label('issue_date', 'Issue Date');
        futureDates('issue_date', false);
        cy.replaceDate('issue_date', firstOfMonth());
        cy.then(() => {
            const until = new Date(now.getFullYear(), now.getMonth() + 6, 0);
            cy.get(`${widget('valid_until_date')} input.form-control`).first()
                .should('have.value', `${pad(until.getDate())}-${pad(until.getMonth() + 1)}-${until.getFullYear()}`);
        });
        label('valid_until_date', 'Valid Until');
        cy.typeRichText('decision_notes', 'Decision notes');

        // Declining doesn't grant, even with the stage at Granted.
        cy.pickCardOption('grade_d_decision', 'Decline');
        forward();
        step('Letter');
        notShown('.ep-form-alert');
        cy.contains(FOOTER + ' button', 'Previous Step').click();
        step('Record Decision');

        // Approved and Granted: the licence number banner. Wait for the saved Decline to load before changing it.
        cy.get('.loading-mask:visible', { timeout: 60000 }).should('not.exist');
        cy.get(`${widget('grade_d_decision')} .select2-selection`, { timeout: 60000 }).first().should('contain.text', 'Decline');
        cy.pickCardOption('grade_d_decision', 'Approved');
        cy.get(`${widget('grade_d_decision')} .select2-selection`).first().should('contain.text', 'Approved');
        cy.intercept('POST', '/workflow_history/*').as('historySave');
        cy.contains(`${FOOTER} button:not([disabled])`, 'Save and Continue').click();
        cy.contains('.ep-form-alert:visible', /Application status is "Granted"\. Licence Number: AE\/\d{4}\/\d{3}\./, { timeout: 60000 })
            .invoke('text').then((text) => { licence.number = text.match(/AE\/\d{4}\/\d{3}/)[0]; });
        cy.contains('.ep-form-alert:visible', 'With that a licence number has been generated that will now be used to identify this application.');
        cy.get('.ep-form-alert:visible .ep-form-alert-default-dismiss').should('exist');
        cy.get('.ep-form-alert-buttons .btn:visible').contains('OK');
        step('Letter');
        cy.get('.ep-form-alert-default-dismiss i:visible').click();
        notShown('.ep-form-alert');
        step('Letter');
        cy.get('@historySave.all').should((calls) => {
            expect(calls.length).to.be.greaterThan(0);
            calls.filter((c) => c.response).forEach((c) => expect(c.response.statusCode).to.eq(200));
        });

        // The saved grant leaves Record Decision clean.
        cy.contains(FOOTER + ' button', 'Previous Step').click();
        step('Record Decision');
        cy.get(FOOTER).should('contain.text', 'Save and Continue').and('not.contain.text', 'Undo');
        forward();
        step('Letter');

        // Letter is left to the letters work.
        forward();

        // Amendments: transfer the licence to the new director, and extend it.
        step('Amendments');
        cy.contains('.wf-step-multi-tile-container h4', 'Transfer of Licence');
        cy.contains('.wf-step-multi-tile-container h4', 'Extension of Licence');

        createNew('former_licensee', false);
        multi('former_licensee', DIRECTOR, NEW_DIRECTOR);
        selected('former_licensee').contains(NEW_DIRECTOR).closest('.rr-table-row').find('button[data-bind*="deleteRelationship"]').first().click({ force: true });
        label('applicant_n1', 'New Applicant');
        createNew('applicant_n1', true);
        single('applicant_n1', DIRECTOR, NEW_DIRECTOR);
        createNew('new_licensee', true);
        pick('new_licensee', NEW_DIRECTOR);
        noDuplicate('new_licensee', NEW_DIRECTOR);
        multi('new_company', BODY, NEW_BODY);
        futureDates('date_requested_value', false);
        cy.replaceDate('date_requested_value', firstOfMonth());
        offers('grade_e_decision_n1', ['Approve transfer of licence', 'Do not approve transfer']);
        cy.pickCardOption('grade_e_decision_n1', 'Approve transfer of licence');
        label('grade_e_actor_n1', 'Made By');
        createNew('grade_e_actor_n1', false);
        multi('grade_e_actor_n1', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_e_actor_n1', DIRECTOR);
        cy.pickCardOption('grade_d_decision_n1', 'Approved');
        multi('grade_d_actor_n1', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_d_actor_n1', DIRECTOR);
        label('issued_date_value', 'Issued Date');
        futureDates('issued_date_value', false);
        cy.replaceDate('issued_date_value', firstOfMonth());
        cy.intercept('POST', '/tile').as('amendmentSave');
        cy.get(`.workflow-component:has(${widget('former_licensee')}) ${MANY_BUTTONS}`).contains('Add').click();

        // Extension: approved by both grades, to the end of next year. Extension Applied is the function's to set.
        cy.contains('.wf-step-multi-tile-container h4', 'Extension of Licence');
        label('extension_of_licence_applied', 'Extension Applied');
        cy.get(`${widget('extension_of_licence_applied')} label[role="radio"]`).filter(':visible')
            .should('have.length', 2).each(($radio) => expect($radio).to.have.class('disabled'));
        futureDates('date_of_request_value', false);
        cy.replaceDate('date_of_request_value', firstOfMonth());
        offers('grade_e_decision_n2', ['Approve extension', 'Do not approve extension']);
        cy.pickCardOption('grade_e_decision_n2', 'Approve extension');
        createNew('grade_e_actor_n2', false);
        multi('grade_e_actor_n2', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_e_actor_n2', DIRECTOR);
        cy.pickCardOption('grade_d_decision_n2', 'Approved');
        createNew('grade_d_actor_n2', false);
        multi('grade_d_actor_n2', DIRECTOR, NEW_DIRECTOR);
        noDuplicate('grade_d_actor_n2', DIRECTOR);
        label('issue_date_n1', 'Valid From');
        label('valid_until_date_n1', 'Valid To');
        futureDates('issue_date_n1', true);
        futureDates('valid_until_date_n1', true);
        cy.replaceDate('issue_date_n1', todayString());
        cy.replaceDate('valid_until_date_n1', `31-12-${now.getFullYear() + 1}`);
        cy.wait(2000);
        cy.get(`.workflow-component:has(${widget('date_of_request_value')}) ${MANY_BUTTONS}`).contains('Add').click();
        forward();
        cy.wait(['@amendmentSave', '@amendmentSave']).each((save) => expect(save.response.statusCode).to.eq(200));

        // Excavation Report
        step('Excavation Report');
        label('document_reference_value', 'Document Reference');
        futureDates('report_submitted', false);
        cy.replaceDate('report_submitted', firstOfMonth());
        // The sheet's five, which the list now joins with Received and Not Received.
        openSelect('classification_type');
        optionTexts().then((texts) => expect(texts).to.include.members(['Summary', 'Unclassified', 'Interim', 'Preliminary', 'Final']));
        closeDropdown();
        cy.pickCardOption('classification_type', 'Final');
        futureDates('classification_date_value', false);
        cy.replaceDate('classification_date_value', firstOfMonth());
        label('classified_by_value', 'Classified By');
        createNew('classified_by_value', false);
        pick('classified_by_value', DIRECTOR);
        offers('gis_dataset_received', ['N/A', 'No', 'Yes']);
        cy.pickCardOption('gis_dataset_received', 'Yes');
        offers('gis_dataset_checked_correct', ['N/A', 'No', 'Yes']);
        cy.pickCardOption('gis_dataset_checked_correct', 'Yes');
        offers('archaeology_found', ['No', 'Yes']);
        cy.pickCardOption('archaeology_found', 'Yes');
        futureDates('date_reported_value', false);
        cy.replaceDate('date_reported_value', firstOfMonth());
        cy.typeRichText('archaeology_description', 'Report notes');
        // Document Reference is what Add waits for.
        manyButton('Add').should('have.class', 'disabled');
        cy.scrollToWidget('document_reference_value');
        cy.typeInCard('document_reference_value', 'REPORT-1');
        addEntry();
        cy.get(TILE_CARDS).should('have.length', 1).and('contain.text', 'REPORT-1');
        cy.scrollToWidget('document_reference_value');
        cy.typeInCard('document_reference_value', 'REPORT-2');
        // Add also waits for the Classification Date, which the step makes required; the sheet only lists Document Reference.
        cy.get(`${widget('classification_date_value')} input.form-control`).first().should('have.value', '');
        manyButton('Add').should('have.class', 'disabled');
        cy.replaceDate('classification_date_value', firstOfMonth());
        cy.pickCardOption('classification_type', 'Interim');
        addEntry();
        cy.get(TILE_CARDS).should('have.length', 2);
        // Editing loads the report back into the fields, and saving it updates the entry.
        cy.get(TILE_CARDS).contains('REPORT-1').closest(TILE_CARDS).contains('Edit').click();
        cy.get(`${widget('document_reference_value')} input.form-control`).first().should('have.value', 'REPORT-1');
        cy.scrollToWidget('document_reference_value');
        cy.typeInCard('document_reference_value', 'REPORT-1 revised');
        cy.wait(2000);
        manyButton('Save').click();
        cy.get(TILE_CARDS).should('have.length', 2).and('contain.text', 'REPORT-1 revised');
        forward();

        // Summary
        step('Summary');
        infoBox('Workflow Complete: Review your work', 'Please review the summary information. You can go back to a previous step to make changes or "Quit Workflow" to discard your changes and start over');
        cy.then(() => cy.contains(`Excavation Licence ${licence.number}`, { timeout: 60000 }));
        cy.get(FOOTER).should('contain.text', 'Previous Step').and('not.contain.text', 'Next Step');

        // The approved extension moved the licence's Valid Until.
        cy.get('.workflow-nav-tab').contains('Record Decision').click();
        cy.get(`${widget('valid_until_date')} input.form-control`, { timeout: 60000 }).first()
            .should('have.value', `31-12-${now.getFullYear() + 1}`);

        cy.contains('Save and Complete Workflow').click();
        cy.get('body').then(($body) => {
            if ($body.find('.ep-form-alert-buttons .btn:visible').length) {
                cy.get('.ep-form-alert-buttons .btn:visible').first().click();
            }
        });
        cy.location('pathname', { timeout: 60000 }).should('include', '/plugins/init-workflow');
    });

    it('Reopens the licence with the transfer, licence number and reports in place', function () {
        openLauncher();
        cy.get('.select2-selection[aria-label^="Select Licence"]').first().click();
        cy.then(() => {
            cy.select2Search(licence.number);
            cy.get(REAL_OPTIONS, { timeout: 30000 }).contains(licence.number).click();
        });
        cy.contains('button', 'Open Selected').should('be.enabled').click();

        cy.get('.workflow-nav-tab', { timeout: 90000 }).contains('Application Details').click();
        // The transfer replaced the director and the applicant.
        selected('licensee').should('have.length', 1).and('contain.text', NEW_DIRECTOR);
        selected('applicant').should('have.length', 1).and('contain.text', NEW_DIRECTOR);

        cy.get('.workflow-nav-tab').contains('Record Decision').click();
        cy.then(() => cy.get(`${widget('licence_number_value')} input.form-control`, { timeout: 60000 }).first()
            .should('have.value', licence.number));

        cy.get('.workflow-nav-tab').contains('Excavation Report').click();
        cy.get(TILE_CARDS, { timeout: 60000 }).should('have.length', 2)
            .and('contain.text', 'REPORT-1 revised').and('contain.text', 'REPORT-2');
    });

    it('Explains what a transfer of licence is missing', function () {
        initialiseLicence();

        // Seeded directors (seed_test_open_applications): open applications against the limit of 6, and all their licences.
        cy.get('.loading-mask:visible', { timeout: 60000 }).should('not.exist');
        cy.get(`${widget('application_details_note')} .cke`, { timeout: 60000 }).should('exist');
        cy.wait(2000);
        [
            ['Open Apps Four', 'Ok', 4, 'It is ok to proceed.', 4],
            ['Open Apps Five', 'Ok', 5, 'It is ok to proceed.', 5],
            ['Open Apps Six', 'Maximum Limit', 6, 'Continuing with this application will exceed their limit.', 6],
            ['Open Apps Seven', 'Exceeded', 7, 'They are currently over the limit of open applications.', 7],
            ['Closed Apps One', 'Ok', 0, 'It is ok to proceed.', 1],
            ['Closed Apps Three', 'Ok', 0, 'It is ok to proceed.', 3],
        ].forEach(([name, title, open, message, total]) => {
            pick('licensee', name);
            cy.get(widget('licensee')).invoke('text').should('match', new RegExp(`${title}\\s*:\\s*${name}\\s*This person has ${open} open applications\\.\\s*${message.replace('.', '\\.')}`))
                .and('match', new RegExp(`This licensee has had a total of ${total} licences\\.`));
            selected('licensee').contains(name).closest('.rr-table-row').find('button[data-bind*="deleteRelationship"]').first().click({ force: true });
            selected('licensee').should('not.exist');
        });
        // No director yet: Location Details is the only required step on the way.
        forward();
        step('Location Details');
        fillLocation();
        forward();
        ['Geospatial Details', 'Additional Files', 'Communications', 'Record Decision', 'Letter'].forEach((title) => {
            step(title);
            forward();
        });
        step('Amendments');

        // A rejected save drops the unsaved row, so each attempt fills the transfer in again.
        const attemptTransfer = (fields) => {
            cy.get(widget('date_requested_value'), { timeout: 60000 }).should('exist');
            cy.replaceDate('date_requested_value', firstOfMonth());
            Object.entries(fields).forEach(([alias, name]) => pick(alias, name));
            cy.wait(2000);
            cy.get(`.workflow-component:has(${widget('former_licensee')}) ${MANY_BUTTONS}`).contains('Add').click();
            cy.contains(`${FOOTER} button:not([disabled])`, 'Save and Continue').click();
        };
        const banner = (message) => {
            cy.contains('.ep-form-alert:visible', message, { timeout: 60000 });
            cy.get('.ep-form-alert:visible .ep-form-alert-default-dismiss i').click();
            // A failed save leaves Save usable for the retry.
            cy.get(`${FOOTER} .btn-success, ${FOOTER} .btn-primary`, { timeout: 10000 }).should('not.be.disabled');
        };

        attemptTransfer({});
        banner('No Nominated Excavation Directors found on the Application Details page.');

        cy.get('.workflow-nav-tab').contains('Application Details').click();
        pick('licensee', DIRECTOR);
        // Saving the step also needs its required dropdowns.
        ['application_stage_type', 'excavation_reason_type', 'excavation_type'].forEach((alias) => cy.pickCardOption(alias));
        cy.contains(`${FOOTER} button:not([disabled])`, 'Save and Continue').click();
        step('Location Details');
        cy.get('.workflow-nav-tab').contains('Amendments').click();
        step('Amendments');

        attemptTransfer({ applicant_n1: NEW_DIRECTOR });
        banner('You must provide a Former Licensee to transfer a licence.');

        attemptTransfer({ applicant_n1: NEW_DIRECTOR, former_licensee: NEW_DIRECTOR });
        banner('You provided a Former Licensee who is not part of the Nominated Excavation Directors found on the Application Details page.');

        attemptTransfer({ applicant_n1: NEW_DIRECTOR, former_licensee: DIRECTOR });
        banner('You must provide a new Nominated Excavation Director to transfer a licence.');

        attemptTransfer({ applicant_n1: NEW_DIRECTOR, former_licensee: DIRECTOR, new_licensee: NEW_DIRECTOR });
        step('Excavation Report');

        // Open Workflow lists both the licence granted above and this application, not yet granted.
        cy.visit('/plugins/init-workflow');
        openLauncher();
        cy.then(() => [licence.number, licence.pendingId].forEach((name) => {
            cy.get('.select2-selection[aria-label^="Select Licence"]').first().click();
            cy.select2Search(name);
            cy.get(REAL_OPTIONS, { timeout: 30000 }).should('contain.text', name);
            closeLauncherDropdown();
        }));
    });
});
