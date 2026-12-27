#!/bin/sh
# Клиент PostgreSQL 17 (pg_dump должен быть не старше сервера Supabase).
set -e
sudo apt-get install -y -qq postgresql-common >/dev/null
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
sudo apt-get install -y -qq postgresql-client-17 >/dev/null
echo "/usr/lib/postgresql/17/bin" >> "$GITHUB_PATH"
