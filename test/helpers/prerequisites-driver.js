// node test/helpers/prerequisites-driver.js TREE: the prerequisites section `phw check` prints, alone, from the module
// of the tree given, and its exit code. For the cases recorded with `check --prerequisites` (test/helpers/removed-args.js).
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { report } = await import(pathToFileURL(path.join(process.argv[2], 'src', 'lib', 'prerequisites.js')).href);
const [code, lines] = report(process.env);
for (const l of lines) console.log(l);
process.exitCode = code;
