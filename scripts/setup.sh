#!/usr/bin/env bash
# First-time setup: checks Node, creates .env.local, generates the secrets, asks
# for the four keys that matter and installs the dependencies.
#
#   ./scripts/setup.sh
#
# Safe to run again: it never changes a value that is already set.
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE=".env.local"
NODE_MAJOR=22

if [ -t 1 ]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; RESET=$'\033[0m'
else
  BOLD=''; DIM=''; RED=''; RESET=''
fi

title() { printf '\n%s%s%s\n' "$BOLD" "$1" "$RESET"; }
say()   { printf '  %s\n' "$1"; }
stop()  { printf '\n%s%s%s\n' "$RED" "$1" "$RESET" >&2; exit 1; }

value_of() {
  sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}\$/\1/p" "$ENV_FILE" | head -n 1
}

# Written with awk and the environment, so any character in a key is safe.
write_value() {
  local temporary
  temporary="$(mktemp "$ENV_FILE.XXXXXX")"
  KEY="$1" VALUE="$2" awk '
    BEGIN { key = ENVIRON["KEY"]; line = key "=\"" ENVIRON["VALUE"] "\"" }
    index($0, key "=") == 1 { print line; found = 1; next }
    { print }
    END { if (!found) print line }
  ' "$ENV_FILE" > "$temporary"
  mv "$temporary" "$ENV_FILE"
}

generate() {
  if [ -n "$(value_of "$1")" ]; then
    say "$1 is already set"
    return
  fi
  write_value "$1" "$(openssl rand -hex 32)"
  say "$1 generated"
}

ask() {
  local name="$1" help="$2" visible="$3" answer=''
  if [ -n "$(value_of "$name")" ]; then
    say "$name is already set"
    return
  fi

  printf '\n  %s%s%s\n  %s%s%s\n  ' "$BOLD" "$name" "$RESET" "$DIM" "$help" "$RESET"
  if [ "$visible" = 'visible' ]; then
    read -r answer || true
  else
    read -rs answer || true
    printf '\n'
  fi

  if [ -n "$answer" ]; then
    write_value "$name" "$answer"
    say 'Saved.'
  else
    say "Skipped. You can add it to $ENV_FILE later."
  fi
}

title '1. Checking your computer'
command -v node > /dev/null || stop "Node.js $NODE_MAJOR is missing: https://nodejs.org"
command -v openssl > /dev/null || stop 'openssl is missing. It generates the secrets.'
[ "$(node -p 'process.versions.node.split(".")[0]')" = "$NODE_MAJOR" ] ||
  stop "Node.js $NODE_MAJOR is needed, this is $(node --version). With nvm: nvm install $NODE_MAJOR"
say "Node.js $(node --version)"

title "2. Settings, in $ENV_FILE"
if [ -f "$ENV_FILE" ]; then
  say 'The file is already there. Only empty values will be filled in.'
else
  cp .env.example "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  say 'Created from .env.example.'
fi

for secret in INTERNAL_JOB_SECRET INTEGRATION_CREDENTIALS_ENCRYPTION_KEY \
  WHATSAPP_WEBHOOK_HEADER_SECRET WHATSAPP_WEBHOOK_VERIFY_TOKEN GOOGLE_OAUTH_STATE_SECRET; do
  generate "$secret"
done

title '3. Keys. Press Enter to skip one'
ask NEXT_PUBLIC_SUPABASE_URL 'supabase.com/dashboard > your project > Settings > API' visible
ask NEXT_PUBLIC_SUPABASE_ANON_KEY 'Same page, the public key.' hidden
ask SUPABASE_SERVICE_ROLE_KEY 'Same page, the service role key. It stays on the server.' hidden
ask ANTHROPIC_API_KEY 'platform.claude.com > API keys. Without it, fixed rules answer.' hidden

title '4. Dependencies'
npm ci

title 'Done. What is left'
say 'npx supabase login'
say 'npx supabase link --project-ref <your project>'
say 'npx supabase db push          creates the tables'
say 'npm run dev                   opens on http://localhost:3000'
say ''
say 'To connect WhatsApp and go live: docs/DEPLOYMENT.md'
