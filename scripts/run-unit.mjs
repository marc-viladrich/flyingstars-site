// npm run test:unit | test:editor | test:pipeline (scripts/unit-contract.mjs)
import {spawnSync} from 'node:child_process';
import {ROOT,SUITES} from './unit-contract.mjs';
const suite=process.argv[2]??'unit';
if(!Object.hasOwn(SUITES,suite))throw Error(`Unbekannte Testsuite: ${suite} (${Object.keys(SUITES).join(', ')})`);
const result=spawnSync(process.execPath,SUITES[suite],{stdio:'inherit',env:process.env,cwd:ROOT});
if(result.error)throw result.error;
process.exitCode=result.status??1;
