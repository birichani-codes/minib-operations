async function summaryBody(request){const raw=await request.text();if(raw.length>30000)throw new HttpError(413,'Summary request is too large.');try{return JSON.parse(raw);}catch{throw new HttpError(400,'Use a valid JSON request.');}}
async function summarySettings(env){const r=await env.DB.prepare('SELECT * FROM ai_settings WHERE id=1').first();return {...r,keyConfigured:!!(r.provider==='gemini'?env.GEMINI_API_KEY:r.provider==='openai'?env.OPENAI_API_KEY:false)};}
async function summaryGenerate(env,settings,packet){
 const key=settings.provider==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY;
 if(!settings.enabled||!key||!settings.model)throw new HttpError(503,'Ask an administrator to enable a provider, model and server API key.');
 const gemini=settings.provider==='gemini',url=gemini?'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(settings.model)+':generateContent':'https://api.openai.com/v1/responses';
 const body=gemini?{contents:[{role:'user',parts:[{text:summaryPrompt(packet)}]}],generationConfig:{maxOutputTokens:4000}}:{model:settings.model,input:summaryPrompt(packet),max_output_tokens:4000,store:false};
 let result;try{const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(gemini?{'x-goog-api-key':key}:{Authorization:'Bearer '+key})},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error();const raw=await response.text();if(raw.length>100000)throw Error();result=JSON.parse(raw);}catch{throw new HttpError(502,'The AI provider could not complete the request. No summary was saved. Check configuration or try a new request.');}
 let narrative;if(gemini){const candidate=result.candidates?.[0];if(candidate?.finishReason!=='STOP')throw new HttpError(502,'AI output was blocked or incomplete.');narrative=candidate.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('\n');}else{if(result.status!=='completed')throw new HttpError(502,'AI output was incomplete.');narrative=result.output?.flatMap(o=>o.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('\n');}
 if(typeof narrative!=='string'||!narrative.trim()||narrative.length>20000)throw new HttpError(502,'AI returned an empty or oversized draft.');
 const sources=new Set(packet.records.map(r=>r.source));for(const m of narrative.matchAll(/\[((?:case|project|activity|report):[^\]]+)\]/g))if(!sources.has(m[1]))throw new HttpError(502,'AI returned an unknown source reference.');
 return narrative.trim();
}
function summaryOut(r,currentRevision){return {...r,document:JSON.parse(r.document),stale:JSON.parse(r.document).packet.workspaceRevision!==currentRevision};}
async function summaryRoute(request,env,user,path){
 if(!path.startsWith('/api/ai-summaries'))return null;
 if(path==='/api/ai-summaries/settings'){
  if(request.method==='GET')return json({settings:await summarySettings(env)});
  if(request.method!=='POST')return null;if(!hasRole(user,'admin'))deny();const b=await summaryBody(request);
  if(!['local','gemini','openai'].includes(b.provider)||typeof b.model!=='string'||!/^[-a-zA-Z0-9._:]{0,120}$/.test(b.model)||typeof b.enabled!=='boolean'||b.enabled&&(b.provider==='local'||!b.model))throw new HttpError(400,'Choose a valid provider and model.');
  await env.DB.prepare('UPDATE ai_settings SET provider=?,model=?,enabled=? WHERE id=1').bind(b.provider,b.model,b.enabled?1:0).run();await audit(env,user,'AI settings updated',b.provider+'; '+b.model);return json({settings:await summarySettings(env)});
 }
 const shared=await loadShared(env);
 if(path==='/api/ai-summaries/preview'&&request.method==='POST'){const filters=summaryFilters(await summaryBody(request),user);return json({packet:summaryPacket(visibleWorkspace(shared.data,user),filters,shared.revision)});}
 if(path==='/api/ai-summaries'&&request.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM ai_summaries ORDER BY updated_at DESC LIMIT 500').all();return json({summaries:rows.results.filter(r=>summaryVisible(user,r)).map(r=>summaryOut(r,shared.revision))});}
 if(path==='/api/ai-summaries'&&request.method==='POST'){
  const b=await summaryBody(request),filters=summaryFilters(b,user),packet=summaryPacket(visibleWorkspace(shared.data,user),filters,shared.revision),mode=b.mode;
  if(!['local','ai'].includes(mode))throw new HttpError(400,'Choose a draft method.');if(b.sourceRevision!==shared.revision)throw new HttpError(409,'Source records changed. Preview the sources again.');
  if(typeof b.requestId!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(b.requestId))throw new HttpError(400,'A request reference is required.');
  const prior=await env.DB.prepare('SELECT * FROM ai_jobs WHERE request_id=? AND user_id=?').bind(b.requestId,user.id).first();if(prior){if(prior.summary_id)return json({id:prior.summary_id});throw new HttpError(409,'This generation request was already started. Refresh the list, or explicitly start a new request.');}
  const settings=await summarySettings(env);if(mode==='ai'&&b.externalConsent!==true)throw new HttpError(400,'Confirm sharing the selected source content with the AI provider.');
  if(mode==='ai'&&(!settings.enabled||!settings.keyConfigured||!settings.model))throw new HttpError(503,'AI is not configured. Choose Local draft or ask an administrator.');
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM ai_jobs WHERE user_id=? AND started_at>?').bind(user.id,new Date(Date.now()-3600000).toISOString()).first();if(count.n>=10)throw new HttpError(429,'You have reached ten generation requests this hour.');
  await env.DB.prepare('INSERT INTO ai_jobs(request_id,user_id,started_at) VALUES(?,?,?)').bind(b.requestId,user.id,new Date().toISOString()).run();
  const narrative=mode==='local'?summaryLocal(packet):await summaryGenerate(env,settings,packet),id=crypto.randomUUID(),at=new Date().toISOString(),document={title:filters.type+' · '+filters.department,packet,narrative,originalNarrative:narrative,provider:mode==='local'?'Local draft (not AI)':settings.provider,model:mode==='ai'?settings.model:'',author:user.name,generatedAt:at,externalConsent:mode==='ai',history:[{at,actor:user.name,action:'Draft generated'}],revisions:[]};
  await env.DB.batch([env.DB.prepare("INSERT INTO ai_summaries(id,created_by,department,status,document,created_at,updated_at) VALUES(?,?,?,'Draft',?,?,?)").bind(id,user.id,filters.department,JSON.stringify(document),at,at),env.DB.prepare('UPDATE ai_jobs SET summary_id=? WHERE request_id=? AND user_id=?').bind(id,b.requestId,user.id)]);await audit(env,user,'Summary generated',id+'; '+document.provider);return json({id},201);
 }
 const match=path.match(/^\/api\/ai-summaries\/([^/]+)(?:\/(save|submit|review))?$/);if(!match)return null;
 const r=await env.DB.prepare('SELECT * FROM ai_summaries WHERE id=?').bind(match[1]).first();if(!summaryVisible(user,r))throw new HttpError(404,'Summary not found.');if(request.method==='GET'&&!match[2])return json({summary:summaryOut(r,shared.revision)});if(request.method!=='POST'||!match[2])return null;
 const b=await summaryBody(request),doc=JSON.parse(r.document),at=new Date().toISOString();if(b.revision!==r.revision)throw new HttpError(409,'The summary changed. Reopen it.');let status=r.status,recipients=[];
 if(['save','submit'].includes(match[2])){
  if(r.created_by!==user.id||!['Draft','Changes requested'].includes(r.status))deny();
  if(match[2]==='save'){if(typeof b.narrative!=='string'||!b.narrative.trim()||b.narrative.length>20000)throw new HttpError(400,'Write a summary of up to 20,000 characters.');doc.revisions.push({at,narrative:doc.narrative});if(doc.revisions.length>30)throw new HttpError(400,'Revision limit reached. Create a new summary.');doc.narrative=b.narrative.trim();}
  else{if(!summaryCanSubmit(user,r))throw new HttpError(403,'The Chief Officer must prepare and submit Security or All-department summaries.');if(doc.packet.workspaceRevision!==shared.revision)throw new HttpError(409,'Sources changed. Generate a fresh draft before submission.');status='Submitted';recipients=(await activeStaff(env)).filter(u=>summaryCanReview(u,r));if(!recipients.length)throw new HttpError(409,'No active reviewer is available.');}
 }else{if(r.status!=='Submitted'||!summaryCanReview(user,r))deny();if(!['Approved','Changes requested'].includes(b.status)||typeof b.note!=='string'||!b.note.trim()||b.note.length>2000)throw new HttpError(400,'Choose a decision and add a review note.');status=b.status;doc.reviewNote=b.note.trim();doc.reviewer=user.name;recipients=[{id:r.created_by}];}
 doc.history.push({at,actor:user.name,action:match[2]==='save'?'Draft edited':status,note:match[2]==='review'?doc.reviewNote:''});
 const condition=' AND EXISTS (SELECT 1 FROM ai_summaries WHERE id=? AND revision=? AND updated_at=?)',args=[r.id,r.revision+1,at];
 const changes=await env.DB.batch([env.DB.prepare('UPDATE ai_summaries SET status=?,document=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(status,JSON.stringify(doc),at,r.id,r.revision),...recipients.map(u=>notificationStatement(env,notice(u.id,'summary',r.id,status+': '+doc.title),condition,args))]);if(changes[0].meta.changes!==1)throw new HttpError(409,'Another update was saved first. Reopen the summary.');await audit(env,user,'Summary '+match[2],r.id);return json({ok:true});
}
