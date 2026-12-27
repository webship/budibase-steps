'use strict';

// App builder step definitions: the screens of an app (adding one by its address), its components (added from the
// components panel, named and selected), their settings (a property by the label the panel shows) and their actions
// (a notification on a click), the preview, setting an app live and publishing the workspace, and opening the live
// app. The editor saves every change by itself: each step waits for its save (a POST of /api/screens).

const { When, Then } = require('@cucumber/cucumber');
const h = require('./budibase-helpers');

/** The editor must be open. */
async function editor(world) {
  if (!/\/builder\/workspace\/[^/]+\/design\//.test(world.page.url())) {
    throw h.failure(world.page, 'The editor of an app is not open.', { hint: 'Open it first ("When I edit the app "Orders"" or "When I create the app "Webship test app"").' });
  }
  return h.editorReady(world.page);
}

/** The name of the app the editor shows (the last part of its breadcrumb "Apps / <app>"). */
async function appInEditor(page) {
  const names = (await page.locator('.breadcrumbs a').allInnerTexts().catch(() => [])).map(h.fold).filter((n) => n && n !== 'Apps');
  return names.pop() || '';
}

/** Wait for the save of a screen a change sends (a POST of /api/screens) while doing it. */
async function saving(page, action) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/screens$/.test(r.url()), { timeout: h.WAIT.request }).catch(() => null),
    action(),
  ]);
  await h.settle(page);
  if (response && response.status() >= 300) throw h.failure(page, `The editor could not save the screen (${response.status()}).`, { hint: 'Read the site\'s log.' });
  return response;
}

/** The settings panel of the selected component: its name field first, then one row per setting. */
function settingsPanel(page) {
  return page.getByRole('button', { name: 'Styles', exact: true }).first().locator('xpath=ancestor::div[.//input][1]');
}

/**
 * The control of a setting of the selected component, by the label the panel shows (a note in brackets after it, such
 * as "Text (Markdown supported)", may be left out). Each setting is a "<key>-prop-control-wrap" with its label and its
 * "<key>-prop-control".
 */
function settingField(page, label) {
  const name = h.fold(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const labelled = page.locator('label').filter({ hasText: new RegExp(`^\\s*${name}(\\s*\\(.*\\))?\\s*$`, 'i') });
  return settingsPanel(page).locator('[id$="-prop-control-wrap"]').filter({ has: labelled }).first().locator('[id$="-prop-control"]').first();
}

/**
 * Add a component to the selected screen from the components panel ("Add component", its search, the component by
 * the name the panel shows); it is selected after.
 *
 * Example #1: When I add the "Button" component to the screen
 * Example #2: When I add the "Text" component to the screen
 * Example #3: And we add the "Text" component to the screen
 * Example #4: When I add the "Text Field" component to the screen
 * Example #5: When add the "Container" component to the screen
 *
 * Fails with: The components panel offers no "Buton"
 * Hint: The names are the panel's own: "Button", "Text", "Form", "Text Field", "Table" ...
 */
When(/^(I |we )*add the "([^"]*)" component to the screen$/, async function (pronounCase, name) {
  const page = this.page;
  await editor(this);
  await page.locator('[aria-label="Add component"]').last().click();
  const search = page.getByRole('searchbox', { name: 'Search' }).first();
  if (!(await h.until(() => search.isVisible(), h.WAIT.element))) throw h.failure(page, 'The components panel did not open.', { hint: 'Click "Add component" in the editor in a browser.' });
  await search.fill(name);
  const item = page.locator('div.component').filter({ has: page.locator('.component-name').getByText(name, { exact: true }) }).first();
  if (!(await h.until(() => item.isVisible(), h.WAIT.element))) {
    const offered = await page.locator('div.component .component-name').allInnerTexts().catch(() => []);
    throw h.failure(page, `The components panel offers no "${name}"${offered.length ? `; for that search it offers ${offered.map((o) => `"${h.fold(o)}"`).join(', ')}` : ''}.`, { hint: 'The names are the panel\'s own: "Button", "Text", "Form", "Text Field", "Table" ...' });
  }
  await saving(page, () => item.click());
  await h.until(() => page.getByRole('button', { name: 'Styles', exact: true }).isVisible(), h.WAIT.element);
});

/**
 * Give the selected component a name (the field at the top of its settings).
 *
 * Example #1: When I name the component "SayHello"
 * Example #2: When I name the component "Greeting"
 * Example #3: And we name the component "Title"
 * Example #4: When I name the component "Customer"
 * Example #5: When name the component "SayHello"
 *
 * Fails with: No component is selected
 * Hint: Add or select a component first.
 */
When(/^(I |we )*name the component "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  await editor(this);
  const field = settingsPanel(page).locator('input').first();
  if (!(await field.isVisible().catch(() => false))) throw h.failure(page, 'No component is selected.', { hint: 'Add or select a component first.' });
  await saving(page, async () => { await field.fill(name); await field.press('Enter'); await field.blur(); });
});

/** The components of the screen, as the tree of the editor names them. */
async function treeNames(page) {
  return page.locator('ul li, [role="listitem"]').evaluateAll((els) => [...new Set(els.map((e) => {
    const own = [...e.querySelectorAll(':scope > div > *')].map((c) => (c.innerText || '').trim()).filter(Boolean);
    return own[0] || '';
  }).filter(Boolean))]).catch(() => []);
}

/**
 * Select a component of the screen by its name in the tree of the editor.
 *
 * Example #1: When I select the component "SayHello"
 * Example #2: When I select the component "New Button"
 * Example #3: And we select the component "Title"
 * Example #4: When I select the component "Greeting"
 * Example #5: When select the component "SayHello"
 *
 * Fails with: The screen has no component "Nope"
 * Hint: The tree of the editor names the components; add one first.
 */
When(/^(I |we )*select the component "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  await editor(this);
  const node = page.getByRole('listitem').getByText(name, { exact: true }).first();
  if (!(await h.until(() => node.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The screen has no component "${name}".`, { hint: 'The tree of the editor names the components; add one first.' });
  }
  await node.click();
  await h.until(async () => h.same(await settingsPanel(page).locator('input').first().inputValue().catch(() => ''), name), h.WAIT.element);
});

/**
 * The tree of the screen has a component of this name (or has not).
 *
 * Example #1: Then the screen should have the component "SayHello"
 * Example #2: Then the screen should have the component "Title"
 * Example #3: And the screen should have the component "SayHello"
 * Example #4: Then the screen should not have the component "New Button"
 * Example #5: And the screen should not have the component "Nope"
 *
 * Fails with: The screen has no component "Nope"
 * Hint: The tree of the editor names the components; a new one is named after its kind ("New Button").
 */
Then(/^the screen should( not)? have the component "([^"]*)"$/, async function (not, name) {
  const page = this.page;
  await editor(this);
  const node = page.getByRole('listitem').getByText(name, { exact: true }).first();
  const ok = await h.until(async () => (await node.isVisible().catch(() => false)) === !not, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) {
    throw h.failure(page, not ? `The screen has the component "${name}".` : `The screen has no component "${name}".`, { hint: 'The tree of the editor names the components; a new one is named after its kind ("New Button").' });
  }
});

/**
 * Set a setting of the selected component, by the label its settings panel shows, to a text (or a {{ binding }}).
 *
 * Example #1: When I set the "Text" setting to "Say hello"
 * Example #2: When I set the "Text" setting to "Hello {{ Current User.First Name }}"
 * Example #3: And we set the "Text" setting to "Webship"
 * Example #4: When I set the "Placeholder" setting to "Who is it?"
 * Example #5: When set the "Label" setting to "Customer name"
 *
 * Fails with: The selected component has no setting "Colour"
 * Hint: The labels are the panel's own ("Text", "Label", "Placeholder" ...); select the component first.
 */
When(/^(I |we )*set the "([^"]*)" setting to "([^"]*)"$/, async function (pronounCase, label, value) {
  const page = this.page;
  await editor(this);
  const input = settingField(page, label).locator('input, textarea').first();
  if (!(await input.isVisible().catch(() => false))) {
    throw h.failure(page, `The selected component has no setting "${label}".`, { hint: 'The labels are the panel\'s own ("Text", "Label", "Placeholder" ...); select the component first.' });
  }
  await saving(page, async () => { await input.fill(value); await input.blur(); });
});

/**
 * A setting of the selected component has this value.
 *
 * Example #1: Then the "Text" setting should be "Say hello"
 * Example #2: Then the "Text" setting should be "Webship"
 * Example #3: And the "Placeholder" setting should be "Who is it?"
 * Example #4: Then the "Label" setting should be "Customer name"
 * Example #5: And the "Text" setting should be "Say hello"
 *
 * Fails with: The "Text" setting is "Say hello", not "Say goodbye"
 * Hint: Select the component first; the value is the one the field of the panel shows.
 *
 * Fails with: The selected component has no setting "Colour"
 * Hint: The labels are the panel's own ("Text", "Label", "Placeholder" ...); select the component first.
 */
Then(/^the "([^"]*)" setting should be "([^"]*)"$/, async function (label, value) {
  const page = this.page;
  await editor(this);
  const input = settingField(page, label).locator('input, textarea').first();
  if (!(await h.until(() => input.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The selected component has no setting "${label}".`, { hint: 'The labels are the panel\'s own ("Text", "Label", "Placeholder" ...); select the component first.' });
  }
  let got = '';
  const ok = await h.until(async () => {
    got = await input.inputValue().catch(() => '');
    return h.same(got, value);
  }, h.WAIT.element);
  if (!ok) throw h.failure(page, `The "${label}" setting is "${got}", not "${value}".`, { hint: 'Select the component first; the value is the one the field of the panel shows.' });
});

/**
 * Give an event of the selected component ("On click" ...) an action that shows a notification with this message (a
 * {{ binding }} is evaluated in the app), and save the actions.
 *
 * Example #1: When I make "On click" show the notification "Hello Webship"
 * Example #2: When I make "On click" show the notification "Saved"
 * Example #3: And we make "On click" show the notification "Hello {{ Current User.First Name }}"
 * Example #4: When I make "On change" show the notification "Changed"
 * Example #5: When make "On click" show the notification "Hello Webship"
 *
 * Fails with: The selected component has no event "On hover"
 * Hint: The events are settings of the panel ("On click", "On change" ...); select the component first.
 */
When(/^(I |we )*make "([^"]*)" show the notification "([^"]*)"$/, async function (pronounCase, event, message) {
  const page = this.page;
  await editor(this);
  const button = settingField(page, event).getByRole('button').first();
  if (!(await button.isVisible().catch(() => false))) {
    throw h.failure(page, `The selected component has no event "${event}".`, { hint: 'The events are settings of the panel ("On click", "On change" ...); select the component first.' });
  }
  await button.click();
  const action = page.getByRole('listitem').filter({ hasText: /^\s*Show Notification\s*$/ }).first();
  if (!(await h.until(() => action.isVisible(), h.WAIT.element))) throw h.failure(page, 'The actions drawer offers no "Show Notification".', { hint: 'Open the event\'s actions in a browser.' });
  await action.click();
  const drawer = page.getByRole('button', { name: 'Add Action' }).locator('xpath=ancestor::div[.//textarea or .//input][1]/..');
  const label = page.getByText('Message', { exact: true }).last();
  await h.until(() => label.isVisible(), h.WAIT.element);
  const field = label.locator('xpath=(following::input | following::textarea)[1]');
  await field.fill(message);
  await field.blur();
  await saving(page, () => page.getByRole('button', { name: 'Save', exact: true }).last().click());
  await h.until(async () => (await h.notes(page)).some((n) => /actions saved/i.test(n)) || !(await drawer.isVisible().catch(() => false)), h.WAIT.element);
});

/**
 * An event of the selected component has this many actions (the button of the event reads "1 action set" or
 * "No actions set").
 *
 * Example #1: Then "On click" should have 1 action
 * Example #2: Then "On click" should have 0 actions
 * Example #3: And "On click" should have 1 action
 * Example #4: Then "On change" should have 0 actions
 * Example #5: And "On click" should have 2 actions
 *
 * Fails with: "On click" has "No actions set", not 1 action
 * Hint: Select the component first; an action is added with "When I make "On click" show the notification ...".
 */
Then(/^"([^"]*)" should have (\d+) actions?$/, async function (event, count) {
  const page = this.page;
  await editor(this);
  const want = Number(count) === 0 ? /^No actions set$/i : new RegExp(`^${Number(count)} actions? set$`, 'i');
  let got = '';
  const ok = await h.until(async () => {
    got = h.fold(await h.textOf(settingField(page, event).getByRole('button')));
    return want.test(got);
  }, h.WAIT.element);
  if (!ok) throw h.failure(page, `"${event}" has "${got || 'no such event'}", not ${count} action${Number(count) === 1 ? '' : 's'}.`, { hint: 'Select the component first; an action is added with "When I make "On click" show the notification ...".' });
});

/**
 * The preview of the screen in the editor shows a text (or does not).
 *
 * Example #1: Then the preview should show "Say hello"
 * Example #2: Then the preview should show "Webship Orders"
 * Example #3: And the preview should show "Your screen is empty"
 * Example #4: Then the preview should not show "New Button"
 * Example #5: And the preview should not show "Your screen is empty"
 *
 * Fails with: The preview does not show "Say goodbye"
 * Hint: The preview is the frame in the middle of the editor; it redraws after each save.
 */
Then(/^the preview should( not)? show "([^"]*)"$/, async function (not, text) {
  const frame = await editor(this);
  let got = '';
  const ok = await h.until(async () => {
    got = h.fold(await frame.locator('body').innerText({ timeout: h.WAIT.lookup }).catch(() => ''));
    return h.holds(got, text) === !not;
  }, not ? h.WAIT.element : h.WAIT.page);
  if (!ok) throw h.failure(this.page, `The preview ${not ? 'shows' : 'does not show'} "${text}"; it shows "${got.slice(0, 200)}".`, { hint: 'The preview is the frame in the middle of the editor; it redraws after each save.' });
});

/**
 * Add a blank screen to the app in the editor, at an address of its own ("/help"); it opens after.
 *
 * Example #1: When I add the screen "/help"
 * Example #2: When I add the screen "/contact"
 * Example #3: And we add the screen "/help"
 * Example #4: When I add the screen "/orders/new"
 * Example #5: When add the screen "/help"
 *
 * Fails with: The screen "/help" was not added
 * Hint: The address must be the app's only screen at it, and start with a slash.
 */
When(/^(I |we )*add the screen "([^"]*)"$/, async function (pronounCase, route) {
  const page = this.page;
  await editor(this);
  await page.locator('.addButton').first().click();
  const first = page.locator('[role="dialog"]').filter({ hasText: 'Create new screen' }).first();
  if (!(await h.until(() => first.isVisible(), h.WAIT.element))) throw h.failure(page, 'The "Create new screen" dialog did not open.', { hint: 'Click the plus of "Screens" in the editor in a browser.' });
  await first.getByText('Blank', { exact: true }).click();
  await first.getByRole('button', { name: 'Next' }).click();
  const details = page.locator('[role="dialog"]').filter({ hasText: 'Screen details' }).first();
  await h.until(() => details.isVisible(), h.WAIT.element);
  await details.locator('input').first().fill(route);
  await saving(page, () => details.getByRole('button', { name: 'Continue' }).click());
  if (!(await h.until(async () => !(await details.isVisible().catch(() => false)), h.WAIT.element))) {
    const said = h.fold(await h.textOf(details));
    await details.getByRole('button', { name: 'Back' }).click().catch(() => {});
    await page.locator('[role="dialog"]').getByRole('button', { name: 'Cancel' }).click().catch(() => {});
    throw h.failure(page, `The screen "${route}" was not added: ${said}`, { hint: 'The address must be the app\'s only screen at it, and start with a slash.' });
  }
  await h.editorReady(page);
});

/**
 * The screens of the app in the editor include one at this address (or do not).
 *
 * Example #1: Then the app should have the screen "/help"
 * Example #2: Then the app should have the screen "/"
 * Example #3: And the app should have the screen "/help"
 * Example #4: Then the app should not have the screen "/contact"
 * Example #5: And the app should not have the screen "/nope"
 *
 * Fails with: The app has no screen "/contact"
 * Hint: The "Screens" panel of the editor lists the addresses of the screens.
 */
Then(/^the app should( not)? have the screen "([^"]*)"$/, async function (not, route) {
  const page = this.page;
  await editor(this);
  const panel = page.getByText('Screens', { exact: true }).first().locator('xpath=ancestor::div[4]');
  let routes = [];
  const ok = await h.until(async () => {
    routes = (await panel.innerText().catch(() => '')).split('\n').map(h.fold).filter((r) => r.startsWith('/'));
    return routes.some((r) => r === route) === !not;
  }, not ? h.WAIT.lookup : h.WAIT.element);
  if (!ok) throw h.failure(page, `The app ${not ? 'has' : 'has no'} screen "${route}"; its screens are ${routes.map((r) => `"${r}"`).join(', ') || 'none'}.`, { hint: 'The "Screens" panel of the editor lists the addresses of the screens.' });
});

/**
 * Set the app in the editor live ("Set live"): it is published with its workspace and its users may open it.
 *
 * Example #1: When I set the app live
 * Example #2: When we set the app live
 * Example #3: And I set the app live
 * Example #4: Given I set the app live
 * Example #5: When set the app live
 *
 * Fails with: The editor offers no "Set live"
 * Hint: An app that is live already offers "View live app" and "Stop" instead.
 */
When(/^(I |we )*set the app live$/, async function (pronounCase) {
  const page = this.page;
  await editor(this);
  const button = page.getByRole('button', { name: /Set live$/ }).first();
  if (!(await button.isVisible().catch(() => false))) throw h.failure(page, 'The editor offers no "Set live".', { hint: 'An app that is live already offers "View live app" and "Stop" instead.' });
  await h.clickAndAwait(page, button, (m, u) => m === 'POST' && /\/api\/applications\/[^/]+\/publish$/.test(u));
  await h.until(() => page.getByRole('button', { name: /View live app$/ }).isVisible(), h.WAIT.page);
});

/**
 * The app in the editor is live (the editor offers "View live app") or is not (it offers "Set live").
 *
 * Example #1: Then the app should be live
 * Example #2: Then the app should not be live
 * Example #3: And the app should be live
 * Example #4: Then the app should not be live
 * Example #5: And the app should be live
 *
 * Fails with: The app is not live: the editor offers "Set live"
 * Hint: Set it live first ("When I set the app live").
 */
Then(/^the app should( not)? be live$/, async function (not) {
  const page = this.page;
  await editor(this);
  const live = page.getByRole('button', { name: /View live app$/ }).first();
  const ok = await h.until(async () => (await live.isVisible().catch(() => false)) === !not, h.WAIT.element);
  if (!ok) throw h.failure(page, not ? 'The app is live: the editor offers "View live app".' : 'The app is not live: the editor offers "Set live".', { hint: 'Set it live first ("When I set the app live").' });
});

/**
 * Publish the workspace from the editor ("Publish"): every app of it that is live, with its latest changes.
 *
 * Example #1: When I publish the workspace
 * Example #2: When we publish the workspace
 * Example #3: And I publish the workspace
 * Example #4: Given I publish the workspace
 * Example #5: When publish the workspace
 *
 * Fails with: The editor offers no "Publish"
 * Hint: The workspace has nothing new to publish; only a Creator or an Admin may publish.
 */
When(/^(I |we )*publish the workspace$/, async function (pronounCase) {
  const page = this.page;
  await editor(this);
  const button = page.getByRole('button', { name: /Publish$/ }).first();
  if (!(await button.isVisible().catch(() => false))) throw h.failure(page, 'The editor offers no "Publish".', { hint: 'The workspace has nothing new to publish; only a Creator or an Admin may publish.' });
  const response = await h.clickAndAwait(page, button, (m, u) => m === 'POST' && /\/api\/applications\/[^/]+\/publish$/.test(u));
  if (!response || response.status() >= 300) throw h.failure(page, `The workspace was not published${response ? ` (${response.status()})` : ''}.`, { hint: 'Read the site\'s log.' });
});

/**
 * The site said the workspace was published (its notification).
 *
 * Example #1: Then the workspace should be published
 * Example #2: Then the workspace should be published
 * Example #3: And the workspace should be published
 * Example #4: Then the workspace should be published
 * Example #5: And the workspace should be published
 *
 * Fails with: The site did not say the workspace was published
 * Hint: It says "All workspace updates published successfully" after "Publish" or "Set live".
 */
Then(/^the workspace should be published$/, async function () {
  const said = await h.until(async () => (await h.notes(this.page)).find((n) => /published successfully/i.test(n)), h.WAIT.page);
  if (!said) {
    const notes = (await h.notes(this.page)).map((n) => `"${n}"`).join(', ') || 'nothing';
    throw h.failure(this.page, `The site did not say the workspace was published; it said ${notes}.`, { hint: 'It says "All workspace updates published successfully" after "Publish" or "Set live".' });
  }
});

/**
 * Open the live (published) app of the editor at its own address, in this tab.
 *
 * Example #1: When I open the live app
 * Example #2: When we open the live app
 * Example #3: And I open the live app
 * Example #4: Then I open the live app
 * Example #5: When open the live app
 *
 * Fails with: The editor shows no app
 * Hint: Open an app in the editor first.
 */
When(/^(I |we )*open the live app$/, async function (pronounCase) {
  const page = this.page;
  await editor(this);
  const name = await appInEditor(page);
  if (!name) throw h.failure(page, 'The editor shows no app.', { hint: 'Open an app in the editor first.' });
  await h.go(page, h.url(this, await h.appAddress(this, name)));
  await h.appReady(page);
});

module.exports = { treeNames };
