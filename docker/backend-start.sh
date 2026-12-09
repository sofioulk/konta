#!/bin/sh
set -eu

if [ ! -f vendor/autoload.php ]; then
    echo 'Missing Composer dependencies; install from the lockfile explicitly before starting KONTA.' >&2
    exit 1
fi

exec php artisan serve --host=0.0.0.0 --port=8000 --no-reload
