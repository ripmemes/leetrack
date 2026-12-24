#!/bin/sh
# Builds the frontend here and copies it and the backend to the server.
#   deploy/update.sh user@server
# Then run the commands under "Update" in deploy/README.md on the server.
set -eu

[ $# -eq 1 ] || { echo "Usage: $0 user@server" >&2; exit 1; }
cd "$(dirname "$0")/.."

npm run build
find build -type f \( -name '*.js' -o -name '*.css' -o -name '*.wasm' -o -name '*.json' -o -name '*.ttf' -o -name '*.html' \) -exec gzip -kf9 {} +

# Only what the server needs. .env, the database and local leftovers are never copied.
rsync -az --delete --relative \
    --exclude __pycache__ --exclude instance --exclude 'test_*' --exclude conftest.py \
    --exclude 'ex_WTForm*' --exclude client.py --exclude config.py \
    build src/backend deploy requirements.txt .env.template "$1:/opt/leetrack/"
