#!/bin/sh
set -eu

# Optional test stack only: verify the isolated target, then serve without preparation.
php /var/www/html/scripts/v2-preflight.php
exec php /var/www/html/artisan serve --host=0.0.0.0 --port=8000 --no-reload
