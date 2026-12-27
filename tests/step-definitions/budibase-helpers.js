'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions, only two hooks. Before a scenario it sets up what the steps note;
// after it, it removes what the scenario made on the site: the apps it created. It holds what the steps share, and what
// a project can require for steps of its own: the settings (worldParameters), the users registry, logging in with a
// session kept per account, the waits on the site's own signals, its API (for the clean-up and for reading only), and
// the masking of every secret.
//
// The site is a single-page application. Its builder lives under /builder, a published app under /app/<workspace
// url>/<app url> with its pages after a hash (#/about). It talks to its API (/api/...) with fetch requests and keeps
// the session in a cookie (budibase:auth); a write carries the session's x-csrf-token, and a request about a workspace
// its id in x-budibase-app-id. The editor saves each change of a screen by itself (a POST of /api/screens), and the
// workspace is published with a POST of /api/applications/<id>/publish. A published app draws its components after
// the page has loaded and evaluates their bindings ({{ ... }}) in the browser, so a text shows its value a moment
// later, and a notification shows for a few seconds only. A step waits for the page's load, for the requests to come
// back (webship-js's settle), and for those signals, never on the clock.

const { Before, After } = require('@cucumber/cucumber');
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text is masked.
let current = null;

// The budgets of the waits (milliseconds): each is a ceiling, not a pause, and each is webship-js's configured length
// (waitBudget: WEBSHIP_WAIT_<KIND>, then worldParameters.timeouts.<kind> of cucumber.js), read for the scenario that
// runs now, and kept within webship-js's step timeout (45 s). `lookup`: something that is on the page or soon gone
// (a "not" check, a settle, a toast's close button); `element`: something the page shows (the step length);
// `request`: an answer of the site's API, and `page`: a page that loads (the page length).
const WAIT = {
  get lookup() { return webship.waitBudget(current, 'lookup'); },
  get element() { return webship.waitBudget(current, 'step'); },
  get request() { return webship.waitBudget(current, 'page'); },
  get page() { return webship.waitBudget(current, 'page'); },
};

// The sessions of the accounts, by handle, for the run: an account goes through the login form once, and its
// session's cookies are put back after that. The site keeps three sessions per account at most.
const sessions = new Map();

// The site's API, signed in as the manager, through a request client of its own (its cookies are its own: the
// browser's session is never touched by the clean-up), and the token its writes carry.
let apiClient = null;
let apiToken = '';

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** webship-js's friendly error (a mistake in the feature or the configuration), its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** Every secret taken out of a text: the passwords of the registry and of the steps. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  for (const s of (world && world.bbSecrets) || []) if (s && s.length >= 6) out = out.split(s).join('…');
  return out;
}

/** The site's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const address = (world.parameters && world.parameters.launchUrl) || '';
  if (!address) throw friendly({ message: 'No launch URL is set, so the site has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(address).replace(/\/+$/, '');
}

/** An address of the site: a path (with a leading slash) on the launch URL. */
function url(world, path) {
  return `${base(world)}${path && path.startsWith('/') ? path : `/${path || ''}`}`;
}

/**
 * The settings of the pack in worldParameters: `manager`, the handle of the users registry whose account removes what
 * a scenario made ("administrator" by default; an Admin), and `workspace`, the workspace of the test app ("Webship
 * Orders").
 */
function settings(world) {
  const p = world.parameters || {};
  return { manager: p.manager || 'administrator', workspace: p.workspace || 'Webship Orders' };
}

/**
 * An account of the users registry (worldParameters.users) by its handle; its password is noted as a secret. An
 * account has `email` (it signs in with it) and `password`.
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const user = users[handle];
  if (!user) {
    throw friendly({ message: `The users registry has no account "${handle}".`, hint: `Add it to worldParameters.users in cucumber.js; it has ${Object.keys(users).map((u) => `"${u}"`).join(', ') || 'none'}.` });
  }
  if (!user.email || !user.password) throw friendly({ message: `The account "${handle}" of the users registry has no email or password.`, hint: 'Give it both in worldParameters.users.' });
  if (!world.bbSecrets.includes(user.password)) world.bbSecrets.push(user.password);
  return user;
}

/**
 * Wait until fn() gives a truthy value within the budget; returns that value, else the last value read. The reading
 * is webship-js's readUntil (its eventually, bounded by the step's time limit); a read that throws counts as "not yet".
 */
async function until(fn, budget = WAIT.element) {
  return webship.readUntil(current, fn, Boolean, budget);
}

/** A text with its white space folded. */
function fold(s) {
  return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
}

/** Whether a text holds another, letter case and white space ignored. */
function holds(haystack, needle) {
  return fold(haystack).toLowerCase().includes(fold(needle).toLowerCase());
}

/** Whether two texts are the same, letter case and white space ignored. */
function same(a, b) {
  return fold(a).toLowerCase() === fold(b).toLowerCase();
}

/** A regular expression that matches a text exactly, white space folded (for Playwright's hasText and name). */
function exactly(text) {
  return new RegExp(`^\\s*${fold(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}\\s*$`, 'i');
}

/** The text an element shows, or '' at once when the page has none (a locator's innerText would wait for it). */
async function textOf(locator) {
  if (!(await locator.count().catch(() => 0))) return '';
  return locator.first().innerText({ timeout: WAIT.lookup }).catch(() => '');
}

/** The text the page shows (document.body.innerText), white space folded. */
async function pageText(page) {
  return fold(await page.evaluate(() => (document.body && document.body.innerText) || '').catch(() => ''));
}

/** Wait until the page has loaded and its requests have come back (webship-js's settle). */
async function settle(page, budget = WAIT.page) {
  await page.waitForLoadState('load', { timeout: budget }).catch(() => {});
  await webship.smartSettle(page, Math.min(budget, WAIT.lookup));
}

/** Open an address of the site and wait until its page has settled; returns the response. */
async function go(page, address) {
  let response = null;
  for (let i = 0; ; i += 1) {
    try {
      response = await page.goto(address, { waitUntil: 'domcontentloaded', timeout: WAIT.page });
      break;
    } catch (e) {
      // A redirect of the site's own (after a login or a logout) cuts the first navigation short.
      if (i >= 2 || !/ERR_ABORTED|interrupted|ERR_NETWORK_CHANGED/i.test(e.message)) throw e;
    }
  }
  await settle(page);
  return response;
}

/**
 * Click something and wait for the response of the request it sends (a request whose method and address match), then
 * for the page to settle. Returns the response, or null when no such request went out within the budget.
 */
async function clickAndAwait(page, locator, match, budget = WAIT.request, options = {}) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => match(r.request().method(), r.url()), { timeout: budget }).catch(() => null),
    locator.click(options),
  ]);
  await settle(page);
  return response;
}

/** The hostname of the site, for its cookies. */
function host(world) {
  return new URL(base(world)).hostname;
}

/** The cookies of the site in the browser. */
async function siteCookies(world) {
  const h = host(world);
  return (await world.page.context().cookies()).filter((c) => h.endsWith(c.domain.replace(/^\./, '')));
}

/** Forget the browser's session on the site: a visitor. */
async function dropSession(world) {
  const context = world.page.context();
  // The address a visitor is sent back to after signing in is no part of the session: it is kept.
  const keep = (await context.cookies().catch(() => [])).filter((c) => c.name === 'budibase:returnurl');
  await context.clearCookies({ domain: host(world) }).catch(async () => {
    const others = (await context.cookies()).filter((c) => !host(world).endsWith(c.domain.replace(/^\./, '')));
    await context.clearCookies();
    if (others.length) await context.addCookies(others);
  });
  if (keep.length) await context.addCookies(keep).catch(() => {});
  world.bbSignedIn = '';
}

/** What the site knows of the browser's session (asked from its API, with the browser's cookies), or null. */
async function session(world) {
  const r = await world.page.context().request.get(url(world, '/api/global/self'), { failOnStatusCode: false, headers: { Accept: 'application/json' } }).catch(() => null);
  if (!r || r.status() !== 200) return null;
  return (await r.json().catch(() => null)) || null;
}

/** The account the site knows this browser's session as (its email address), or ''. */
async function currentUser(world) {
  const me = await session(world);
  return (me && me.email) || '';
}

/** The sign-in form on the page: its fields and its button. The fields' labels are not tied to them. */
function loginForm(page) {
  return {
    email: page.locator('input[type="text"]').first(),
    password: page.locator('input[type="password"]').first(),
    button: page.getByRole('button', { name: 'Log in to Budibase', exact: true }).or(page.getByRole('button', { name: /^Log in to /i })).first(),
  };
}

/** The messages (toasts) the page showed since it loaded, noted as each one showed: [text]. */
async function notes(page) {
  return page.evaluate(() => (window.bbNotes || []).slice()).catch(() => []);
}

/** The toasts the page shows now: [{ text, kind }]. */
async function toasts(page) {
  return page.locator('.spectrum-Toast').evaluateAll((els) => els.map((e) => ({
    text: (e.innerText || '').replace(/\s+/g, ' ').trim(),
    kind: (String(e.className).match(/spectrum-Toast--(\w+)/) || [])[1] || '',
  }))).catch(() => []);
}

/** Close every toast the page shows (an error toast stays until closed, and covers what is under it). */
async function closeToasts(page) {
  const close = page.locator('.spectrum-Toast [aria-label="x"], .notifications [aria-label="x"]');
  for (let i = 0; i < 5 && (await close.count().catch(() => 0)); i += 1) {
    await close.first().click({ timeout: WAIT.lookup }).catch(() => {});
  }
}

/** The refusal the sign-in form shows (a toast of the warning kind), or ''. */
async function formError(page) {
  const said = [...(await toasts(page)).map((t) => t.text), ...(await notes(page))];
  const m = said.find((t) => /incorrect|invalid|locked|too many|not allowed|disabled|try again/i.test(t));
  return m || '';
}

/** Fill in the sign-in form with an email address and a password, and send it. It asserts nothing. */
async function submitLogin(page, world, email, password) {
  await go(page, url(world, '/builder/auth/login'));
  const form = loginForm(page);
  if (!(await until(() => form.password.isVisible(), WAIT.page))) {
    if (await currentUser(world)) throw failure(page, 'The site shows no sign-in form: the browser is signed in already.', { hint: 'Sign out first ("Given I am not logged in").' });
    throw failure(page, 'The site shows no sign-in form.', { hint: 'Open /builder/auth/login in a browser; its scripts may have failed to load.' });
  }
  await form.email.fill(email);
  await form.password.fill(password);
  const response = await clickAndAwait(page, form.button, (m, u) => m === 'POST' && /\/api\/global\/auth\/[^/]+\/login/.test(u));
  if (response && response.status() < 300) {
    await until(() => !/\/auth\/login/.test(new URL(page.url()).pathname), WAIT.page);
  } else {
    await until(async () => Boolean(await formError(page)), WAIT.element);
  }
  await settle(page);
}

/**
 * Log in with an account of the users registry: the first time in a run through the sign-in form, after that by
 * putting its session back. Either way the site must then know the session as that account's.
 */
async function signInAs(world, handle) {
  const page = world.page;
  const user = resolveUser(world, handle);
  const check = async () => same(await currentUser(world), user.email);
  if (world.bbSignedIn === handle && (await check())) return;
  await dropSession(world);
  const kept = sessions.get(handle);
  if (kept) {
    await page.context().addCookies(kept);
    if (await check()) {
      world.bbSignedIn = handle;
      return;
    }
    sessions.delete(handle);
    await dropSession(world);
  }
  await submitLogin(page, world, user.email, user.password);
  if (!(await until(check, WAIT.element))) {
    const said = await formError(page);
    throw failure(page, `The "${handle}" user could not log in${said ? `: ${said}` : '.'}`, { hint: `Check its email and password in worldParameters.users; the build of the site makes the account "${user.email}".` });
  }
  await closeToasts(page);
  sessions.set(handle, await siteCookies(world));
  world.bbSignedIn = handle;
}

/**
 * The site's API, as the manager (worldParameters.manager), through a request client of its own (its cookies never mix
 * with the browser's). For the clean-up and for reading what the pages do not show; no step makes anything through it.
 */
async function api(world, method, path, body, appId, retried = false) {
  if (!apiClient) {
    const { request } = require('playwright');
    const manager = resolveUser(world, settings(world).manager);
    const client = await request.newContext({ baseURL: base(world), ignoreHTTPSErrors: true, extraHTTPHeaders: { Origin: base(world) } });
    const r = await client.post('/api/global/auth/default/login', { data: { username: manager.email, password: manager.password }, failOnStatusCode: false });
    if (r.status() >= 300) {
      await client.dispose();
      throw failure(world.page, `The manager could not sign in to the site's API (${r.status()}).`, { hint: 'Check the email and password of the manager in worldParameters.users.' });
    }
    const me = await client.get('/api/global/self', { failOnStatusCode: false });
    apiToken = (((await me.json().catch(() => ({}))) || {}).csrfToken) || '';
    apiClient = client;
  }
  const headers = { Accept: 'application/json', 'x-csrf-token': apiToken };
  if (appId) headers['x-budibase-app-id'] = appId;
  const r = await apiClient.fetch(path, { method, data: body, headers, failOnStatusCode: false });
  // The session of the client ends when the site restarts, or when a fourth session of the manager starts: sign in
  // again, once.
  if ((r.status() === 401 || r.status() === 403) && !retried) {
    await apiClient.dispose().catch(() => {});
    apiClient = null;
    return api(world, method, path, body, appId, true);
  }
  const out = await r.json().catch(() => ({}));
  if (r.status() >= 400) throw failure(world.page, `The site's API refused ${method} ${path} (${r.status()}): ${(out && out.message) || ''}`, { hint: 'Read the site\'s log.' });
  return out;
}

/** The workspace of the test app (worldParameters.workspace) as the manager sees it: { appId (dev), prodId, url }. */
async function theWorkspace(world) {
  const name = settings(world).workspace;
  const all = (await api(world, 'GET', '/api/applications?status=all')) || [];
  const ws = all.find((w) => String(w.appId).startsWith('app_dev_') && same(w.name, name));
  if (!ws) {
    const names = [...new Set(all.map((w) => `"${w.name}"`))].join(', ') || 'none';
    throw failure(world.page, `The site has no workspace "${name}"; it has ${names}.`, { hint: 'The build of the site makes the workspace "Webship Orders" with its app "Orders".' });
  }
  return { appId: ws.appId, prodId: ws.appId.replace('app_dev_', 'app_'), url: String(ws.url || '').replace(/^\/+/, '') };
}

/** The apps of the workspace of the test app, as the manager sees them: [{ _id, _rev, name, url, disabled }]. */
async function managerApps(world) {
  const ws = await theWorkspace(world);
  const out = (await api(world, 'GET', '/api/workspaceApp', undefined, ws.appId)) || {};
  return out.workspaceApps || (Array.isArray(out) ? out : []);
}

/** An app of the workspace of the test app by its name, as the manager sees it, or a failure. */
async function findApp(world, name) {
  const apps = await managerApps(world);
  const app = apps.find((a) => same(a.name, name));
  if (!app) {
    throw failure(world.page, `The workspace "${settings(world).workspace}" has no app "${name}"; it has ${apps.map((a) => `"${a.name}"`).join(', ') || 'none'}.`, { hint: 'The build of the site makes the test app "Orders"; a scenario that builds creates an app of its own first.' });
  }
  return app;
}

/** The address of a published app of the workspace of the test app: /app/<workspace url>/<app url>. */
async function appAddress(world, name) {
  const ws = await theWorkspace(world);
  const app = await findApp(world, name);
  return `/app/${ws.url}${app.url || ''}`.replace(/\/+$/, '');
}

/** Open the home of the workspace of the test app in the builder, and wait until it lists its resources. */
async function goHome(page, world) {
  if (!(await currentUser(world))) throw failure(page, 'The site asks to sign in instead of showing the workspace home.', { hint: 'Log in first ("Given I am a logged in user with the "creator" user").' });
  const ws = await theWorkspace(world);
  await go(page, url(world, `/builder/workspace/${ws.appId}/home`));
  const ready = await until(async () => {
    if (/\/auth\/login/.test(page.url())) return 'login';
    if (await page.locator('.table--projects').first().isVisible().catch(() => false)) return 'home';
    return '';
  }, WAIT.page);
  if (ready === 'login') throw failure(page, 'The site asks to sign in instead of showing the workspace home.', { hint: 'Log in first ("Given I am a logged in user with the "creator" user").' });
  if (!ready) throw failure(page, 'The workspace home did not list its resources.', { hint: `Open /builder/workspace/${ws.appId}/home in a browser.` });
  await settle(page);
  await closeToasts(page);
  return ws;
}

/** The resources the workspace home lists (its table of projects, one button row each): [{ name, type, status }]. */
async function homeRows(page) {
  return page.locator('.table--projects .table-body > .row').evaluateAll((rows) => rows.map((r) => {
    const cells = [...r.querySelectorAll(':scope > .cell')].map((c) => (c.innerText || '').replace(/\s+/g, ' ').trim());
    return { name: cells[0] || '', type: cells[1] || '', status: cells[3] || '' };
  })).catch(() => []);
}

/** The editor of an app: wait until it shows its screens and its preview; returns the frame of the preview. */
async function editorReady(page) {
  const ok = await until(async () => /\/design\//.test(page.url())
    && await page.getByText('Screens', { exact: true }).first().isVisible().catch(() => false)
    && await page.locator('iframe').first().isVisible().catch(() => false), WAIT.page);
  if (!ok) throw failure(page, 'The editor did not show its screens and its preview.', { hint: 'Open the app in the editor in a browser; its scripts may have failed to load.' });
  await settle(page);
  await closeToasts(page);
  return page.frameLocator('iframe').first();
}

/** Wait until a published app has drawn its page: 'app', 'login' (it asks to sign in), or 'denied'. */
async function appReady(page) {
  const ready = await until(async () => {
    if (/\/auth\/login/.test(page.url())) return 'login';
    const t = await pageText(page);
    if (/You don.t have permission to use this app/i.test(t)) return 'denied';
    if (await page.locator('.spectrum-Button, [class*="-dom"]').first().isVisible().catch(() => false)) return 'app';
    return '';
  }, WAIT.page);
  if (!ready) throw failure(page, 'The app did not draw its page.', { hint: 'Open the app in a browser; its scripts may have failed to load.' });
  await settle(page);
  return ready;
}

Before(async function () {
  current = this;
  this.bbSecrets = [];
  this.bbSignedIn = '';
  // What the scenario made, removed after it: the apps it created (by name).
  this.bbApps = new Set();
  // The notifications (toasts) the site and a published app show stay a few seconds only: each page notes every one.
  if (this.page && !this.page.bbNotesNoted) {
    this.page.bbNotesNoted = true;
    await this.page.addInitScript(() => {
      window.bbNotes = [];
      const seen = new WeakSet();
      const scan = () => {
        for (const n of document.querySelectorAll('.spectrum-Toast-content, [class*="toast" i] p, [class*="notification" i] p, [class*="banner" i] p, .popover-content > p')) {
          if (seen.has(n)) continue;
          const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
          if (!t) continue;
          seen.add(n);
          window.bbNotes.push(t);
        }
      };
      new MutationObserver(scan).observe(document, { childList: true, subtree: true, characterData: true });
    }).catch(() => {});
  }
});

After(async function () {
  if (!this.page || !this.bbApps.size) return;
  const names = [...this.bbApps];
  const ws = await theWorkspace(this).catch(() => null);
  if (!ws) return;
  for (const app of await managerApps(this).catch(() => [])) {
    if (names.some((n) => same(n, app.name))) await api(this, 'DELETE', `/api/workspaceApp/${app._id}/${app._rev}`, undefined, ws.appId).catch(() => {});
  }
});

module.exports = {
  WAIT, failure, friendly, hide, base, url, settings, resolveUser, until, fold, holds, same, exactly, textOf, pageText,
  settle, go, clickAndAwait, siteCookies, dropSession, session, currentUser, loginForm, notes, toasts, closeToasts,
  formError, submitLogin, signInAs, api, theWorkspace, managerApps, findApp, appAddress, goHome, homeRows, editorReady,
  appReady,
};
