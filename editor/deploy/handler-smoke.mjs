// Candidate check of a deployment: imports the editor package and the FlyingStars adapter of the candidate
// checkout (run as `node <candidate>/editor/deploy/handler-smoke.mjs <candidate> <state>`) and answers one
// state request without a socket.
//
// The candidate is a detached worktree at the rebased draft. The package smoke reads `refs/heads/content/draft`,
// which still holds the draft before the rebase: new code then meets old content, and every deploy that adds a
// required field together with its data fails (observed on Hetzner, 08.12.2026: indoorDroneWeightMaxGrams).
// So the new code reads the candidate's own HEAD through a short-lived branch of the shared repository.
import {handlerRequest,isMain,git,resolveRuntimeOptions,startNativeServers} from 'astro-frontend-editor/runtime';
import {site} from '../server.mjs';
export {handlerRequest};
export async function smokeSite(source,state) {
  const head=await git(source,['rev-parse','HEAD']);
  const branch=`flyingstars-smoke-${process.pid}-${Date.now()}`;
  await git(source,['branch',branch,head]);
  try {
    const options=resolveRuntimeOptions({env:{},compatibility:site.compatibility,values:{siteRoot:source,stateDir:state,auth:false,preview:false,remote:false,draftBranch:branch}});
    const app=await startNativeServers({createSite:site.createSite,compatibility:site.compatibility,options,listen:false,initialize:false});
    try {
      const response=await handlerRequest(app.editor,app.origin);
      if(response.status!==200||!JSON.parse(response.body).records.length)throw Error('Editor-Smoke-Test fehlgeschlagen: '+response.status+' '+response.body.slice(0,300));
    } finally {app.store.sync.close();app.editor.close();app.publicServer.close();}
  } finally {await git(source,['branch','-D',branch]).catch(()=>{});}
}
if(isMain(import.meta.url))await smokeSite(process.argv[2],process.argv[3]);
