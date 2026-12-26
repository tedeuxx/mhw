# Runbook: store a declared secret by hand (macOS and a cloud environment)

A project declares a secret once, in the MCP server that needs it: `--secret NAME=env:VARIABLE,keychain:SERVICE`
([ADR-0017](../adr/0017-single-source-mcp-with-secret-indirection.md)). The launcher takes the variable where it is set and not
empty, else the Keychain item. This page stores the value at the two ends: the Keychain on a Mac, the variable in a cloud
environment. phw has no command for it, by the
[owner's choice](https://github.com/tedeuxx/phw/issues/749#issuecomment-8073580593).

**Only the owner runs these steps, in his own terminal.** An agent never does: whatever it reads goes to the model.

**Evidence level.** *Documented*, in Apple's manual and published source for `security`
([`security.1`](https://github.com/apple-oss-distributions/Security/blob/main/SecurityTool/macOS/security.1),
[`security.c`](https://github.com/apple-oss-distributions/Security/blob/main/SecurityTool/macOS/security.c)) and in Claude Code's page on
[cloud environments](https://code.claude.com/docs/en/cloud-environments#set-environment-variables). The key-file block ran on
Linux with a stand-in for `security`. The 128-character limit is the BSD value; Apple's own number was not read. **Nothing here has run on a Mac or in a cloud environment yet.**

## Before you start

- **`SERVICE` and `VARIABLE`** are the words after `keychain:` and `env:` in the declaration, in the project's `.mcp.json` or in
  `~/.claude.json`. They are names. Never put the value there.
- **The value is one line of printable text.** A key that comes as a file, such as a service-account JSON, is stored as the
  base64 of that file, if the server that reads it takes base64. The server's own page says which form it takes.
- **Nothing checks the value.** One that is badly pasted shows only when the server fails to start or to sign in.

## On a Mac

### A key file

It works for any one-line value in a file, too: replace the `v=` line with `v=$(cat "$f")`, if the value has no space, quote or backslash.

Change the first two lines, then run the whole block. The value goes through a pipe, so it is not in the arguments of any
program, in the shell history or on the screen.

<!-- keychain-from-file -->
```sh
(
  f="$HOME/Downloads/KEY-FILE.json"
  s="SERVICE"
  set -eu
  v=$(base64 < "$f" | tr -d '\n')
  if [ -z "$v" ] || [ "${#v}" -gt 3500 ]; then echo "Not stored: the value is empty or over 3500 characters." >&2; exit 1; fi
  printf 'add-generic-password -U -a "%s" -s "%s" -w %s\n' "$USER" "$s" "$v" | /usr/bin/security -i
)
```

`-U` replaces an item that is already there. The limit is there because `security -i` reads at most 4,095 characters for each
line, and runs what is left as another command.

### A short value, typed or pasted

```sh
security add-generic-password -U -s SERVICE -a "$USER" -w
```

`-w` comes last, with nothing after it: `security` then asks for the value twice and shows nothing. **Use it up to 128 characters
only.** The system's password prompt has a fixed limit, 128 on BSD systems, and cuts what is over it without a warning.

### Check that it is there

```sh
security find-generic-password -s SERVICE >/dev/null && echo stored
```

Never add `-g` or `-w` here: they print the value. `phw status`, run in the project, asks the same question for every declared
secret and names the ones that are missing. The first time the server starts, macOS may ask to allow `security` to read the item.

## In a cloud environment

1. **Copy the value, on the Mac.** It goes to the clipboard, not to the screen:

   ```sh
   base64 < "$HOME/Downloads/KEY-FILE.json" | tr -d '\n' | pbcopy
   ```

2. **Paste it** at [claude.ai/code](https://claude.ai/code): edit the environment, open **Environment variables**, and add one line,
   `VARIABLE=` followed by the value. Quote a value that contains `#`: without quotes, the rest of the line is dropped. Base64 has none.
3. **Save the environment, then empty the clipboard:** `pbcopy </dev/null`. A clipboard manager, or another device of the same
   Apple account, may have kept a copy.
4. **Start a new session** in that environment and ask it to run `phw status`: it no longer names the secret as missing.

**Every process of a cloud session can read this variable, the agent's commands included**, and so can anyone who uses the
environment. Give the key the least access that works. A key that only travels in a request header belongs in the environment's
network secrets instead, which the session never sees.

## At the end

Delete the file the provider gave you, once every place has its value, and empty the Trash. If the value may have been seen,
revoke the key at the provider and start again with a new one.

Still to be measured, once each, and recorded on [#749](https://github.com/tedeuxx/phw/issues/749): the same declaration starting
its server on the Mac and in a cloud session.
