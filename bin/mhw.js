#!/usr/bin/env node
// `mhw`, the name of phw until its rename: an alias kept for one major, so a script, a habit or an earlier
// release's `mhw update` (which runs this path in a checkout) still works. The notice goes to stderr, so
// nothing that reads the output changes.
process.stderr.write('mhw is now phw: run `phw` instead; the `mhw` command is removed in the next major release\n');
await import('./phw.js');
