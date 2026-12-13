#!/usr/bin/env bash
# Launch the Sculta MCP server, installing Node dependencies on first use.
# stdout must stay clean for JSON-RPC, so install output goes to stderr.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -x node_modules/.bin/sculta-mcp ]; then
  echo "Installing Node dependencies (first run)…" >&2
  npm install --no-fund --no-audit >&2
fi

exec node_modules/.bin/sculta-mcp "$@"
