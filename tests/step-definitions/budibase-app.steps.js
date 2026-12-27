'use strict';

// Published app step definitions: an app of the workspace at its own address, its fields, pickers and buttons by what
// a person sees, the notifications it shows, its texts with their bindings evaluated, its table, its dialogs, its
// pages and its navigation (a page of a role the account has not is not offered, and its address sends the account
// home), a visitor sent to sign in, and the apps portal of an App user.

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./budibase-helpers');

/** The page must be a published app. */
async function inApp(world) {
  // After a sign-in the site sends the browser back to the app it came from: wait for it.
  if (!(await h.until(() => /\/app\//.test(world.page.url()), /\/(auth|builder)\//.test(world.page.url()) ? h.WAIT.page : h.WAIT.lookup))) {
    throw h.failure(world.page, 'The page is not a published app.', { hint: 'Open it first ("Given I am using the app "Orders"").' });
  }
}

/**
 * Open a published app of the workspace of the test app at its own address (/app/<workspace>/<app>), by the app's
 * name, and wait until it has drawn its page. A visitor is sent to sign in.
 *
 * Example #1: Given I am using the app "Orders"
 * Example #2: Given we are using the app "Orders"
 * Example #3: And I am using the app "Webship test app"
 * Example #4: When I am using the app "Orders"
 * Example #5: Given I am using the app "Orders"
 *
 * Fails with: The workspace "Webship Orders" has no app "Invoices"
 * Hint: The build makes the app "Orders"; a scenario that builds creates an app of its own first.
 */
Given(/^(I am|we are) using the app "([^"]*)"$/, async function (pronounCase, name) {
  await h.go(this.page, h.url(this, await h.appAddress(this, name)));
  const state = await h.appReady(this.page);
  this.bbAppState = state;
});

/**
 * A visitor who opens a published app is sent to the sign-in form, and back to the app after signing in.
 *
 * Example #1: Then the app should ask to sign in
 * Example #2: Then the app should ask to sign in
 * Example #3: And the app should ask to sign in
 * Example #4: Then the app should ask to sign in
 * Example #5: And the app should ask to sign in
 *
 * Fails with: The app did not ask to sign in
 * Hint: Only a visitor is asked; forget the session first ("Given I am not logged in").
 */
Then(/^the app should ask to sign in$/, async function () {
  const page = this.page;
  const ok = await h.until(async () => /\/auth\/login/.test(page.url()) && await h.loginForm(page).password.isVisible().catch(() => false), h.WAIT.page);
  if (!ok) throw h.failure(page, `The app did not ask to sign in (the page is ${page.url()}).`, { hint: 'Only a visitor is asked; forget the session first ("Given I am not logged in").' });
});

/** A field of the app by its label: a text field, or a picker (a button named by the label). */
function field(page, label) {
  return page.getByRole('textbox', { name: label, exact: true }).first();
}

/**
 * Fill in a text field of the app, by its label.
 *
 * Example #1: When I fill in the app field "Customer name" with "Webship"
 * Example #2: When I fill in the app field "Customer name" with "Alpha Books"
 * Example #3: And we fill in the app field "Customer name" with "Webship"
 * Example #4: When I fill in the app field "Customer name" with ""
 * Example #5: When fill in the app field "Customer name" with "Gamma Tools"
 *
 * Fails with: The app has no field "Customer"
 * Hint: A field is found by its label, as the page shows it.
 */
When(/^(I |we )*fill in the app field "([^"]*)" with "([^"]*)"$/, async function (pronounCase, label, value) {
  await inApp(this);
  const input = field(this.page, label);
  if (!(await h.until(() => input.isVisible(), h.WAIT.element))) throw h.failure(this.page, `The app has no field "${label}".`, { hint: 'A field is found by its label, as the page shows it.' });
  await input.fill(value);
  await input.blur();
  await h.settle(this.page);
});

/**
 * A text field of the app holds this value.
 *
 * Example #1: Then the app field "Customer name" should contain "Webship"
 * Example #2: Then the app field "Customer name" should contain ""
 * Example #3: And the app field "Customer name" should contain "Alpha Books"
 * Example #4: Then the app field "Customer name" should contain "Webship"
 * Example #5: And the app field "Customer name" should contain "Gamma Tools"
 *
 * Fails with: The app field "Customer name" holds "Webship", not "Alpha Books"
 * Hint: A field is found by its label, as the page shows it.
 */
Then(/^the app field "([^"]*)" should contain "([^"]*)"$/, async function (label, value) {
  await inApp(this);
  const input = field(this.page, label);
  let got = '';
  const ok = await h.until(async () => {
    got = await input.inputValue().catch(() => '');
    return h.same(got, value);
  }, h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app field "${label}" holds "${got}", not "${value}".`, { hint: 'A field is found by its label, as the page shows it.' });
});

/** A button of the app by its text, an open dialog's first. */
function appButton(page, text) {
  const dialog = page.locator('.spectrum-Modal.is-open');
  return dialog.getByRole('button', { name: text, exact: true }).or(page.getByRole('button', { name: text, exact: true })).first();
}

/**
 * Press a button of the app, by its text (an open dialog's buttons first).
 *
 * Example #1: When I press the app button "Say hello"
 * Example #2: When I press the app button "Open details"
 * Example #3: And we press the app button "Say hello"
 * Example #4: When I press the app button "Open details"
 * Example #5: When press the app button "Say hello"
 *
 * Fails with: The app has no button "Send"
 * Hint: A button is found by the text it shows.
 */
When(/^(I |we )*press the app button "([^"]*)"$/, async function (pronounCase, text) {
  await inApp(this);
  const button = appButton(this.page, text);
  if (!(await h.until(() => button.isVisible(), h.WAIT.element))) throw h.failure(this.page, `The app has no button "${text}".`, { hint: 'A button is found by the text it shows.' });
  await button.click();
  await h.settle(this.page);
});

/**
 * The app showed a notification with this text since the page loaded (or did not). A notification shows for a few
 * seconds: the pack notes each one as it shows.
 *
 * Example #1: Then the app should show the notification "Hello Webship"
 * Example #2: Then the app should show the notification "Hello Alpha Books"
 * Example #3: And the app should show the notification "Hello Webship"
 * Example #4: Then the app should not show the notification "Hello Nobody"
 * Example #5: And the app should not show the notification "Error"
 *
 * Fails with: The app did not show the notification "Goodbye"
 * Hint: A notification is an action of a button ("Show Notification"); its text may hold a binding.
 */
Then(/^the app should( not)? show the notification "([^"]*)"$/, async function (not, text) {
  const page = this.page;
  const seen = async () => (await h.notes(page)).some((n) => h.same(n, text));
  const ok = await h.until(async () => (await seen()) === !not, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) {
    const said = (await h.notes(page)).map((n) => `"${n}"`).join(', ') || 'none';
    throw h.failure(page, `The app ${not ? 'showed' : 'did not show'} the notification "${text}"; it showed ${said}.`, { hint: 'A notification is an action of a button ("Show Notification"); its text may hold a binding.' });
  }
});

/**
 * The page of the app shows a text (or does not), its bindings evaluated.
 *
 * Example #1: Then the app should show the text "Status chosen: Shipped"
 * Example #2: Then the app should show the text "Webship Orders"
 * Example #3: And the app should show the text "A test app of the step pack."
 * Example #4: Then the app should not show the text "Manage orders"
 * Example #5: And the app should not show the text "{{"
 *
 * Fails with: The app does not show the text "Status chosen: New"
 * Hint: A text with a binding shows its value a moment after the page has drawn.
 */
Then(/^the app should( not)? show the text "([^"]*)"$/, async function (not, text) {
  await inApp(this);
  let got = '';
  const ok = await h.until(async () => {
    got = await h.pageText(this.page);
    return h.holds(got, text) === !not;
  }, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app ${not ? 'shows' : 'does not show'} the text "${text}".`, { hint: 'A text with a binding shows its value a moment after the page has drawn.' });
});

/** A picker of the app (a select) by its label: the button that opens its options. */
function picker(page, label) {
  return page.getByRole('button', { name: label, exact: true }).first();
}

/**
 * Choose an option of a picker of the app (a select), by the picker's label and the option's text.
 *
 * Example #1: When I choose "Shipped" in the app picker "Status"
 * Example #2: When I choose "New" in the app picker "Status"
 * Example #3: And we choose "Shipped" in the app picker "Status"
 * Example #4: When I choose "New" in the app picker "Status"
 * Example #5: When choose "Shipped" in the app picker "Status"
 *
 * Fails with: The app picker "Status" offers no "Lost"
 * Hint: The options are the picker's own; open it in a browser to read them.
 */
When(/^(I |we )*choose "([^"]*)" in the app picker "([^"]*)"$/, async function (pronounCase, option, label) {
  await inApp(this);
  const page = this.page;
  const button = picker(page, label);
  if (!(await h.until(() => button.isVisible(), h.WAIT.element))) throw h.failure(page, `The app has no picker "${label}".`, { hint: 'A picker is found by its label, as the page shows it.' });
  await button.click();
  const item = page.getByRole('option', { name: option, exact: true }).first();
  if (!(await h.until(() => item.isVisible(), h.WAIT.element))) {
    const offered = (await page.getByRole('option').allInnerTexts().catch(() => [])).map(h.fold);
    await page.keyboard.press('Escape').catch(() => {});
    throw h.failure(page, `The app picker "${label}" offers no "${option}"; it offers ${offered.map((o) => `"${o}"`).join(', ') || 'nothing'}.`, { hint: 'The options are the picker\'s own; open it in a browser to read them.' });
  }
  await item.click();
  await h.settle(page);
});

/**
 * A picker of the app shows this choice.
 *
 * Example #1: Then the app picker "Status" should show "Shipped"
 * Example #2: Then the app picker "Status" should show "Choose a status"
 * Example #3: And the app picker "Status" should show "New"
 * Example #4: Then the app picker "Status" should show "Shipped"
 * Example #5: And the app picker "Status" should show "New"
 *
 * Fails with: The app picker "Status" shows "Shipped", not "New"
 * Hint: A picker with no choice shows its placeholder.
 */
Then(/^the app picker "([^"]*)" should show "([^"]*)"$/, async function (label, value) {
  await inApp(this);
  let got = '';
  const ok = await h.until(async () => {
    got = h.fold(await h.textOf(picker(this.page, label)));
    return h.same(got, value);
  }, h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app picker "${label}" shows "${got}", not "${value}".`, { hint: 'A picker with no choice shows its placeholder.' });
});

/**
 * The rows of the table of the app: [[cell, ...], ...], in the order it shows them, the columns in the order of its
 * headers. The table draws its first column apart from the others, in rows of the same count.
 */
async function tableRows(page) {
  return page.evaluate(() => {
    const grid = document.querySelector('.grid');
    if (!grid) return null;
    const body = (r) => !r.classList.contains('header') && !r.querySelector('.header-cell');
    const bodies = [...grid.querySelectorAll('.row')].filter(body).map((r) => r.parentElement).filter((p, i, a) => a.indexOf(p) === i);
    const parts = bodies.map((b) => [...b.querySelectorAll(':scope > .row')].filter(body).map((r) => [...r.querySelectorAll('.cell')].map((c) => (c.innerText || '').replace(/\s+/g, ' ').trim()).filter((t, j) => !(j === 0 && /^\d+$/.test(t)))));
    const n = parts.length ? parts[0].length : 0;
    const rows = [];
    for (let i = 0; i < n; i += 1) rows.push(parts.flatMap((p) => p[i] || []));
    return rows;
  }).catch(() => null);
}

/** The headers of the table of the app, in order. */
async function tableHeaders(page) {
  return page.locator('.grid .header-cell .name').allInnerTexts().then((t) => t.map(h.fold)).catch(() => []);
}

/** Wait until the table of the app shows rows (or the page has none); a failure when the page has no table. */
async function table(page) {
  const rows = await h.until(async () => {
    const r = await tableRows(page);
    return r && r.length ? r : null;
  }, h.WAIT.element);
  if (!rows && (await tableRows(page)) === null) throw h.failure(page, 'The app shows no table.', { hint: 'Open the page of the app that has the table.' });
  return rows || [];
}

/**
 * The table of the app shows this many rows.
 *
 * Example #1: Then the app table should show 3 rows
 * Example #2: Then the app table should show 1 row
 * Example #3: And the app table should show 3 rows
 * Example #4: Then the app table should show 0 rows
 * Example #5: And the app table should show 3 rows
 *
 * Fails with: The app table shows 3 rows, not 4
 * Hint: The build gives the table "Orders" three rows; a search or filter of the app may keep fewer.
 */
Then(/^the app table should show (\d+) rows?$/, async function (count) {
  await inApp(this);
  let rows = [];
  const ok = await h.until(async () => {
    rows = (await tableRows(this.page)) || [];
    return rows.length === Number(count);
  }, h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app table shows ${rows.length} rows, not ${count}.`, { hint: 'The build gives the table "Orders" three rows; a search or filter of the app may keep fewer.' });
});

/**
 * The table of the app shows a row with a cell of this text (or does not).
 *
 * Example #1: Then the app table should show a row with "Beta Foods"
 * Example #2: Then the app table should show a row with "Shipped"
 * Example #3: And the app table should show a row with "Alpha Books"
 * Example #4: Then the app table should not show a row with "Delta Parts"
 * Example #5: And the app table should not show a row with "Nobody"
 *
 * Fails with: The app table shows no row with "Delta Parts"
 * Hint: A cell is matched as a whole, letter case ignored.
 */
Then(/^the app table should( not)? show a row with "([^"]*)"$/, async function (not, text) {
  await inApp(this);
  await table(this.page);
  let rows = [];
  const ok = await h.until(async () => {
    rows = (await tableRows(this.page)) || [];
    return rows.some((r) => r.some((c) => h.same(c, text))) === !not;
  }, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app table ${not ? 'shows a' : 'shows no'} row with "${text}"; its rows are ${rows.map((r) => `[${r.join(' | ')}]`).join(', ') || 'none'}.`, { hint: 'A cell is matched as a whole, letter case ignored.' });
});

/**
 * A column of the table of the app reads these values, top to bottom.
 *
 * Example #1: Then the app table column "Customer" should read "Alpha Books, Beta Foods, Gamma Tools"
 * Example #2: Then the app table column "Status" should read "New, Shipped, New"
 * Example #3: And the app table column "Total" should read "45, 120, 80"
 * Example #4: Then the app table column "Customer" should read "Alpha Books, Beta Foods, Gamma Tools"
 * Example #5: And the app table column "Status" should read "New, Shipped, New"
 *
 * Fails with: The app table column "Customer" reads "Alpha Books, Beta Foods, Gamma Tools", not "Gamma Tools, Beta Foods, Alpha Books"
 * Hint: The column is found by its header; the table of the test app is sorted by customer.
 */
Then(/^the app table column "([^"]*)" should read "([^"]*)"$/, async function (column, values) {
  await inApp(this);
  await table(this.page);
  const want = values.split(',').map(h.fold);
  let got = [];
  const ok = await h.until(async () => {
    const headers = await tableHeaders(this.page);
    const at = headers.findIndex((x) => h.same(x, column));
    if (at < 0) return false;
    got = ((await tableRows(this.page)) || []).map((r) => r[at] || '');
    return got.length === want.length && got.every((g, i) => h.same(g, want[i]));
  }, h.WAIT.element);
  if (!ok) {
    const headers = await tableHeaders(this.page);
    if (!headers.some((x) => h.same(x, column))) throw h.failure(this.page, `The app table has no column "${column}"; its columns are ${headers.map((x) => `"${x}"`).join(', ') || 'none'}.`, { hint: 'The column is found by its header.' });
    throw h.failure(this.page, `The app table column "${column}" reads "${got.join(', ')}", not "${want.join(', ')}".`, { hint: 'The column is found by its header; the table of the test app is sorted by customer.' });
  }
});

/**
 * The app shows a dialog (a modal) with this title or text (or does not).
 *
 * Example #1: Then the app should show the dialog "Order details"
 * Example #2: Then the app should show the dialog "Orders ship within two days."
 * Example #3: And the app should show the dialog "Order details"
 * Example #4: Then the app should not show the dialog "Order details"
 * Example #5: And the app should not show the dialog "Delete order"
 *
 * Fails with: The app shows no dialog "Order details"
 * Hint: A dialog opens with a button's "Open Modal" action.
 */
Then(/^the app should( not)? show the dialog "([^"]*)"$/, async function (not, text) {
  await inApp(this);
  const dialog = this.page.locator('.spectrum-Modal.is-open').filter({ hasText: text }).first();
  const ok = await h.until(async () => (await dialog.isVisible().catch(() => false)) === !not, h.WAIT.element);
  if (!ok) throw h.failure(this.page, not ? `The app shows the dialog "${text}".` : `The app shows no dialog "${text}".`, { hint: 'A dialog opens with a button\'s "Open Modal" action.' });
});

/**
 * Close the open dialog of the app (the Escape key, as a person does).
 *
 * Example #1: When I close the app dialog
 * Example #2: When we close the app dialog
 * Example #3: And I close the app dialog
 * Example #4: Then I close the app dialog
 * Example #5: When close the app dialog
 *
 * Fails with: The app shows no dialog to close
 * Hint: Open one first ("When I press the app button "Open details"").
 */
When(/^(I |we )*close the app dialog$/, async function (pronounCase) {
  await inApp(this);
  const open = this.page.locator('.spectrum-Modal.is-open');
  if (!(await open.isVisible().catch(() => false))) throw h.failure(this.page, 'The app shows no dialog to close.', { hint: 'Open one first ("When I press the app button "Open details"").' });
  await this.page.keyboard.press('Escape');
  await h.until(async () => !(await open.isVisible().catch(() => false)), h.WAIT.element);
});

/** The links of the app's navigation, by their text. */
async function navLinks(page) {
  return page.getByRole('link').evaluateAll((els) => els.filter((e) => (e.getAttribute('href') || '').startsWith('#/')).map((e) => (e.innerText || '').trim()).filter(Boolean)).catch(() => []);
}

/**
 * Go to a page of the app through its navigation, by the link's text.
 *
 * Example #1: When I go to the app page "About"
 * Example #2: When I go to the app page "Home"
 * Example #3: And we go to the app page "About"
 * Example #4: When I go to the app page "Manage"
 * Example #5: When go to the app page "Home"
 *
 * Fails with: The app's navigation offers no "Help"
 * Hint: The navigation offers the pages of the roles the account has.
 */
When(/^(I |we )*go to the app page "([^"]*)"$/, async function (pronounCase, name) {
  await inApp(this);
  const link = this.page.getByRole('link', { name, exact: true }).first();
  if (!(await h.until(() => link.isVisible(), h.WAIT.element))) {
    throw h.failure(this.page, `The app's navigation offers no "${name}"; it offers ${(await navLinks(this.page)).map((l) => `"${l}"`).join(', ') || 'nothing'}.`, { hint: 'The navigation offers the pages of the roles the account has.' });
  }
  await link.click();
  await h.settle(this.page);
});

/**
 * The app's navigation offers a page (or does not): a page of a role the account has not is not offered.
 *
 * Example #1: Then the app navigation should offer "About"
 * Example #2: Then the app navigation should offer "Manage"
 * Example #3: And the app navigation should offer "Home"
 * Example #4: Then the app navigation should not offer "Manage"
 * Example #5: And the app navigation should not offer "Admin"
 *
 * Fails with: The app's navigation offers "Manage"
 * Hint: The test app's "Manage" is for its Admin role: a Creator and an Admin see it, an App user does not.
 */
Then(/^the app navigation should( not)? offer "([^"]*)"$/, async function (not, name) {
  await inApp(this);
  await h.appReady(this.page);
  let links = [];
  const ok = await h.until(async () => {
    links = await navLinks(this.page);
    return links.some((l) => h.same(l, name)) === !not;
  }, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app's navigation ${not ? 'offers' : 'does not offer'} "${name}"; it offers ${links.map((l) => `"${l}"`).join(', ') || 'nothing'}.`, { hint: 'The test app\'s "Manage" is for its Admin role: a Creator and an Admin see it, an App user does not.' });
});

/**
 * Open a page of the app by its address ("/manage"), as a person who types it does.
 *
 * Example #1: When I open the app page at "/manage"
 * Example #2: When I open the app page at "/about"
 * Example #3: And we open the app page at "/manage"
 * Example #4: When I open the app page at "/"
 * Example #5: When open the app page at "/about"
 *
 * Fails with: The page is not a published app
 * Hint: Open it first ("Given I am using the app "Orders"").
 */
When(/^(I |we )*open the app page at "([^"]*)"$/, async function (pronounCase, route) {
  await inApp(this);
  const at = new URL(this.page.url());
  await h.go(this.page, `${at.origin}${at.pathname}#${route.startsWith('/') ? route : `/${route}`}`);
  await h.appReady(this.page);
});

/**
 * The app shows the page at this address ("/about"); an address the account may not open sends it to the home page
 * ("/").
 *
 * Example #1: Then the app page "/about" should be open
 * Example #2: Then the app page "/" should be open
 * Example #3: And the app page "/manage" should be open
 * Example #4: Then the app page "/" should be open
 * Example #5: And the app page "/about" should be open
 *
 * Fails with: The app shows the page "/", not "/manage"
 * Hint: A page of a role the account has not sends it to the home page.
 */
Then(/^the app page "([^"]*)" should be open$/, async function (route) {
  await inApp(this);
  let got = '';
  const ok = await h.until(async () => {
    got = new URL(this.page.url()).hash.replace(/^#/, '') || '/';
    return got === route;
  }, h.WAIT.element);
  if (!ok) throw h.failure(this.page, `The app shows the page "${got}", not "${route}".`, { hint: 'A page of a role the account has not sends it to the home page.' });
});

/**
 * Open the apps portal of the site (/apps): the published apps the account may use.
 *
 * Example #1: When I open the apps portal
 * Example #2: When we open the apps portal
 * Example #3: And I open the apps portal
 * Example #4: Given I open the apps portal
 * Example #5: When open the apps portal
 *
 * Fails with: The apps portal did not show its apps
 * Hint: Log in first; the portal is the home of an App user.
 */
When(/^(I |we )*open the apps portal$/, async function (pronounCase) {
  const page = this.page;
  await h.go(page, h.url(this, '/apps'));
  const ok = await h.until(() => page.getByText(/list of apps that you have access to/i).first().isVisible(), h.WAIT.page);
  if (!ok) throw h.failure(page, `The apps portal did not show its apps (the page is ${page.url()}).`, { hint: 'Log in first; the portal is the home of an App user.' });
  await h.closeToasts(page);
});

/**
 * The apps portal lists an app (or does not), by its name.
 *
 * Example #1: Then the apps portal should list "Orders"
 * Example #2: Then the apps portal should list "Orders"
 * Example #3: And the apps portal should list "Orders"
 * Example #4: Then the apps portal should not list "Webship test app"
 * Example #5: And the apps portal should not list "Invoices"
 *
 * Fails with: The apps portal does not list "Invoices"
 * Hint: The portal lists the published, live apps of the workspaces the account has a role in.
 */
Then(/^the apps portal should( not)? list "([^"]*)"$/, async function (not, name) {
  const page = this.page;
  if (!/\/apps/.test(page.url())) throw h.failure(page, 'The apps portal is not open.', { hint: 'Open it first ("When I open the apps portal").' });
  const titles = async () => page.locator('.app-info h1, .app-info [data-testid="typography-heading"]').allInnerTexts().then((t) => t.map(h.fold)).catch(() => []);
  let got = [];
  const ok = await h.until(async () => {
    got = await titles();
    return got.some((t) => h.same(t, name)) === !not;
  }, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) throw h.failure(page, `The apps portal ${not ? 'lists' : 'does not list'} "${name}"; it lists ${got.map((t) => `"${t}"`).join(', ') || 'nothing'}.`, { hint: 'The portal lists the published, live apps of the workspaces the account has a role in.' });
});

/**
 * Open an app of the apps portal (a click on its card); the app opens in a new tab, which the step follows in this
 * tab.
 *
 * Example #1: When I open the app "Orders" from the portal
 * Example #2: When we open the app "Orders" from the portal
 * Example #3: And I open the app "Orders" from the portal
 * Example #4: Then I open the app "Orders" from the portal
 * Example #5: When open the app "Orders" from the portal
 *
 * Fails with: The apps portal does not list "Invoices"
 * Hint: The portal lists the published, live apps of the workspaces the account has a role in.
 */
When(/^(I |we )*open the app "([^"]*)" from the portal$/, async function (pronounCase, name) {
  const page = this.page;
  const card = page.locator('.app-info').filter({ has: page.getByText(name, { exact: true }) }).first();
  if (!(await h.until(() => card.isVisible(), h.WAIT.element))) throw h.failure(page, `The apps portal does not list "${name}".`, { hint: 'The portal lists the published, live apps of the workspaces the account has a role in.' });
  const [popup] = await Promise.all([
    page.context().waitForEvent('page', { timeout: h.WAIT.element }).catch(() => null),
    card.click(),
  ]);
  let address = page.url();
  if (popup) {
    await popup.waitForLoadState('domcontentloaded').catch(() => {});
    address = popup.url();
    await popup.close().catch(() => {});
  }
  if (!/\/app\//.test(address)) throw h.failure(page, `The card of "${name}" opened no app (it opened ${address}).`, { hint: 'Click the card in a browser.' });
  await h.go(page, address);
  await h.appReady(page);
});
