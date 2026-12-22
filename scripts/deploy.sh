#!/bin/sh
# Builds the UI and deploys, retrying when the network drops. Usage: scripts/deploy.sh <environment>
cd "$(dirname "$0")/.." && export PATH="$PWD/node_modules/.bin:$PATH" && npm run build >/dev/null || exit 1
for i in 1 2 3 4; do timeout 400 forge deploy -e "$1" --non-interactive > /tmp/undeclared-deploy.log 2>&1 && break; sleep 4; done
grep -E "Deployed|Error|eligible|scopes" /tmp/undeclared-deploy.log
