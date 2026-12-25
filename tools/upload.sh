#!/usr/bin/env bash
# Uploads the folder "site" with FTP over TLS. The password never leaves this connection unencrypted.
# Needs: SERVER, LOGIN, LFTP_PASSWORD and FOLDER
set -euo pipefail
big='\.(mp4|webp|woff2|jpg|png)$'
small='(\.(html|css|js|json|svg|xml|txt|htaccess|nojekyll)|CNAME)$'
lftp --env-password -u "$LOGIN" "$SERVER" <<EOF
set cmd:fail-exit yes
set net:max-retries 3
set net:timeout 30
set ftp:ssl-force yes
set ftp:ssl-protect-data yes
set ssl:verify-certificate ${VERIFY:-yes}
cd $FOLDER
mirror -R --ignore-time --no-perms --parallel=3 -x "$small" site .
mirror -R --transfer-all --no-perms --parallel=3 -x "$big" site .
EOF
echo "Uploaded to $FOLDER"
