// The hook holds the repository lock. Read the candidate commit in this process only,
// without changing any shared refs or running startup recovery.
import {git,isMain,smoke} from 'astro-frontend-editor/runtime';
import {site} from '../server.mjs';
export {handlerRequest} from 'astro-frontend-editor/runtime';

if (isMain(import.meta.url)) {
  const [source,state]=process.argv.slice(2);
  if (!source || !state) throw Error('Kandidaten- und Zustandsverzeichnis fehlen.');
  const expectedHead=await git(source,['rev-parse','HEAD']);
  // During the upgrade the installed 0.12 host still invokes this script without either variable.
  process.env.AFE_DEPLOY_SMOKE='1';
  process.env.AFE_DEPLOY_SMOKE_HEAD??=expectedHead;
  await smoke(source,state,{...site,expectedHead});
}
