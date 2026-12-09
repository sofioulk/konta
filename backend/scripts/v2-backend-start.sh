#!/bin/sh
set -eu

# Install only the lockfile-resolved packages in the isolated vendor volume.
composer install --no-interaction --prefer-dist --no-progress
php /var/www/html/scripts/v2-preflight.php
# The committed startup script may be copied with Windows CRLF line endings.
sed 's/\r$//' /usr/local/bin/konta-start > /tmp/konta-start-v2
export KONTA_DEPENDENCIES_READY=1
exec sh /tmp/konta-start-v2
