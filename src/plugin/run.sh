#!/bin/sh
# Runs one of the plugin's checks: run.sh guard|push|prompt|where. The scripts are Node.js; an app may start hooks with a short
# PATH, so the usual places are tried too.
#
# With no Node.js, `guard` falls back to a rough reading of the call: it knows the worst commands only, and may refuse a call that
# merely mentions one. Stopping every call instead would leave the session useless. The other checks do not run. `where`
# says at session start which of the two holds, so nobody claims a protection that is not there.
here=$(cd "$(dirname "$0")" && pwd)
node=
for n in node /opt/node*/bin/node /usr/local/bin/node /opt/homebrew/bin/node "$HOME/.local/bin/node"; do
  if command -v "$n" >/dev/null 2>&1; then node=$n; break; fi
done

case $1 in
  where)
    if [ -n "$node" ]; then state="full: Node.js $("$node" --version) runs the checks"; else
      state="reduced: Node.js was not found, so only sudo, rm -rf, forced pushes and .env files are refused, and prompts and pushes are not checked"; fi
    cwd=$(sed -n 's/.*"cwd"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
    if [ -n "$cwd" ] && [ -d "$cwd" ]; then seen="can"; else seen="cannot"; fi
    printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"phw plugin protections in this session are %s. The hooks %s see the session'"'"'s working directory."}}\n' "$state" "$seen"
    exit 0 ;;
  guard) [ -n "$node" ] && exec "$node" "$here/src/plugin/guard.js" ;;
  push) [ -n "$node" ] && exec "$node" "$here/src/plugin/push-check.js" ;;
  prompt) [ -n "$node" ] && exec "$node" "$here/src/hooks/pattern-check.js" prompt --harness claude --config "$here/clipboard.conf" ;;
esac
[ "$1" = guard ] || exit 0

if grep -Eq '"command"[[:space:]]*:.*(^|[^[:alnum:]_-])(sudo |rm -(rf|fr|Rf|fR)|git [^|;&]*push[^|;&]* (-f|--force|--mirror))|"[a-z_]*path"[[:space:]]*:[[:space:]]*"[^"]*/\.env[".]'; then
  echo '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Blocked by phw (reduced check, Node.js not found): this call names a command or a file on the deny list. It was NOT run. Tell the owner what you needed."}}'
fi
exit 0
