<p align="center"><img src="https://raw.githubusercontent.com/webship/budibase-steps/2.0.x/assets/logo.svg" alt="Budibase logo" width="120"></p>

# budibase-steps

[![Test](https://github.com/webship/budibase-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/budibase-steps/actions/workflows/test.yml)

Cucumber step definitions for testing Budibase, the open-source low-code platform for internal apps (its free
self-hosted release; the core is GPL-3.0), with [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser
automation harness built on Playwright and Cucumber-js. The pack covers what people do on the site and in the apps they
build there:

- **signing in and out**: an account of the users registry by its handle, the sign-in form and its refusal, who the
  session is, signing out, the account menu, the side bar and the settings each role sees, and the sign-in a published
  app asks of a visitor;
- **the workspace and its people**: the home of the workspace and the apps it lists with their status, creating an app,
  the search, opening an app in the editor, the people of the workspace and of the organisation with their access,
  their search, and an invitation's refusal;
- **the app builder**: adding a screen, adding a component from the components panel, naming and selecting it, setting
  a setting by the label the panel shows, an event that shows a notification, the preview, setting an app live,
  publishing the workspace, and opening the live app;
- **a published app**: its fields, pickers and buttons by what a person sees, the notifications it shows, its texts
  with their bindings evaluated, its table (rows, a row by a cell, a column top to bottom), its dialogs, its pages, the
  navigation of a role and the page a role may not open, and the apps portal of an App user.

The site is a single-page application. Its editor saves every change by itself, and a published app draws its
components after the page has loaded and evaluates their bindings in the browser, so a text shows its value a moment
later and a notification shows for a few seconds only (the pack notes each one as it shows). Every step waits for the
page's load, for the requests to come back, for the editor's save and for the value it looks for. No step waits on the
clock.

What a scenario makes is removed at its end, even when it fails, through the site's own API by the manager account:
the apps it created (name them "Webship test ...").

No step phrase names the platform: a scenario reads `When I add the "Button" component to the screen` and
`Then the app should show the notification "Hello Webship"`.

The pack tests the free self-hosted release only: no paid plan, licence key or trial, no cloud service, no account of
the vendor.

CI builds a real site with [DDEV](https://ddev.com) on the runner (the official image `budibase/budibase` v4.5.0, the
accounts and the test app of the suite), runs the whole suite against it twice on every push and pull request, checks
after each run that the site holds what it held before, then runs the assertions that must fail. See
[The test site](#the-test-site) and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by logging in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "creator" user` | Logs in as an account of the users registry, by its handle. The first time in a run through the form, then its session is put back |
| `When I log in with the "creator" user` | Fills and sends the sign-in form, and asserts nothing: for scenarios about the sign-in itself |
| `When I log in as "nobody@example.com" with the password "wrong"` | The sign-in form with an email address and a password as typed |
| `Given I am not logged in` | The browser forgets its session: a visitor |
| `Then I should be logged in as "creator"` / `Then I should not be logged in` | The site's own API knows the session as that account, or none |
| `When I sign out` | The account menu (the builder's, or a published app's) and its "Log out" |
| `Then the login should be refused with "Incorrect password"` | The form refused what it was sent |
| `Then I should see the sign-in form` / `should not see` | The sign-in form |

```gherkin
Scenario: A creator signs in and out
  Given I am not logged in
  When I log in with the "creator" user
  Then I should be logged in as "creator"
  When I sign out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The site runs
in one container of the project (its builder, apps and worker services with the document database, cache and object
store it bundles), capped at 3 GB; it peaked at about 2.8 GB. Its image is about 3.6 GB on disk.

**1. The site.** Either way makes the same site: v4.5.0, the accounts `administrator@example.com`,
`creator@example.com` and `appuser@example.com`, each in its role, and the workspace "Webship Orders" with its test app
"Orders", published at `/app/webship-orders/orders` (see [The test site](#the-test-site)).

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password `dD.123123ddd`:

```bash
git clone https://github.com/webship/budibase-steps.git
SITE_DIR="$PWD/budibase-site" budibase-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://budibasesteps.ddev.site`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for
this platform builds the same site in a sites folder and wires this pack into the testing setup of the site. Its
accounts are the same three, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-budibase --with-needs
bash core/scripts/plugins.sh --activate budibase --with-needs
bash core/scripts/plugins.sh --install budibase
bash dev/cmd-budibase-project.sh budibasesite --install --add-users
bash dev/cmd-tools-testing.sh budibasesite --run
```

That site answers at `https://budibasesite.ddev.site`.

**2. A test project.**

```bash
mkdir site-tests && cd site-tests
npm init -y
npm install --save-dev webship-js @webship-js/budibase-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/budibase-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  // Browser messages that are not the app's fault (see "What the site does that a suite meets").
  javascript: { mode: 'warn', levels: ['error'], ignore: 'Failed to load resource: the server responded with a status of 403' },
  launchUrl: process.env.LAUNCH_URL || 'https://budibasesteps.ddev.site',
  // The account that removes what a scenario made, through the site's API: an Admin.
  manager: 'administrator',
  // The workspace of the test app.
  workspace: 'Webship Orders',
  users: {
    administrator: { email: 'administrator@example.com', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd' },
    creator: { email: 'creator@example.com', password: process.env.CMS_CREATOR_PASSWORD || 'dD.123123ddd' },
    appuser: { email: 'appuser@example.com', password: process.env.CMS_APPUSER_PASSWORD || 'dD.123123ddd' },
  },
  // How long the steps wait, in ms (webship-js's waitBudget): `step` for something the page shows, `page` for a page
  // or an answer of the site's API, `lookup` for a "not" check. WEBSHIP_WAIT_<KIND> changes one.
  timeouts: { lookup: 5000, step: 10000, page: 30000 },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

The pack needs webship-js 2.0.23 or later: its waits are webship-js's `waitBudget`, `readUntil` and `smartSettle`.

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/budibase-steps/tests/features/`) into `tests/features/`, or write one:

```gherkin
Feature: The orders app
  Scenario: A user greets a customer
    Given I am a logged in user with the "appuser" user
    And I am using the app "Orders"
    When I fill in the app field "Customer name" with "Webship"
    And I press the app button "Say hello"
    Then the app should show the notification "Hello Webship"
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://budibasesteps.ddev.site npx cucumber-js
LAUNCH_URL=https://budibasesite.ddev.site npx cucumber-js       # the Workspace's site
npx cucumber-js tests/features/app.feature                     # one feature
CUCUMBER_TAGS=@editor npx cucumber-js                          # one tag
```

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### Signing in, the account menu and the settings

| Step | What it does |
| --- | --- |
| `Then the account menu should offer "Log out"` / `should not offer` | The person's name at the foot of the side bar, or the initials of a published app |
| `Then the side bar should offer "Invite users"` / `should not offer` | The side bar of the builder; "Invite users" is an Admin's only |
| `When I open the settings` / `Then the settings should offer "People"` / `should not offer` | The settings dialog; "People" is an Admin's only |
| `Then the app should ask to sign in` | A visitor at a published app is sent to the sign-in form, and back after signing in |

### The workspace and its people

| Step | What it does |
| --- | --- |
| `When I go to the workspace home` | The home of the workspace of the test app |
| `Then the workspace home should list the app "Orders"` / `should not list` | An app of its list |
| `Then the app "Orders" should be "Live"` | An app's status: "Live" or "Not Deployed" |
| `When I create the app "Webship test app"` | "Create", "App", its name and "Confirm"; the editor opens; removed at the end |
| `When I search the workspace for "Ord"` / `Then the workspace home should list "Orders, Orders"` / `should list nothing` | The search of the home |
| `When I edit the app "Orders"` | The app in the editor |
| `When I open the people of the workspace` / `of the organisation` | Settings, People, and its tab |
| `Then the person "creator" should have the access "Creator"` | A person's access ("Organisation admin", "Creator", "End user: Basic") |
| `When I search the people for "creator"` / `Then the people should include "creator@example.com"` / `should not include` | The search of the organisation's people |
| `When I try to invite "not-an-email"` / `Then the invitation should be refused` / `should not be refused` | "Invite users", without sending anything |

### The app builder

| Step | What it does |
| --- | --- |
| `When I add the screen "/help"` / `Then the app should have the screen "/help"` / `should not have` | A blank screen at its address; the "Screens" panel |
| `When I add the "Button" component to the screen` | The components panel and its search; the component is selected after |
| `When I name the component "SayHello"` / `When I select the component "SayHello"` | The name of the selected component; a component of the tree |
| `Then the screen should have the component "SayHello"` / `should not have` | The tree of the screen |
| `When I set the "Text" setting to "Say hello"` / `Then the "Text" setting should be "Say hello"` | A setting by the label the panel shows: text or `{{ binding }}` |
| `When I make "On click" show the notification "Hello Webship"` / `Then "On click" should have 1 action` | An event's "Show Notification" action |
| `Then the preview should show "Say hello"` / `should not show` | The preview frame of the editor |
| `When I set the app live` / `Then the app should be live` / `should not be live` | "Set live" (it publishes the workspace too) |
| `When I publish the workspace` / `Then the workspace should be published` | "Publish" and the site's notice |
| `When I open the live app` | The published app of the editor, in this tab |

### A published app

| Step | What it does |
| --- | --- |
| `Given I am using the app "Orders"` | The app at its own address |
| `When I fill in the app field "Customer name" with "…"` / `Then the app field "…" should contain "…"` | A text field by its label |
| `When I press the app button "Say hello"` | A button by its text (an open dialog's buttons first) |
| `Then the app should show the notification "Hello Webship"` / `should not show` | A notification shown since the page loaded |
| `Then the app should show the text "Status chosen: Shipped"` / `should not show` | A text of the page, bindings evaluated |
| `When I choose "Shipped" in the app picker "Status"` / `Then the app picker "Status" should show "Shipped"` | A picker (select) by its label |
| `Then the app table should show 3 rows` | The rows of the table |
| `Then the app table should show a row with "Beta Foods"` / `should not show` | A row by a cell's text |
| `Then the app table column "Customer" should read "Alpha Books, Beta Foods, Gamma Tools"` | A column, top to bottom |
| `Then the app should show the dialog "Order details"` / `should not show` / `When I close the app dialog` | A dialog (modal) by its title or text |
| `When I go to the app page "About"` / `When I open the app page at "/manage"` / `Then the app page "/about" should be open` | The app's navigation, and a page by its address |
| `Then the app navigation should offer "Manage"` / `should not offer` | The pages of the roles the account has |
| `When I open the apps portal` / `Then the apps portal should list "Orders"` / `When I open the app "Orders" from the portal` | The portal of the published apps an account may use |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The invitation is
  tested through its refusal only, and nothing is sent.
- **What a scenario makes, it removes**, at its end and even when it fails: name its apps "Webship test ...".
- **A suite never creates a workspace**: the free plan holds one workspace, "Webship Orders"; a scenario that builds
  creates an app in it.
- **The manager is an Admin**: the clean-up uses the site's API with its account, never a step.
- **The test app is read, never changed**: a scenario that builds creates an app of its own. Publishing the workspace
  publishes the test app as it is.

## What the site does that a suite meets

- The free plan holds one workspace; a second is refused ("Usage limit exceeded: 'apps'").
- The site allows 10 sign-ins per address in 15 minutes, and a suite signs in many times from one address (the
  project's web server): the test site raises that limit (`LOGIN_IP_LOCKOUT_LIMIT`). An account is still locked after
  5 failed sign-ins: the refusal scenarios use an address that is no account's.
- An account keeps 3 sessions at most; a fourth sign-in ends the oldest. The pack signs in again when a kept session
  has ended.
- A refused sign-in is a notification that stays until it is closed, and it covers what is under it: the pack closes
  it.
- Publishing copies the screens of the workspace, not its data: the rows of a table are made on the published side
  too.
- A visitor's browser logs a refusal (403 of `/api/global/self` and of the site's icon), an App user's browser one of
  the users table (403 of `/api/tables/ta_users`), and a refused sign-in is a 403: `cucumber.js` leaves these out.
- An App user who opens a page of the Admin role by its address is sent to the app's home page.
- The image bundles an AI gateway; the test site leaves it off (it is not needed, and its first start loops on a
  migration error in v4.5.0).

## Test users

| Handle | Role | Used for |
| --- | --- | --- |
| `administrator` | the site's first account; an Admin of the organisation | the people, the settings, and the clean-up through the site's API |
| `creator` | a Creator, Creator of the workspace "Webship Orders" | the workspace home, the editor, creating, setting live and publishing apps |
| `appuser` | an App user, the Basic role of "Webship Orders" | the published app, the apps portal, and what an App user may not open |

## The test site

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project (`generic`, no
database of its own):

1. the official single image `budibase/budibase` v4.5.0 as a service of the project, capped at 3 GB, its data in a
   volume of the project, its keys made once per build and kept in the project, the AI gateway left off and the
   sign-in limit per address raised;
2. the project's web server passes every request on to it (`.ddev/nginx_full/nginx-site.conf`), with the upgrade its
   live connections need;
3. through the site's own API, by the site script ([`site/budibase-site.py`](site/budibase-site.py)): the first
   account (the administrator), the workspace "Webship Orders" with its table "Orders" (three rows, readable by the
   Basic role) and its app "Orders", published, and the accounts `creator` and `appuser` in their roles.

The test app "Orders" is the pack's own: a page "Home" with a heading, a form (a field "Customer name", a picker
"Status", a button "Say hello" whose notification is bound to the field, a text bound to the picker), a button "Open
details" (a dialog) and the table of orders; a page "About"; and a page "Manage" of the Admin role.

The site script reads the password on stdin, never on a command line. `COUNTS_ONLY=1` prints what the site holds
(workspaces, users, the apps of "Webship Orders", the rows of its table); `ACCOUNTS_ONLY=1` puts the accounts and the
test app back; `TIDY_ONLY=1` removes what a stopped run may leave; `REMOVE_ONLY=1` deletes the project and its volume.

## Learned from the platform's own tests

The platform's current repository has no browser suite; its earlier Cypress suite (`packages/builder/cypress` of
Budibase/budibase at v2.0.0, GPL-3.0) gave these flows: creating an app, adding a screen, adding components and setting
their properties, publishing an app and reading its status, the sign-in and the management of users. The pack's code is
its own, and every flow was checked on v4.5.0 in a browser first.

## The assertions that must fail

[`tests/must-fail/assertions.feature`](tests/must-fail/assertions.feature) asserts what the site is not (an access a
person does not have, an app the home does not list, a notification the app did not show, a column in another order, a
setting a component has not …). `npm run test:must-fail` runs them and checks that each one fails with its message and
a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the Budibase mark from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), in the brand colour
`#000000` Simple Icons gives. Budibase and its logo are trademarks of their owner; the logo is shown only to name the
software the pack tests, and is not covered by the pack's licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).
