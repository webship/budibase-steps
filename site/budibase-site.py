#!/usr/bin/env python3
"""The accounts, the test app and the counts of a test site, through the site's own API.

Usage:
  budibase-site.py setup <site address> < password      the first account of a new site (an Admin of the tenant)
  budibase-site.py accounts <site address> < password   make (or put back) the accounts below, each in its role, and the
                                                        test workspace "Webship Orders" (its table, screens and app,
                                                        published at /app/webship-orders), with the accounts' access
  budibase-site.py cancel <site address> < password     remove the accounts creator and appuser again
  budibase-site.py counts <site address> < password     what the site holds, one line each (a run of the suite must
                                                        leave it as it found it)
  budibase-site.py tidy <site address> < password       remove what a stopped run may leave: the workspaces and the
                                                        apps of "Webship Orders" named "Webship test ..."

The password, read on standard input, is the one of every account here. It is never put on a command line or in a file.

The site keeps its session in a cookie (budibase:auth): POST /api/global/auth/default/login signs in, and every later
request carries the cookie, the way the site's own client does; a request about one workspace carries its id in the
x-budibase-app-id header.

The accounts (each signs in with its email address):
  administrator@example.com  the first account, an Admin of the tenant
  creator@example.com        a Creator, Creator of the workspace "Webship Orders"
  appuser@example.com        an App user, a Basic user of the workspace "Webship Orders"

No address but the site's, no account anywhere else. Only the Python standard library.
"""
import http.cookiejar
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ADMIN = {'email': 'administrator@example.com', 'firstName': 'Site', 'lastName': 'Administrator'}
MEMBERS = [
    {'email': 'creator@example.com', 'firstName': 'App', 'lastName': 'Creator', 'role': 'creator'},
    {'email': 'appuser@example.com', 'firstName': 'App', 'lastName': 'User', 'role': 'appuser'},
]
WORKSPACE = 'Webship Orders'
WORKSPACE_URL = '/webship-orders'
APP = 'Orders'
APP_URL = '/orders'
TABLE = 'Orders'
ROWS = [
    {'Customer': 'Alpha Books', 'Status': 'New', 'Total': 45},
    {'Customer': 'Beta Foods', 'Status': 'Shipped', 'Total': 120},
    {'Customer': 'Gamma Tools', 'Status': 'New', 'Total': 80},
]
TEST_PREFIX = 'Webship test'


def context_for(base):
    context = ssl.create_default_context()
    host = urllib.parse.urlparse(base).hostname or ''
    if host.endswith('.ddev.site') or host in ('localhost', '127.0.0.1'):
        # The local container tool's own certificate authority: the machine may not trust it.
        context = ssl._create_unverified_context()
    return context


class Site:
    def __init__(self, base):
        self.base = base.rstrip('/')
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar),
                                                  urllib.request.HTTPSHandler(context=context_for(self.base)))
        self.csrf = ''

    def api(self, method, path, body=None, ok=(200, 201), app_id=None, form=None):
        headers = {'Accept': 'application/json', 'Origin': self.base, 'x-budibase-client': 'builder'}
        if self.csrf:
            headers['x-csrf-token'] = self.csrf
        if app_id:
            headers['x-budibase-app-id'] = app_id
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers['Content-Type'] = 'application/json'
        if form is not None:
            # A multipart form of text fields, the way the site's own client sends a new workspace.
            boundary = 'webship' + os.urandom(8).hex()
            parts = []
            for key, value in form.items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n')
            parts.append(f'--{boundary}--\r\n')
            data = ''.join(parts).encode()
            headers['Content-Type'] = f'multipart/form-data; boundary={boundary}'
        request = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        # The site may still be starting: a server error or a refused connection is tried again, for a minute.
        status, text = 0, b''
        for attempt in range(30):
            try:
                with self.opener.open(request) as response:
                    text = response.read()
                    status = response.status
                break
            except urllib.error.HTTPError as error:
                text, status = error.read(), error.code
                if status < 500 or attempt == 29:
                    break
            except urllib.error.URLError:
                if attempt == 29:
                    raise
            time.sleep(2)
        if status not in ok:
            raise SystemExit(f'{method} {path} answered {status}: {text[:300]!r}')
        try:
            return json.loads(text) if text else None
        except ValueError:
            return None

    def login(self, email, password):
        out = self.api('POST', '/api/global/auth/default/login', {'username': email, 'password': password})
        # Every later write carries the session's token against cross-site requests, as the site's client does.
        self.csrf = (self.api('GET', '/api/global/self') or {}).get('csrfToken', '')
        return out

    def workspaces(self):
        # The development side of each workspace: [{appId (app_dev_...), name, url, status}].
        out = self.api('GET', '/api/applications?status=all') or []
        return [w for w in out if str(w.get('appId', '')).startswith('app_dev_')]

    def users(self):
        out = self.api('GET', '/api/global/users') or []
        return out if isinstance(out, list) else out.get('data', [])


def read_password():
    password = sys.stdin.readline().rstrip('\n')
    if not password:
        raise SystemExit('The password is read on standard input.')
    return password


def setup(site, password):
    # The first account of a new site; a second call answers that an admin exists already, which is fine.
    out = site.api('POST', '/api/global/users/init',
                   {'email': ADMIN['email'], 'password': password, 'tenantId': 'default',
                    'givenName': ADMIN['firstName'], 'familyName': ADMIN['lastName']}, ok=(200, 201, 400, 403))
    site.login(ADMIN['email'], password)
    print(f'The first account {ADMIN["email"]} signs in.')
    return out


def prod_id(dev_id):
    return dev_id.replace('app_dev_', 'app_', 1)


def component(kind, cid, name, **settings):
    out = {'_id': cid, '_component': f'@budibase/standard-components/{kind}', '_instanceName': name,
           '_styles': {'normal': {}, 'hover': {}, 'active': {}, 'selected': {}}}
    out.update(settings)
    return out


def container(cid, name, children):
    return component('container', cid, name, _children=children, layout='flex', direction='column', hAlign='stretch',
                     vAlign='top', size='grow', gap='M')


def screens_of(table_id, app_id):
    """The screens of the test app: Home (a form, a greeting, the table of orders, a dialog), About, and Manage (for
    the Admin role only)."""
    form = 'cwebshipform'
    modal = 'cwebshipmodal'
    home = container('cwebshiphome', 'Home screen', [
        component('heading', 'cwebshipheading', 'Title', text='Webship Orders', size='M'),
        component('form', form, 'Order form', actionType='Create', dataSource={'name': 'Custom', 'label': 'Custom'},
                  size='spectrum--medium', _children=[
                      component('stringfield', 'cwebshipcustomer', 'Customer name', field='customer',
                                label='Customer name', placeholder='Who is the customer?'),
                      component('optionsfield', 'cwebshipstatus', 'Status', field='status', label='Status',
                                placeholder='Choose a status', optionsSource='custom',
                                customOptions=[{'label': 'New', 'value': 'New'}, {'label': 'Shipped', 'value': 'Shipped'}]),
                      component('button', 'cwebshiphello', 'Say hello', text='Say hello', type='cta', size='M',
                                onClick=[{'##eventHandlerType': 'Show Notification', 'id': 'webshiphello',
                                          'parameters': {'type': 'success', 'autoDismiss': True,
                                                         'message': 'Hello {{ [%s].[customer] }}' % form}}]),
                      component('textv2', 'cwebshipchosen', 'Chosen status',
                                text='Status chosen: {{ [%s].[status] }}' % form),
                  ]),
        component('button', 'cwebshipdetails', 'Open details', text='Open details', type='secondary', size='M',
                  onClick=[{'##eventHandlerType': 'Open Modal', 'id': 'webshipdetails', 'parameters': {'id': modal}}]),
        component('modal', modal, 'Details', size='small', _children=[
            component('heading', 'cwebshipmodalheading', 'Details title', text='Order details', size='S'),
            component('textv2', 'cwebshipmodaltext', 'Details text', text='Orders ship within two days.'),
        ]),
        component('gridblock', 'cwebshiptable', 'Orders table',
                  table={'label': TABLE, 'tableId': table_id, 'type': 'table', 'resourceId': table_id},
                  initialSortColumn='Customer', initialSortOrder='Ascending', allowAddRows=False,
                  allowEditRows=False, allowDeleteRows=False, allowRowSelection=False),
    ])
    about = container('cwebshipabout', 'About screen', [
        component('heading', 'cwebshipaboutheading', 'About title', text='About Webship Orders', size='M'),
        component('textv2', 'cwebshipabouttext', 'About text', text='A test app of the step pack.'),
    ])
    manage = container('cwebshipmanage', 'Manage screen', [
        component('heading', 'cwebshipmanageheading', 'Manage title', text='Manage orders', size='M'),
    ])
    return [('/', 'BASIC', home, True), ('/about', 'BASIC', about, False), ('/manage', 'ADMIN', manage, False)]


def find_workspace(site, name):
    for ws in site.workspaces():
        if ws.get('name') == name:
            return ws
    return None


def build_test_app(site):
    """The workspace "Webship Orders", its table "Orders" with three rows, its app "Orders" and its screens, published.
    Made once: a workspace that is there already is kept as it is."""
    ws = find_workspace(site, WORKSPACE)
    if ws:
        return ws['appId']
    out = site.api('POST', '/api/applications', form={'name': WORKSPACE, 'url': WORKSPACE_URL})
    dev = out.get('appId') or out.get('instance', {}).get('_id')
    table = site.api('POST', '/api/tables', {
        'name': TABLE, 'type': 'table', 'sourceId': 'bb_internal', 'sourceType': 'internal', 'primaryDisplay': 'Customer',
        'schema': {
            'Customer': {'name': 'Customer', 'type': 'string', 'constraints': {'type': 'string', 'presence': True}},
            'Status': {'name': 'Status', 'type': 'options', 'constraints': {'type': 'string', 'inclusion': ['New', 'Shipped']}},
            'Total': {'name': 'Total', 'type': 'number', 'constraints': {'type': 'number'}},
        }}, app_id=dev)
    for row in ROWS:
        site.api('POST', f'/api/{table["_id"]}/rows', dict(row, tableId=table['_id']), app_id=dev)
    # A Basic user (an App user) may read the orders; only an Admin may change them.
    site.api('POST', f'/api/permission/BASIC/{table["_id"]}/read', {}, app_id=dev)
    app = site.api('POST', '/api/workspaceApp', {'name': APP, 'url': APP_URL, 'disabled': False}, app_id=dev)
    app = app.get('workspaceApp', app)
    nav = dict(app.get('navigation') or {})
    nav.update({'navigation': 'Top', 'title': WORKSPACE, 'links': [
        {'id': 'webshiphome', 'text': 'Home', 'url': '/', 'type': 'link', 'roleId': 'BASIC'},
        {'id': 'webshipabout', 'text': 'About', 'url': '/about', 'type': 'link', 'roleId': 'BASIC'},
        {'id': 'webshipmanage', 'text': 'Manage', 'url': '/manage', 'type': 'link', 'roleId': 'ADMIN'},
    ]})
    keep = {k: app[k] for k in ('_id', '_rev', 'name', 'url', 'customTheme') if k in app}
    site.api('PUT', f'/api/workspaceApp/{app["_id"]}', dict(keep, navigation=nav, disabled=False), app_id=dev)
    for route, role, props, home in screens_of(table['_id'], dev):
        site.api('POST', '/api/screens', {
            'showNavigation': True, 'width': 'Large', 'props': props, 'name': 'screen-id',
            'routing': {'route': route, 'roleId': role, 'homeScreen': home}, 'workspaceAppId': app['_id'],
        }, app_id=dev)
    site.api('POST', f'/api/applications/{dev}/publish', {}, app_id=dev)
    # The published workspace keeps data of its own: the rows go into it too.
    for row in ROWS:
        site.api('POST', f'/api/{table["_id"]}/rows', dict(row, tableId=table['_id']), app_id=prod_id(dev))
    print(f'The test workspace "{WORKSPACE}" with its app "{APP}" is published at /app{WORKSPACE_URL}{APP_URL}.')
    return dev


def accounts(site, password):
    site.login(ADMIN['email'], password)
    dev = build_test_app(site)
    prod = prod_id(dev)
    known = {u.get('email'): u for u in site.users()}
    for member in MEMBERS:
        if member['role'] == 'creator':
            access = {'builder': {'creator': True, 'apps': [prod]}, 'admin': {'global': False}, 'roles': {prod: 'CREATOR'}}
        else:
            access = {'builder': {'global': False, 'creator': False, 'apps': []}, 'admin': {'global': False}, 'roles': {prod: 'BASIC'}}
        user = known.get(member['email'])
        body = {'email': member['email'], 'password': password, 'firstName': member['firstName'],
                'lastName': member['lastName'], 'forceResetPassword': False, **access}
        if user:
            full = site.api('GET', f'/api/global/users/{user["_id"]}')
            body = dict(full, **body)
            body.pop('roles', None)
            body['roles'] = access['roles']
        site.api('POST', '/api/global/users', body)
        print(f'The account {member["email"]} is there ({member["role"]}).')


def cancel(site, password):
    site.login(ADMIN['email'], password)
    emails = {m['email'] for m in MEMBERS}
    for user in site.users():
        if user.get('email') in emails:
            site.api('DELETE', f'/api/global/users/{user["_id"]}')
            print(f'Removed the account {user["email"]}.')


def counts(site, password):
    site.login(ADMIN['email'], password)
    spaces = site.workspaces()
    print(f'workspaces: {len(spaces)} ({", ".join(sorted(w["name"] for w in spaces))})')
    print(f'users: {len(site.users())}')
    ws = find_workspace(site, WORKSPACE)
    if ws:
        apps = site.api('GET', '/api/workspaceApp', app_id=ws['appId']) or {}
        apps = apps.get('workspaceApps', apps if isinstance(apps, list) else [])
        print(f'apps of {WORKSPACE}: {len(apps)} ({", ".join(sorted(a["name"] for a in apps))})')
        tables = [t for t in (site.api('GET', '/api/tables', app_id=ws['appId']) or []) if t.get('name') == TABLE]
        if tables:
            for side, app_id in (('in the builder', ws['appId']), ('published', prod_id(ws['appId']))):
                rows = site.api('POST', f'/api/{tables[0]["_id"]}/search', {'query': {}, 'paginate': False}, app_id=app_id) or {}
                print(f'rows of {TABLE} ({side}): {len(rows.get("rows", []))}')


def tidy(site, password):
    site.login(ADMIN['email'], password)
    for ws in site.workspaces():
        if str(ws.get('name', '')).startswith(TEST_PREFIX):
            site.api('DELETE', f'/api/applications/{ws["appId"]}', app_id=ws['appId'])
            print(f'Removed the workspace {ws["name"]}.')
    ws = find_workspace(site, WORKSPACE)
    if ws:
        apps = site.api('GET', '/api/workspaceApp', app_id=ws['appId']) or {}
        for app in apps.get('workspaceApps', []):
            if str(app.get('name', '')).startswith(TEST_PREFIX):
                site.api('DELETE', f'/api/workspaceApp/{app["_id"]}/{app["_rev"]}', app_id=ws['appId'], ok=(200, 204))
                print(f'Removed the app {app["name"]}.')


def main():
    if len(sys.argv) != 3 or sys.argv[1] not in ('setup', 'accounts', 'cancel', 'counts', 'tidy'):
        raise SystemExit(__doc__)
    command, base = sys.argv[1], sys.argv[2]
    password = read_password()
    site = Site(base)
    {'setup': setup, 'accounts': accounts, 'cancel': cancel, 'counts': counts, 'tidy': tidy}[command](site, password)


if __name__ == '__main__':
    main()
