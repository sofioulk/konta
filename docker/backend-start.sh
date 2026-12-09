#!/bin/sh
set -eu

if [ "${KONTA_DEPENDENCIES_READY:-0}" != "1" ]; then
    composer install --no-interaction --prefer-dist --no-progress
fi
if [ ! -f .env ]; then cp .env.example .env; fi
if ! grep -q '^APP_KEY=.' .env; then php artisan key:generate --force --no-interaction; fi

echo 'Waiting for MySQL...'
until php -r 'try { new PDO("mysql:host=".getenv("DB_HOST").";port=".getenv("DB_PORT").";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); } catch (Throwable $e) { exit(1); }' >/dev/null 2>&1; do
    sleep 2
done

php artisan migrate --force --no-interaction
exec php artisan serve --host=0.0.0.0 --port=8000 --no-reload
