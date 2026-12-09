#!/bin/sh
set -eu
# Only an empty production database runs this bootstrap. No passwords in arguments or logs.
: "${DOELYS_API_DB_PASSWORD:?Set a unique API database password}"
: "${DOELYS_WORKER_DB_PASSWORD:?Set a unique worker database password}"
: "${DOELYS_OWNER_DB_PASSWORD:?Set a unique migration owner password}"
for value in "$POSTGRES_PASSWORD" "$DOELYS_OWNER_DB_PASSWORD" "$DOELYS_API_DB_PASSWORD" "$DOELYS_WORKER_DB_PASSWORD"; do
    case "$value" in REPLACE*|'') echo 'Replace all database password placeholders' >&2; exit 1 ;; esac
    [ "${#value}" -ge 32 ] || { echo 'Database passwords require at least 32 characters' >&2; exit 1; }
done
[ "$DOELYS_API_DB_PASSWORD" != "$DOELYS_WORKER_DB_PASSWORD" ] &&
    [ "$DOELYS_OWNER_DB_PASSWORD" != "$DOELYS_API_DB_PASSWORD" ] &&
    [ "$DOELYS_OWNER_DB_PASSWORD" != "$DOELYS_WORKER_DB_PASSWORD" ] &&
    [ "$POSTGRES_PASSWORD" != "$DOELYS_OWNER_DB_PASSWORD" ] &&
    [ "$POSTGRES_PASSWORD" != "$DOELYS_API_DB_PASSWORD" ] &&
    [ "$POSTGRES_PASSWORD" != "$DOELYS_WORKER_DB_PASSWORD" ] ||
    { echo 'Database roles require distinct passwords' >&2; exit 1; }
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv owner_password DOELYS_OWNER_DB_PASSWORD
\getenv api_password DOELYS_API_DB_PASSWORD
\getenv worker_password DOELYS_WORKER_DB_PASSWORD
\getenv database POSTGRES_DB
CREATE ROLE doelys_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'owner_password';
CREATE ROLE doelys_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'api_password';
CREATE ROLE doelys_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'worker_password';
REVOKE ALL ON DATABASE :"database" FROM PUBLIC;
ALTER DATABASE :"database" OWNER TO doelys_owner;
ALTER SCHEMA public OWNER TO doelys_owner;
GRANT CONNECT ON DATABASE :"database" TO doelys_api, doelys_worker;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO doelys_api, doelys_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE doelys_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO doelys_api, doelys_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE doelys_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO doelys_api, doelys_worker;
SQL
