#!/usr/bin/env bash
# Builds the site the suite runs against, in a DDEV project: the low-code platform's open-source self-hosted release
# from its official single image (its builder, apps and worker services with the document database, cache and object
# store it bundles) as a service of the project, behind the project's web server:
#
#   - https://<project>.ddev.site/builder                    the builder: sign in, the workspaces, users, the editor
#   - https://<project>.ddev.site/app/webship-orders          the test app "Webship Orders", published
#
# The site keeps its data in a volume of the project (removed with it by this script's REMOVE_ONLY=1). The service is
# capped at SITE_MEMORY.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                                          (default budibasesteps)
#   SITE_DIR          the project folder                                             (default a new temporary folder)
#   BUDIBASE_VERSION  the release of the official image, a tag such as v4.5.0       (default v4.5.0)
#   ACCOUNT_PASSWORD  the password of the accounts below                            (default dD.123123ddd)
#   SITE_MEMORY       the memory cap of the site's container                        (default 3g)
#   ACCOUNTS_ONLY     1: build nothing, put the accounts and the test app of the site in SITE_DIR back
#   COUNTS_ONLY       1: build nothing, print what the site of SITE_DIR holds (workspaces, users)
#   TIDY_ONLY         1: build nothing, remove what a stopped run of the suite may leave (workspaces named
#                     "Webship test ...")
#   REMOVE_ONLY       1: build nothing, delete the project of SITE_DIR with its containers and the site's volume
#   START_LOCK        a lock file to hold (flock) around the start of the project, on a machine where other builds
#                     start projects too                                             (default none)
#
# The accounts are configuration: this script makes them through the site's own API, and cucumber.js names them; the
# features never create or delete one. Each signs in with its email address.
#   administrator@example.com  the first account, an Admin of the tenant
#   creator@example.com        a Creator (builds and publishes the workspaces it is given), Creator of "Webship Orders"
#   appuser@example.com        an App user, a Basic user of the app "Webship Orders"
#
# No hosted service, no account anywhere, no licence key: the free self-hosted release only, its telemetry off.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-budibasesteps}"
BUDIBASE_VERSION="${BUDIBASE_VERSION:-v4.5.0}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
SITE_MEMORY="${SITE_MEMORY:-3g}"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
PACK_SITE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../site" && pwd)"
HOST="${PROJECT_NAME}.ddev.site"
APP_URL="https://${HOST}"
VOLUME="${PROJECT_NAME}-budibase-data"

case "$BUDIBASE_VERSION" in v[0-9]*.[0-9]*.[0-9]*) ;; *) echo "BUDIBASE_VERSION is an image tag such as v4.5.0, not ${BUDIBASE_VERSION}." >&2; exit 1 ;; esac

# The site's own API, through the project's address; the password on standard input.
site_api() {
  printf '%s\n' "$ACCOUNT_PASSWORD" | python3 "${PACK_SITE}/budibase-site.py" "$1" "$APP_URL"
}

# Wait until the site answers its health check (its services up), from inside the web container.
wait_for_site() {
  local attempt
  for attempt in $(seq 1 200); do
    if ddev exec "curl -fsS -o /dev/null http://budibase:80/api/system/environment" < /dev/null > /dev/null 2>&1 \
      && ddev exec "curl -fsS -o /dev/null http://budibase:80/builder/" < /dev/null > /dev/null 2>&1; then
      return 0
    fi
    sleep 3
  done
  echo "The site did not come up; the end of its log:" >&2
  ddev logs -s budibase --tail 80 < /dev/null >&2 || true
  return 1
}

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  site_api counts
  exit 0
fi

if [ "${TIDY_ONLY:-}" = "1" ]; then
  site_api tidy
  exit 0
fi

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  site_api accounts
  exit 0
fi

remove_project() {
  if ddev describe "$PROJECT_NAME" > /dev/null 2>&1; then
    ddev delete -Oy "$PROJECT_NAME" < /dev/null
  fi
  if docker volume inspect "$VOLUME" > /dev/null 2>&1; then
    docker volume rm "$VOLUME" > /dev/null
  fi
}

if [ "${REMOVE_ONLY:-}" = "1" ]; then
  remove_project
  rm -rf .ddev public
  echo "Removed the project ${PROJECT_NAME} and the volume ${VOLUME}."
  exit 0
fi

# A project of this name from an earlier build goes first, with its containers and the site's volume.
remove_project
rm -rf .ddev public

# A generic project whose web server sends every request to the site's container; Node.js 24 for a test suite run in
# the web container. The site keeps its own databases, so the project has none.
mkdir -p public
ddev config --project-type=generic --webserver-type=nginx-fpm --docroot=public --project-name="$PROJECT_NAME" \
  --omit-containers=db --default-container-timeout=600 --nodejs-version=24 < /dev/null

# The keys of the site: made once per build, kept in the project (never in the repository), readable by the owner only.
umask 077
cat > .ddev/budibase.env <<ENVEOF
JWT_SECRET=$(openssl rand -hex 32)
INTERNAL_API_KEY=$(openssl rand -hex 32)
API_ENCRYPTION_KEY=$(openssl rand -hex 32)
MINIO_ACCESS_KEY=$(openssl rand -hex 16)
MINIO_SECRET_KEY=$(openssl rand -hex 32)
COUCHDB_USER=budibase
COUCHDB_PASSWORD=$(openssl rand -hex 24)
REDIS_PASSWORD=$(openssl rand -hex 24)
LITELLM_MASTER_KEY=sk-$(openssl rand -hex 24)
LITELLM_SALT_KEY=sk-$(openssl rand -hex 24)
LITELLM_DB_PASSWORD=$(openssl rand -hex 24)
ENVEOF
umask 022

cat > .ddev/docker-compose.budibase.yaml <<YAMLEOF
## The low-code platform of this project (its self-hosted release ${BUDIBASE_VERSION}, the official single image), as a
## service. The project's web server sends every request to it (.ddev/nginx_full/nginx-site.conf). It keeps its data
## in the volume ${VOLUME}. Written by the build script; build again rather than editing by hand.
services:
  budibase:
    container_name: ddev-\${DDEV_SITENAME}-budibase
    image: budibase/budibase:${BUDIBASE_VERSION}
    restart: "no"
    mem_limit: ${SITE_MEMORY}
    labels:
      com.ddev.site-name: \${DDEV_SITENAME}
      com.ddev.approot: \${DDEV_APPROOT}
    env_file:
      - budibase.env
    environment:
      - BUDIBASE_ACK_EPHEMERAL_DATA=1
      # The AI gateway the image bundles is left off (it is not needed by what the tests do, and its first start
      # loops on a migration error in this release, taking the memory of the service): the image skips it when its
      # own database is not ready at once.
      - LITELLM_DB_READY_TIMEOUT_SECONDS=0
      # A test site signs in many times from one address (the project's web server): the limit of sign-ins per
      # address (10 in 15 minutes by default) is raised; the lockout of an account after failed sign-ins stays.
      - LOGIN_IP_LOCKOUT_LIMIT=100000
      - DISABLE_ACCOUNT_PORTAL=1
      - SELF_HOSTED=1
      - ENABLE_ANALYTICS=false
      - PLATFORM_URL=${APP_URL}
    volumes:
      - ${VOLUME}:/data
    expose:
      - "80"
volumes:
  ${VOLUME}:
    name: ${VOLUME}
    labels:
      com.ddev.site-name: \${DDEV_SITENAME}
YAMLEOF

mkdir -p .ddev/nginx_full
cat > .ddev/nginx_full/nginx-site.conf <<'NGINXEOF'
# The whole site is the platform's container (the budibase service); the web server only passes requests on, with the
# upgrade its live connections (websockets) need. Written by the build script of the step pack.
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}
server {
    listen 80 default_server;
    listen 443 ssl default_server;
    ssl_certificate /etc/ssl/certs/master.crt;
    ssl_certificate_key /etc/ssl/certs/master.key;
    client_max_body_size 150m;
    # The container tool's own health check of the web server (/phpstatus, /ping).
    include /etc/nginx/monitoring.conf;
    location / {
        proxy_pass http://budibase:80;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 300s;
        proxy_buffering off;
    }
}
NGINXEOF

if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
echo "Waiting for the site (${BUDIBASE_VERSION}): it starts its databases and services on the first start."
wait_for_site

echo "Making the first account, the accounts and the test app through the site's own API."
site_api setup
site_api accounts

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$APP_URL" >> "$GITHUB_ENV"
fi
echo "Built the low-code platform ${BUDIBASE_VERSION} at ${APP_URL}"
