import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import{readFileSync,readdirSync}from'node:fs';
const source=readFileSync('dist/server/index.js','utf8');const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function context(){const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').sort())db.exec(readFileSync('drizzle/'+f,'utf8'));const DB={prepare(sql){let args=[];return {bind(...v){args=v;return this;},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};},async batch(items){db.exec('BEGIN');try{const result=[];for(const s of items)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};return{DB,db};}
async function call(env,path='/api/workspace',method='GET',body,cookie='',headers={}){const r=await worker.fetch(new Request('https://minib.test'+path,{method,headers:{'oai-authenticated-user-id':'test-platform',Origin:'https://minib.test','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})}),env);return {status:r.status,body:await r.json(),cookie:r.headers.get('Set-Cookie')};}
async function login(env,username){const r=await call(env,'/api/login','POST',{username,password:'MiniB@Demo2026!'});assert.equal(r.status,200,JSON.stringify(r.body));return {cookie:r.cookie.split(';')[0],user:r.body.user};}
async function save(env,session,mutate){const r=await call(env,'/api/workspace','GET',null,session.cookie);const s=structuredClone(r.body);mutate(s.data);return call(env,'/api/workspace','PUT',s,session.cookie);}
function activity(department,extra={}){return {id:crypto.randomUUID(),department,category:'General',title:'Fictional QA activity',owner:'QA owner',company:'',dueDate:'2027-01-01',status:'Planned',description:'QA test',outcome:'',...extra};}
function report(department,extra={}){return {id:crypto.randomUUID(),department,type:'Departmental',title:'QA report',officer:'QA staff',periodStart:'2026-12-01',periodEnd:'2026-12-10',summary:'Fictional report',achievements:'',challenges:'',nextActions:'',status:'Draft',history:[],...extra};}
import {summaryPacket,summaryFilters} from '../ui/summary-model.js';
import {dateISO} from '../ui/model.js';
const period=()=>({department:'Security',start:dateISO().slice(0,8)+'01',end:dateISO(),type:'Monthly summary'});
async function draft(env,s,extra={}){const f={...period(),...extra};const p=await call(env,'/api/ai-summaries/preview','POST',f,s.cookie);assert.equal(p.status,200,JSON.stringify(p.body));return call(env,'/api/ai-summaries','POST',{...f,mode:'local',requestId:crypto.randomUUID(),sourceRevision:p.body.packet.workspaceRevision,...extra},s.cookie);}
test('source packet excludes private drafts, preserves exact source references and computes EAT metrics',()=>{
 const filters=summaryFilters({department:'Security',start:'2026-01-01',end:'2026-01-31'},{role:'chief'});
 const data={bookings:[{id:'a',incidentAt:'2025-12-31T22:00:00Z',priority:'Emergency',status:'Investigating'},{id:'b',incidentAt:'2025-12-20',status:'Investigating'},{id:'c',incidentAt:'2025-12-15',status:'Closed',closedAt:'2025-12-25'}],projects:[],activities:[],reports:[{id:'private',department:'Security',status:'Draft',periodStart:'2026-01-01',periodEnd:'2026-01-31',summary:'SECRET'}]};
 const packet=summaryPacket(data,filters,7);assert.equal(packet.metrics.incidentsInPeriod,1);assert.equal(packet.metrics.emergenciesInPeriod,1);assert.equal(packet.metrics.currentlyOpenCases,2);assert.equal(packet.metrics.sourceRecords,2);assert.ok(!JSON.stringify(packet).includes('SECRET'));assert.equal(packet.records[0].source,'case:a');assert.throws(()=>summaryFilters({...filters,start:'2026-02-30'},{role:'chief'}));
});
test('direct API enforces scope, owner-only drafts and admin-only provider settings',async()=>{
 const env=context(),hr=await login(env,'hr.officer'),admin=await login(env,'admin'),chief=await login(env,'chief');
 assert.notEqual((await call(env,'/api/ai-summaries/preview','POST',{...period(),department:'All'},hr.cookie)).status,200);
 assert.notEqual((await call(env,'/api/ai-summaries/preview','POST',period(),hr.cookie)).status,200);
 assert.equal((await call(env,'/api/ai-summaries/settings','POST',{provider:'gemini',model:'test-model',enabled:true},hr.cookie)).status,403);
 const d=await draft(env,chief);assert.equal(d.status,201);assert.equal((await call(env,'/api/ai-summaries/'+d.body.id,'GET',null,admin.cookie)).status,404);
 assert.equal((await call(env,'/api/ai-summaries','GET',null,hr.cookie)).body.summaries.length,0);
 assert.equal((await call(env,'/api/ai-summaries/'+d.body.id+'/save','POST',{revision:0,narrative:'Changed'},admin.cookie)).status,404);
 env.db.close();
});
test('security summaries follow Chief Officer to MD approval with CAS, immutable snapshots and notifications',async()=>{
 const env=context(),chief=await login(env,'chief'),md=await login(env,'md'),manager=await login(env,'manager');
 const created=await draft(env,chief);assert.equal(created.status,201,JSON.stringify(created.body));const id=created.body.id,url='/api/ai-summaries/'+id;
 const original=(await call(env,url,'GET',null,chief.cookie)).body.summary;assert.equal(original.document.provider,'Local draft (not AI)');
 assert.equal((await call(env,url+'/save','POST',{revision:0,narrative:'Reviewed draft',packet:{metrics:{sourceRecords:99999}}},chief.cookie)).status,200);
 const edited=(await call(env,url,'GET',null,chief.cookie)).body.summary;assert.deepEqual(edited.document.packet,original.document.packet);assert.equal(edited.document.originalNarrative,original.document.narrative);assert.equal(edited.document.revisions.length,1);
 assert.equal((await call(env,url+'/submit','POST',{revision:0},chief.cookie)).status,409);
 assert.equal((await call(env,url+'/submit','POST',{revision:1},chief.cookie)).status,200);
 assert.equal((await call(env,url+'/review','POST',{revision:2,status:'Approved',note:'Fine'},chief.cookie)).status,403);
 assert.equal((await call(env,url+'/review','POST',{revision:2,status:'Approved',note:'Fine'},manager.cookie)).status,404);
 assert.ok((await call(env,'/api/notifications','GET',null,md.cookie)).body.notifications.some(n=>n.kind==='summary'&&n.record_id===id));
 assert.equal((await call(env,url+'/review','POST',{revision:2,status:'Approved',note:'Verified source records'},md.cookie)).status,200);
 assert.equal((await call(env,url+'/save','POST',{revision:3,narrative:'Override'},chief.cookie)).status,403);
 assert.equal((await call(env,url,'GET',null,manager.cookie)).body.summary.status,'Approved');env.db.close();
});
test('officers draft departmental summaries and separate reviewers can request changes',async()=>{
 const env=context(),officer=await login(env,'hr.officer'),head=await login(env,'hr.head'),chief=await login(env,'chief');
 const d=await draft(env,officer,{department:'HR'}),url='/api/ai-summaries/'+d.body.id;assert.equal(d.status,201);
 assert.equal((await call(env,url+'/submit','POST',{revision:0},officer.cookie)).status,200);
 assert.equal((await call(env,url+'/review','POST',{revision:1,status:'Changes requested',note:'Add context'},head.cookie)).status,200);
 assert.equal((await call(env,url,'GET',null,chief.cookie)).status,404);
 assert.equal((await call(env,url+'/save','POST',{revision:2,narrative:'Additional context'},officer.cookie)).status,200);env.db.close();
});
test('sources changing blocks submission and ordinary security officers cannot submit official summaries',async()=>{
 const env=context(),chief=await login(env,'chief'),officer=await login(env,'security.officer');const d=await draft(env,chief);
 env.db.prepare('UPDATE shared_workspace SET revision=revision+1').run();assert.equal((await call(env,'/api/ai-summaries/'+d.body.id+'/submit','POST',{revision:0},chief.cookie)).status,409);
 const o=await draft(env,officer);assert.equal((await call(env,'/api/ai-summaries/'+o.body.id+'/submit','POST',{revision:0},officer.cookie)).status,403);env.db.close();
});
test('external AI requires configuration and explicit confirmation; provider failure never creates a fake draft',async()=>{
 const env=context(),chief=await login(env,'chief'),admin=await login(env,'admin');const nativeFetch=globalThis.fetch;let calls=0;
 try{globalThis.fetch=async()=>{calls++;throw Error('provider secret diagnostic');};
 let r=await draft(env,chief,{mode:'ai'});assert.equal(r.status,400);r=await draft(env,chief,{mode:'ai',externalConsent:true});assert.equal(r.status,503);assert.equal(calls,0);
 await call(env,'/api/ai-summaries/settings','POST',{provider:'gemini',model:'test-model',enabled:true},admin.cookie);env.GEMINI_API_KEY='test-secret';
 r=await draft(env,chief,{mode:'ai',externalConsent:true});assert.equal(r.status,502);assert.equal(calls,1);assert.ok(!JSON.stringify(r.body).includes('secret'));assert.equal(env.db.prepare('SELECT COUNT(*) n FROM ai_summaries').get().n,0);
 }finally{globalThis.fetch=nativeFetch;env.db.close();}
});
test('Gemini and OpenAI use server credentials, validate completion, and deduplicate successful requests',async()=>{
 const env=context(),chief=await login(env,'chief'),admin=await login(env,'admin'),nativeFetch=globalThis.fetch;
 try{for(const provider of ['gemini','openai']){await call(env,'/api/ai-summaries/settings','POST',{provider,model:'test-model',enabled:true},admin.cookie);env[provider==='gemini'?'GEMINI_API_KEY':'OPENAI_API_KEY']='private-key';let calls=0;
 globalThis.fetch=async(url,options)=>{calls++;assert.equal(options.method,'POST');assert.ok(url.startsWith(provider==='gemini'?'https://generativelanguage.googleapis.com/':'https://api.openai.com/'));assert.match(JSON.stringify(options.headers),/private-key/);const req=JSON.parse(options.body);if(provider==='openai')assert.equal(req.store,false);return Response.json(provider==='gemini'?{candidates:[{finishReason:'STOP',content:{parts:[{text:'No financial totals are available.'}]}}]}:{status:'completed',output:[{content:[{type:'output_text',text:'Review the selected records.'}]}]});};
 const requestId=crypto.randomUUID(),r=await draft(env,chief,{mode:'ai',externalConsent:true,requestId});assert.equal(r.status,201,JSON.stringify(r.body));const repeat=await draft(env,chief,{mode:'ai',externalConsent:true,requestId});assert.equal(repeat.body.id,r.body.id);assert.equal(calls,1);const saved=(await call(env,'/api/ai-summaries/'+r.body.id,'GET',null,chief.cookie)).body.summary;assert.equal(saved.document.provider,provider);assert.ok(!JSON.stringify(saved).includes('private-key'));
 }
 globalThis.fetch=async()=>Response.json({status:'incomplete'});assert.equal((await draft(env,chief,{mode:'ai',externalConsent:true})).status,502);
 }finally{globalThis.fetch=nativeFetch;env.db.close();}
});
test('provider drafts reject hallucinated source IDs and blocked Gemini output',async()=>{
 const env=context(),chief=await login(env,'chief'),admin=await login(env,'admin'),nativeFetch=globalThis.fetch;env.GEMINI_API_KEY='test-key';await call(env,'/api/ai-summaries/settings','POST',{provider:'gemini',model:'test-model',enabled:true},admin.cookie);
 try{globalThis.fetch=async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'A finding [case:invented-reference].'}]}}]});assert.equal((await draft(env,chief,{mode:'ai',externalConsent:true})).status,502);
 globalThis.fetch=async()=>Response.json({candidates:[{finishReason:'SAFETY'}]});assert.equal((await draft(env,chief,{mode:'ai',externalConsent:true})).status,502);assert.equal(env.db.prepare('SELECT COUNT(*) n FROM ai_summaries').get().n,0);
 }finally{globalThis.fetch=nativeFetch;env.db.close();}
});
