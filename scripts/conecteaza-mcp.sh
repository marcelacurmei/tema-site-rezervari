#!/bin/zsh
# Conectează serverul MCP al CRM-ului (de pe Vercel) la Claude Code, pe acest Mac.
# Tokenul se citește din .env.local și nu se afișează. Se salvează doar în setările locale ale lui Claude Code
# (~/.claude.json), nu în proiect și nu pe GitHub.
set -e
cd "$(dirname "$0")/.."
ADRESA="${1:-https://tema-site-rezervari.vercel.app/api/mcp}"
TOKEN=$(grep -E '^MCP_TOKEN=' .env.local | head -1 | cut -d= -f2-)
if [ -z "$TOKEN" ]; then echo "Lipsește MCP_TOKEN în .env.local"; exit 1; fi
export PATH="$HOME/.local/bin:$PATH"
claude mcp remove crm -s local >/dev/null 2>&1 || true
claude mcp add --transport http -s local crm "$ADRESA" --header "Authorization: Bearer $TOKEN" >/dev/null
echo "Serverul MCP „crm” e adăugat: $ADRESA"
claude mcp list 2>/dev/null | grep -E '^crm' || true
