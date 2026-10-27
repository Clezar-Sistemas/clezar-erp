#!/bin/sh
# Roda uma única vez, na criação do volume. POSTGRES_USER é o dono do schema (migrations);
# a aplicação usa o papel clezar_app, que não é superusuário e não ignora RLS.
set -e
psql -v ON_ERROR_STOP=1 -v senha="$APP_DB_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE clezar_app LOGIN PASSWORD :'senha' NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO clezar_app;
ALTER DEFAULT PRIVILEGES FOR ROLE CURRENT_USER IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clezar_app;
SQL
