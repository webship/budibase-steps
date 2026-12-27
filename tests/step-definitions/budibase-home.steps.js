'use strict';

// Workspace step definitions: the home of the workspace of the test app and the apps it lists, creating an app, the
// search, opening an app in the editor, and the people of the organisation with their access, their search and an
// invitation's refusal.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./budibase-helpers');
const { openSettings } = require('./budibase-session.steps');

/**
 * Open the home of the workspace of the test app (worldParameters.workspace, "Webship Orders") in the builder.
 *
 * Example #1: When I go to the workspace home
 * Example #2: Given I go to the workspace home
 * Example #3: And we go to the workspace home
 * Example #4: When I go to the workspace home
 * Example #5: Then go to the workspace home
 *
 * Fails with: The site asks to sign in instead of showing the workspace home
 * Hint: Log in first ("Given I am a logged in user with the "creator" user").
 */
When(/^(I |we )*go to the workspace home$/, async function (pronounCase) {
  await h.goHome(this.page, this);
});

/** The rows of the workspace home, opened first when the page is not it. */
async function rows(world) {
  if (!/\/builder\/workspace\/[^/]+\/home/.test(world.page.url())) await h.goHome(world.page, world);
  return h.homeRows(world.page);
}

/**
 * The workspace home lists an app (or does not), by its name.
 *
 * Example #1: Then the workspace home should list the app "Orders"
 * Example #2: Then the workspace home should list the app "Webship test app"
 * Example #3: And the workspace home should list the app "Orders"
 * Example #4: Then the workspace home should not list the app "Webship test app"
 * Example #5: And the workspace home should not list the app "Invoices"
 *
 * Fails with: The workspace home does not list the app "Invoices"
 * Hint: The home lists the apps, tables and automations of the workspace; the build makes the app "Orders".
 */
Then(/^the workspace home should( not)? list the app "([^"]*)"$/, async function (not, name) {
  const listed = async () => (await rows(this)).some((r) => h.same(r.name, name) && h.same(r.type, 'App'));
  const ok = await h.until(async () => (await listed()) === !not, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) {
    const apps = (await rows(this)).filter((r) => h.same(r.type, 'App')).map((r) => `"${r.name}"`).join(', ') || 'none';
    throw h.failure(this.page, `The workspace home ${not ? 'lists' : 'does not list'} the app "${name}"; it lists the apps ${apps}.`, { hint: 'The home lists the apps, tables and automations of the workspace; the build makes the app "Orders".' });
  }
});

/**
 * The status the workspace home shows for an app: "Live" (published and set live) or "Not Deployed".
 *
 * Example #1: Then the app "Orders" should be "Live"
 * Example #2: Then the app "Webship test app" should be "Not Deployed"
 * Example #3: And the app "Webship test app" should be "Live"
 * Example #4: Then the app "Orders" should be "Live"
 * Example #5: And the app "Webship test app" should be "Not Deployed"
 *
 * Fails with: The app "Orders" is "Live", not "Not Deployed"
 * Hint: An app is live once it is set live and its workspace is published.
 */
Then(/^the app "([^"]*)" should be "([^"]*)"$/, async function (name, status) {
  let row = null;
  const ok = await h.until(async () => {
    row = (await rows(this)).find((r) => h.same(r.name, name) && h.same(r.type, 'App'));
    return row && h.same(row.status, status);
  }, h.WAIT.element);
  if (!ok) {
    throw h.failure(this.page, row ? `The app "${name}" is "${row.status}", not "${status}".` : `The workspace home does not list the app "${name}".`, { hint: 'An app is live once it is set live and its workspace is published.' });
  }
});

/**
 * Create an app in the workspace of the test app with "Create", "App", its name and "Confirm"; the editor opens on its
 * first screen. The app is removed at the end of the scenario: name it "Webship test ...".
 *
 * Example #1: When I create the app "Webship test app"
 * Example #2: When I create the app "Webship test orders"
 * Example #3: And we create the app "Webship test app"
 * Example #4: Given I create the app "Webship test builder"
 * Example #5: When create the app "Webship test app"
 *
 * Fails with: The app "Webship test app" was not created
 * Hint: The name must not be the name of another app of the workspace.
 */
When(/^(I |we )*create the app "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  await h.goHome(page, this);
  this.bbApps.add(name);
  await page.getByRole('button', { name: /^(plus )?Create$/ }).last().click();
  const item = page.locator('li.spectrum-Menu-item').filter({ has: page.getByText('App', { exact: true }) }).first();
  if (!(await h.until(() => item.isVisible(), h.WAIT.element))) throw h.failure(page, 'The "Create" menu offers no "App".', { hint: 'Only a Creator or an Admin may create an app.' });
  await item.click();
  const dialog = page.locator('[role="dialog"]').filter({ hasText: 'Create new app' }).first();
  if (!(await h.until(() => dialog.isVisible(), h.WAIT.element))) throw h.failure(page, 'The "Create new app" dialog did not open.', { hint: 'Click "Create" and then "App" on the workspace home in a browser.' });
  await dialog.locator('input').first().fill(name);
  const confirm = dialog.getByRole('button', { name: 'Confirm' });
  await h.until(() => confirm.isEnabled(), h.WAIT.element);
  const response = await h.clickAndAwait(page, confirm, (m, u) => m === 'POST' && /\/api\/workspaceApp$/.test(u));
  if (!response || response.status() >= 300) {
    const said = (await h.toasts(page)).map((t) => t.text).join(' ') || h.fold(await h.textOf(dialog));
    throw h.failure(page, `The app "${name}" was not created${said ? `: ${said}` : '.'}`, { hint: 'The name must not be the name of another app of the workspace.' });
  }
  await h.editorReady(page);
});

/**
 * Search the workspace home: its list keeps the resources whose name holds the text.
 *
 * Example #1: When I search the workspace for "Ord"
 * Example #2: When I search the workspace for "Orders"
 * Example #3: And we search the workspace for "nothing like it"
 * Example #4: When I search the workspace for "Webship test"
 * Example #5: When search the workspace for "Ord"
 *
 */
When(/^(I |we )*search the workspace for "([^"]*)"$/, async function (pronounCase, text) {
  if (!/\/home/.test(this.page.url())) await h.goHome(this.page, this);
  await this.page.getByRole('textbox', { name: 'Search' }).first().fill(text);
  await h.settle(this.page);
});

/**
 * The workspace home lists exactly these resources by name (after a search), whatever their kind.
 *
 * Example #1: Then the workspace home should list "Orders"
 * Example #2: Then the workspace home should list "Orders, Orders"
 * Example #3: And the workspace home should list "Orders"
 * Example #4: Then the workspace home should list nothing
 * Example #5: And the workspace home should list nothing
 *
 * Fails with: The workspace home lists "Orders, Orders", not "Invoices"
 * Hint: A search keeps the resources whose name holds the text.
 */
Then(/^the workspace home should list (?:"([^"]*)"|nothing)$/, async function (expected) {
  const want = (expected || '').split(',').map(h.fold).filter(Boolean).sort();
  let got = [];
  const ok = await h.until(async () => {
    got = (await h.homeRows(this.page)).map((r) => r.name).sort();
    return got.length === want.length && got.every((g, i) => h.same(g, want[i]));
  }, h.WAIT.element);
  if (!ok) {
    throw h.failure(this.page, `The workspace home lists ${got.length ? `"${got.join(', ')}"` : 'nothing'}, not ${want.length ? `"${want.join(', ')}"` : 'nothing'}.`, { hint: 'A search keeps the resources whose name holds the text.' });
  }
});

/**
 * Open an app of the workspace home in the editor (a click on its name).
 *
 * Example #1: When I edit the app "Orders"
 * Example #2: When I edit the app "Webship test app"
 * Example #3: And we edit the app "Orders"
 * Example #4: Given I edit the app "Orders"
 * Example #5: When edit the app "Webship test app"
 *
 * Fails with: The workspace home does not list the app "Invoices"
 * Hint: The build makes the app "Orders"; a scenario that builds creates an app of its own first.
 */
When(/^(I |we )*edit the app "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  await h.goHome(page, this);
  const link = page.getByText(name, { exact: true }).first();
  if (!(await h.until(() => link.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The workspace home does not list the app "${name}".`, { hint: 'The build makes the app "Orders"; a scenario that builds creates an app of its own first.' });
  }
  await link.click();
  await h.editorReady(page);
});

/** The People section of the settings, on one of its tabs ("Workspace" or "Organisation"). */
async function openPeople(world, tab) {
  const page = world.page;
  const dialog = await openSettings(world);
  const entry = dialog.getByText('People', { exact: true }).first();
  if (!(await entry.isVisible().catch(() => false))) {
    throw h.failure(page, 'The settings offer no "People".', { hint: 'Only an Admin of the organisation sees its people; log in as the "administrator" user.' });
  }
  await entry.click();
  const tabEl = dialog.getByText(tab, { exact: true }).last();
  await h.until(() => tabEl.isVisible(), h.WAIT.element);
  await tabEl.click();
  await h.until(() => dialog.locator('.spectrum-Table-row').first().isVisible(), h.WAIT.element);
  await h.settle(page);
  return dialog;
}

/** The people the People table shows: [{ email, access }]. */
async function people(dialog) {
  return dialog.locator('.spectrum-Table-row').evaluateAll((rows) => rows.map((r) => {
    const cells = [...r.querySelectorAll('.spectrum-Table-cell')].map((c) => (c.innerText || '').replace(/\s+/g, ' ').trim());
    const email = cells.find((c) => /@/.test(c)) || '';
    return { email, access: cells[cells.indexOf(email) + 1] || '' };
  })).catch(() => []);
}

/**
 * Open the people of the workspace (its Workspace tab: each person's access to it) or of the organisation (all the
 * accounts), in the settings. Only an Admin of the organisation may.
 *
 * Example #1: When I open the people of the workspace
 * Example #2: When I open the people of the organisation
 * Example #3: And we open the people of the workspace
 * Example #4: Given I open the people of the organisation
 * Example #5: When open the people of the workspace
 *
 * Fails with: The settings offer no "People"
 * Hint: Only an Admin of the organisation sees its people; log in as the "administrator" user.
 */
When(/^(I |we )*open the people of the (workspace|organisation)$/, async function (pronounCase, which) {
  this.bbPeople = await openPeople(this, which === 'workspace' ? 'Workspace' : 'Organisation');
});

/** The People table that is open, or a failure. */
function peopleTable(world) {
  if (!world.bbPeople) throw h.friendly({ message: 'No people are open.', hint: 'Open them first ("When I open the people of the workspace").' });
  return world.bbPeople;
}

/**
 * A person of the open People table has this access: "Organisation admin", "Creator", "End user: Basic" (the
 * workspace's tab) or "End user" (the organisation's). The person is a handle of the users registry or an address.
 *
 * Example #1: Then the person "creator" should have the access "Creator"
 * Example #2: Then the person "appuser" should have the access "End user: Basic"
 * Example #3: And the person "administrator" should have the access "Organisation admin"
 * Example #4: Then the person "appuser@example.com" should have the access "End user"
 * Example #5: And the person "creator" should have the access "Creator"
 *
 * Fails with: The person "appuser@example.com" has the access "End user: Basic", not "Creator"
 * Hint: The build gives creator the Creator access and appuser the Basic role of the app.
 */
Then(/^the person "([^"]*)" should have the access "([^"]*)"$/, async function (who, access) {
  const users = (this.parameters && this.parameters.users) || {};
  const email = users[who] ? h.resolveUser(this, who).email : who;
  let row = null;
  const ok = await h.until(async () => {
    row = (await people(peopleTable(this))).find((p) => h.same(p.email, email));
    return row && h.same(row.access, access);
  }, h.WAIT.element);
  if (!ok) {
    throw h.failure(this.page, row ? `The person "${email}" has the access "${row.access}", not "${access}".` : `The people do not include "${email}".`, { hint: 'The build gives creator the Creator access and appuser the Basic role of the app.' });
  }
});

/**
 * Search the people of the organisation by their address.
 *
 * Example #1: When I search the people for "creator"
 * Example #2: When I search the people for "example.com"
 * Example #3: And we search the people for "appuser"
 * Example #4: When I search the people for "nobody"
 * Example #5: When search the people for "admin"
 *
 */
When(/^(I |we )*search the people for "([^"]*)"$/, async function (pronounCase, text) {
  const dialog = peopleTable(this);
  const box = dialog.locator('input[type="search"]').first();
  if (!(await box.isVisible().catch(() => false))) throw h.failure(this.page, 'The people have no search box.', { hint: 'The search is on the Organisation tab ("When I open the people of the organisation").' });
  await box.fill(text);
  await h.settle(this.page);
});

/**
 * The open People table includes a person (or does not), by address.
 *
 * Example #1: Then the people should include "creator@example.com"
 * Example #2: Then the people should include "appuser@example.com"
 * Example #3: And the people should include "administrator@example.com"
 * Example #4: Then the people should not include "appuser@example.com"
 * Example #5: And the people should not include "nobody@example.com"
 *
 * Fails with: The people do not include "nobody@example.com"
 * Hint: The build makes administrator, creator and appuser, each @example.com.
 */
Then(/^the people should( not)? include "([^"]*)"$/, async function (not, email) {
  let list = [];
  const ok = await h.until(async () => {
    list = (await people(peopleTable(this))).map((p) => p.email);
    return list.some((e) => h.same(e, email)) === !not;
  }, not ? h.WAIT.element : h.WAIT.element);
  if (!ok) {
    throw h.failure(this.page, `The people ${not ? 'include' : 'do not include'} "${email}"; they are ${list.map((e) => `"${e}"`).join(', ') || 'none'}.`, { hint: 'The build makes administrator, creator and appuser, each @example.com.' });
  }
});

/**
 * Type an address into "Invite users" of the organisation's people, without sending anything: the dialog either takes
 * it as a person to invite or refuses it.
 *
 * Example #1: When I try to invite "not-an-email"
 * Example #2: When I try to invite "someone@"
 * Example #3: And we try to invite "not-an-email"
 * Example #4: When I try to invite "creator@example.com"
 * Example #5: When try to invite "plainly wrong"
 *
 * Fails with: The settings offer no "People"
 * Hint: Only an Admin of the organisation may invite people.
 */
When(/^(I |we )*try to invite "([^"]*)"$/, async function (pronounCase, address) {
  const page = this.page;
  const dialog = this.bbPeople || await openPeople(this, 'Organisation');
  this.bbPeople = dialog;
  await dialog.getByRole('button', { name: 'Invite users' }).first().click();
  const invite = page.locator('[role="dialog"]').filter({ hasText: 'Invite user to organisation' }).first();
  if (!(await h.until(() => invite.isVisible(), h.WAIT.element))) throw h.failure(page, 'The "Invite users" dialog did not open.', { hint: 'Only an Admin of the organisation may invite people.' });
  const box = invite.locator('input.pill-input-field, input').first();
  await box.fill(address);
  await box.press('Enter');
  await h.settle(page);
  this.bbInvite = invite;
});

/**
 * The "Invite users" dialog refuses the address typed (it takes no person and keeps "Invite users" disabled), or takes
 * it; the dialog is closed after, and nothing is sent.
 *
 * Example #1: Then the invitation should be refused
 * Example #2: Then the invitation should be refused
 * Example #3: And the invitation should be refused
 * Example #4: Then the invitation should not be refused
 * Example #5: And the invitation should not be refused
 *
 * Fails with: The invitation was not refused
 * Hint: An address that is not one is never taken; a taken address is shown as its person.
 */
Then(/^the invitation should( not)? be refused$/, async function (not) {
  const invite = this.bbInvite;
  if (!invite) throw h.friendly({ message: 'No invitation was tried.', hint: 'Try one first ("When I try to invite "not-an-email"").' });
  const button = invite.getByRole('button', { name: 'Invite users' });
  const refused = async () => button.isDisabled().catch(() => true);
  const ok = await h.until(async () => (await refused()) === !not, h.WAIT.element);
  await invite.getByRole('button', { name: 'Cancel' }).click().catch(() => {});
  if (!ok) {
    throw h.failure(this.page, not ? 'The invitation was refused: "Invite users" stays disabled.' : 'The invitation was not refused: "Invite users" can be pressed.', { hint: 'An address that is not one is never taken; a taken address is shown as its person.' });
  }
});
