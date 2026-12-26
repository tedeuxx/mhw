#!/bin/sh
# Runs one of the plugin's checks: run.sh guard|push|prompt|where. The scripts are Node.js; an app may start hooks with a short
# PATH, so the usual places are tried too.
#
# With no Node.js, or one that cannot run the checks, `guard` falls back to a rough reading of the call: it knows the worst commands only, and may refuse a call that
# merely mentions one. Stopping every call instead would leave the session useless. The other checks do not run. `where`
# says at session start which of the two holds, so nobody claims a protection that is not there.
here=$(cd "$(dirname "$0")" && pwd)
node=
for n in node /opt/node*/bin/node /usr/local/bin/node /opt/homebrew/bin/node "$HOME/.local/bin/node"; do
  if command -v "$n" >/dev/null 2>&1; then node=$n; break; fi
done

case $1 in
  where)
    if [ -n "$node" ] && echo '{"tool_name":"phw"}' | "$node" "$here/src/plugin/guard.js" >/dev/null 2>&1; then state="full: Node.js $("$node" --version) runs the checks"; else
      state="reduced: Node.js was not found or cannot run the checks. A rough reading of each call refuses the usual forms of sudo, rm -r, a forced push and .env files; other forms can pass, and prompts and pushes are not checked"; fi
    cwd=$(sed -n 's/.*"cwd"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
    if [ -n "$cwd" ] && [ -d "$cwd" ]; then seen="can"; else seen="cannot"; fi
    printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"phw plugin protections in this session are %s. The hooks %s see the session'"'"'s working directory."}}\n' "$state" "$seen"
    exit 0 ;;
  guard) set -- guard "$here/src/plugin/guard.js" ;;
  push) set -- push "$here/src/plugin/push-check.js" ;;
  prompt) set -- prompt "$here/src/hooks/pattern-check.js" prompt --harness claude --config "$here/clipboard.conf" ;;
  *) exit 0 ;;
esac
check=$1
shift
input=$(cat)
if [ -n "$node" ]; then
  printf '%s' "$input" | "$node" "$@"
  code=$?
  # A check ends with 0 or 2, also on an error of its own. Any other code means that this Node.js could not run it.
  case $code in 0|2) exit "$code" ;; esac
fi
[ "$check" = guard ] || exit 0

# A line break in a JSON string is the two characters \n, so it is made a space before a word is looked for.
start='(^|[^[:alnum:]_.-])'
if printf '%s' "$input" | sed 's/\\[nrt]/ /g' | grep -Eq -e "${start}sudo([^[:alnum:]_-]|\$)" \
  -e "${start}rm( +-[^ ]+)* +(-[A-Za-z]*[rR]|--recursive)" \
  -e "${start}git [^|;&]*push[^|;&]* (-[A-Za-z]*f|--force|--mirror|[+])" \
  -e '(^|[^[:alnum:]_.])[.]env([^[:alnum:]_-]|$)'; then
  echo '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"Blocked by phw (reduced check, without a working Node.js): this call names a command or a file on the deny list. It was NOT run. Tell the owner what you needed."}}'
fi
exit 0
