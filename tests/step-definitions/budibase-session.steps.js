'use strict';

// Session step definitions: logging in with the users registry, the sign-in form and its refusal, signing out, who the
// session is, the account menu, the side bar and the settings an account may or may not open.
//
// The other step files: budibase-home.steps.js (the workspace home, its apps and the people of the organisation),
// budibase-editor.steps.js (the app builder: screens, components, their settings and actions, publishing) and
// budibase-app.steps.js (a published app and the apps portal).

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./budibase-helpers');

/**
 * Log in with an account of the users registry in cucumber.js (`worldParameters.users`), by its handle, and make sure
 * the session is that account's. The first time in a run the account goes through the sign-in form; after that its
 * session is put back.
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given I am a logged in user with the "creator" user
 * Example #3: Given we are a logged in user with the "appuser" user
 * Example #4: And I am a logged in user with the "creator" user
 * Example #5: When I am a logged in user with the "administrator" user
 *
 * Fails with: The "creator" user could not log in: Incorrect password
 * Hint: Check its email and password in worldParameters.users; the build of the site makes the account "creator@example.com".
 */
Given(/^(I am|we are) a logged in user with the "([^"]*)" user$/, async function (pronounCase, handle) {
  await h.signInAs(this, handle);
});

/**
 * Log in through the sign-in form with the email address and the password of an account of the users registry, and
 * assert nothing: the step to use when the scenario is about the sign-in itself.
 *
 * Example #1: When I log in with the "creator" user
 * Example #2: When I log in with the "appuser" user
 * Example #3: When we log in with the "administrator" user
 * Example #4: And I log in with the "creator" user
 * Example #5: When log in with the "appuser" user
 *
 */
When(/^(I |we )*log in with the "([^"]*)" user$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  await h.dropSession(this);
  await h.submitLogin(this.page, this, user.email, user.password);
});

/**
 * Fill in the sign-in form with an email address and a password as typed in the step, and send it. It asserts nothing.
 * The site locks an account after five failed sign-ins in fifteen minutes: use an address that is no account's.
 *
 * Example #1: When I log in as "nobody@example.com" with the password "not-the-right-one"
 * Example #2: When I log in as "nobody@example.org" with the password "whatever1"
 * Example #3: When we log in as "someone@example.com" with the password "wrong-password"
 * Example #4: And I log in as "nobody@example.com" with the password "x1234567"
 * Example #5: When log in as "nobody@example.com" with the password "nope12345"
 *
 */
When(/^(I |we )*log in as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, email, password) {
  if (!this.bbSecrets.includes(password)) this.bbSecrets.push(password);
  await h.dropSession(this);
  await h.submitLogin(this.page, this, email, password);
});

/**
 * Forget the browser's session on the site: a visitor.
 *
 * Example #1: Given I am not logged in
 * Example #2: Given we are not logged in
 * Example #3: And I am not logged in
 * Example #4: When I am not logged in
 * Example #5: Given I am not logged in
 *
 */
Given(/^(I am|we are) not logged in$/, async function (pronounCase) {
  await h.dropSession(this);
});

/**
 * The sign-in form refused what it was sent, and says so with this message (a notification it shows).
 *
 * Example #1: Then the login should be refused with "Incorrect password"
 * Example #2: Then the login should be refused with "incorrect password"
 * Example #3: And the login should be refused with "Incorrect password"
 * Example #4: Then the login should be refused with "Incorrect"
 * Example #5: And the login should be refused with "password"
 *
 * Fails with: The login was not refused with "Your account is locked"; the form says "Incorrect password".
 * Hint: The message is the form's own; open /builder/auth/login and send a wrong password to read it.
 */
Then(/^the login should be refused with "([^"]*)"$/, async function (expected) {
  const said = await h.until(() => h.formError(this.page), h.WAIT.element);
  if (!h.holds(said, expected)) {
    throw h.failure(this.page, `The login was not refused with "${expected}"; ${said ? `the form says "${said}"` : 'the form shows no refusal'}.`, { hint: 'The message is the form\'s own; open /builder/auth/login and send a wrong password to read it.' });
  }
  await h.closeToasts(this.page);
});

/**
 * The page shows the sign-in form (the builder's, which a published app also sends a visitor to).
 *
 * Example #1: Then I should see the sign-in form
 * Example #2: Then we should see the sign-in form
 * Example #3: And I should see the sign-in form
 * Example #4: Then I should not see the sign-in form
 * Example #5: And we should not see the sign-in form
 *
 * Fails with: The page shows no sign-in form
 * Hint: Open /builder/auth/login in a browser, or sign out first ("Given I am not logged in").
 */
Then(/^(I |we )*should( not)? see the sign-in form$/, async function (pronounCase, not) {
  const form = h.loginForm(this.page);
  const shown = await h.until(async () => (await form.password.isVisible().catch(() => false)) === !not, not ? h.WAIT.element : h.WAIT.page);
  if (!shown) {
    throw h.failure(this.page, not ? 'The page shows the sign-in form.' : `The page shows no sign-in form (it is ${this.page.url()}).`, { hint: not ? 'Log in first ("Given I am a logged in user with the "creator" user").' : 'Open /builder/auth/login in a browser, or sign out first ("Given I am not logged in").' });
  }
});

/**
 * The site knows the browser's session as this account of the users registry (asked from its API).
 *
 * Example #1: Then I should be logged in as "creator"
 * Example #2: Then we should be logged in as "administrator"
 * Example #3: And I should be logged in as "appuser"
 * Example #4: Then I should be logged in as "administrator"
 * Example #5: And we should be logged in as "creator"
 *
 * Fails with: The session is not the "appuser" user's
 * Hint: Log in with that account first.
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  const me = await h.until(async () => {
    const who = await h.currentUser(this);
    return h.same(who, user.email) ? who : '';
  }, h.WAIT.element);
  if (!me) {
    const who = await h.currentUser(this);
    throw h.failure(this.page, `The session is not the "${handle}" user's (${user.email}); the site knows it as ${who ? `"${who}"` : 'nobody'}.`, { hint: 'Log in with that account first.' });
  }
});

/**
 * The site knows no session for the browser (a visitor).
 *
 * Example #1: Then I should not be logged in
 * Example #2: Then we should not be logged in
 * Example #3: And I should not be logged in
 * Example #4: Then I should not be logged in
 * Example #5: And we should not be logged in
 *
 * Fails with: The browser is still logged in
 * Hint: Sign out first ("When I sign out").
 */
Then(/^(I |we )*should not be logged in$/, async function (pronounCase) {
  const gone = await h.until(async () => !(await h.currentUser(this)), h.WAIT.element);
  if (!gone) {
    throw h.failure(this.page, `The browser is still logged in, as "${await h.currentUser(this)}".`, { hint: 'Sign out first ("When I sign out").' });
  }
});

/** The account menu of the builder (the person's name at the foot of the side bar) or of a published app (initials). */
async function openAccountMenu(world) {
  const page = world.page;
  await h.closeToasts(page);
  const open = page.locator('.spectrum-Popover.is-open');
  if (await open.isVisible().catch(() => false)) return open;
  const me = await h.session(world);
  if (!me) throw h.failure(page, 'The browser is not logged in, so the page has no account menu.', { hint: 'Log in first ("Given I am a logged in user with the "creator" user").' });
  const name = h.fold(`${me.firstName || ''} ${me.lastName || ''}`);
  const initials = name.split(' ').map((w) => w[0] || '').join('').toUpperCase();
  const builder = name ? page.locator('a.link').filter({ has: page.getByText(name, { exact: true }) }).first() : page.locator('nothing');
  const app = initials ? page.getByText(initials, { exact: true }).first() : page.locator('nothing');
  const trigger = (await builder.isVisible().catch(() => false)) ? builder : app;
  if (!(await h.until(() => trigger.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The page shows no account menu of "${name || me.email}".`, { hint: 'Open the workspace home or a published app first.' });
  }
  await trigger.click();
  if (!(await h.until(() => open.isVisible(), h.WAIT.element))) throw h.failure(page, 'The account menu did not open.', { hint: 'Click the person\'s name at the foot of the side bar in a browser.' });
  return open;
}

/**
 * Sign out through the account menu (the builder's, or a published app's) and its "Log out"; the site then shows the
 * sign-in form.
 *
 * Example #1: When I sign out
 * Example #2: When we sign out
 * Example #3: And I sign out
 * Example #4: Then I sign out
 * Example #5: When sign out
 *
 * Fails with: The page shows no account menu
 * Hint: Open the workspace home or a published app first.
 */
When(/^(I |we )*sign out$/, async function (pronounCase) {
  const menu = await openAccountMenu(this);
  await menu.getByText('Log out', { exact: true }).click();
  await h.until(() => /\/auth\/login/.test(this.page.url()), h.WAIT.page);
  await h.settle(this.page);
  this.bbSignedIn = '';
});

/**
 * The account menu offers an entry (or does not).
 *
 * Example #1: Then the account menu should offer "Log out"
 * Example #2: Then the account menu should offer "Update password"
 * Example #3: And the account menu should offer "My profile"
 * Example #4: Then the account menu should not offer "View API key"
 * Example #5: And the account menu should not offer "Go to portal"
 *
 * Fails with: The account menu does not offer "View API key"
 * Hint: The menu is the person's name at the foot of the side bar (or the initials of a published app's navigation).
 */
Then(/^the account menu should( not)? offer "([^"]*)"$/, async function (not, entry) {
  const menu = await openAccountMenu(this);
  const items = (await menu.innerText().catch(() => '')).split('\n').map(h.fold).filter(Boolean);
  const has = items.some((i) => h.same(i, entry));
  await this.page.keyboard.press('Escape').catch(() => {});
  if (has === Boolean(not)) {
    throw h.failure(this.page, `The account menu ${not ? 'offers' : 'does not offer'} "${entry}"; it offers ${items.map((i) => `"${i}"`).join(', ') || 'nothing'}.`, { hint: 'The menu is the person\'s name at the foot of the side bar (or the initials of a published app\'s navigation).' });
  }
});

/**
 * The side bar of the builder offers an entry (or does not): "Invite users" only for an Admin, "Settings" for all.
 *
 * Example #1: Then the side bar should offer "Invite users"
 * Example #2: Then the side bar should offer "Settings"
 * Example #3: And the side bar should offer "Data tables"
 * Example #4: Then the side bar should not offer "Invite users"
 * Example #5: And the side bar should not offer "Billing"
 *
 * Fails with: The side bar offers "Invite users"
 * Hint: Only an Admin of the organisation may invite people.
 */
Then(/^the side bar should( not)? offer "([^"]*)"$/, async function (not, entry) {
  const page = this.page;
  if (!/\/builder\/workspace\//.test(page.url())) await h.goHome(page, this);
  const bar = page.locator('[role="tooltip"]').first();
  const shown = async () => bar.getByText(entry, { exact: true }).first().isVisible().catch(() => false);
  const ok = await h.until(async () => (await shown()) === !not, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) {
    throw h.failure(page, `The side bar ${not ? 'offers' : 'does not offer'} "${entry}".`, { hint: not ? 'Only an Admin of the organisation may invite people.' : 'Open the workspace home in a browser and read its side bar.' });
  }
});

/** The settings of the builder (a dialog): open it from the side bar. */
async function openSettings(world) {
  const page = world.page;
  if (!/\/builder\/workspace\//.test(page.url())) await h.goHome(page, world);
  const dialog = page.locator('[role="dialog"]').filter({ hasText: 'ORGANISATION' }).first();
  if (await dialog.isVisible().catch(() => false)) return dialog;
  await h.closeToasts(page);
  await page.locator('[role="tooltip"]').first().getByText('Settings', { exact: true }).first().click();
  if (!(await h.until(() => dialog.isVisible(), h.WAIT.element))) throw h.failure(page, 'The settings did not open.', { hint: 'Click "Settings" in the side bar in a browser.' });
  await h.settle(page);
  return dialog;
}

/**
 * Open the settings of the builder from the side bar.
 *
 * Example #1: When I open the settings
 * Example #2: When we open the settings
 * Example #3: And I open the settings
 * Example #4: Given I open the settings
 * Example #5: When open the settings
 *
 * Fails with: The settings did not open
 * Hint: Click "Settings" in the side bar in a browser.
 */
When(/^(I |we )*open the settings$/, async function (pronounCase) {
  await openSettings(this);
});

/**
 * The settings offer a section (or do not): "People", "Email" and "Auth" of the organisation only for an Admin.
 *
 * Example #1: Then the settings should offer "People"
 * Example #2: Then the settings should offer "General"
 * Example #3: And the settings should offer "Account"
 * Example #4: Then the settings should not offer "People"
 * Example #5: And the settings should not offer "Auth"
 *
 * Fails with: The settings offer "People"
 * Hint: Only an Admin of the organisation sees its people, its email and its sign-in settings.
 */
Then(/^the settings should( not)? offer "([^"]*)"$/, async function (not, entry) {
  const dialog = await openSettings(this);
  const shown = async () => dialog.getByText(entry, { exact: true }).first().isVisible().catch(() => false);
  const ok = await h.until(async () => (await shown()) === !not, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) {
    throw h.failure(this.page, `The settings ${not ? 'offer' : 'do not offer'} "${entry}".`, { hint: not ? 'Only an Admin of the organisation sees its people, its email and its sign-in settings.' : 'Open the settings in a browser and read their sections.' });
  }
});

module.exports = { openAccountMenu, openSettings };
