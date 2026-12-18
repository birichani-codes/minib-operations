// Standalone Node adapter for the Render prototype. Staff login remains required.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import worker from '../dist/server/index.js';

const port=Number(process.env.PORT||5173);
const origin=new URL(process.env.APP_ORIGIN||process.env.RENDER_EXTERNAL_URL||`http://localhost:${port}`).origin;
const databasePath=resolve(process.env.DATABASE_PATH||'.local/render.sqlite');
mkdirSync(dirname(databasePath),{recursive:true});
const sqlite=new DatabaseSync(databasePath);
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name))continue;
  sqlite.exec('BEGIN');
  try{sqlite.exec(readFileSync('drizzle/'+name,'utf8').replace(/CREATE TABLE (?!IF NOT EXISTS)/g,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE INDEX (?!IF NOT EXISTS)/g,'CREATE INDEX IF NOT EXISTS '));sqlite.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(name);sqlite.exec('COMMIT');}
  catch(error){sqlite.exec('ROLLBACK');throw error;}
}
const DB={prepare(sql){let args=[];return {bind(...values){args=values;return this;},async first(){return sqlite.prepare(sql).get(...args)||null;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}};}};},async batch(statements){sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results;}catch(error){sqlite.exec('ROLLBACK');throw error;}}};
const server=createServer(async(req,res)=>{
  try{
    if(req.url==='/healthz'&&req.method==='GET'){sqlite.prepare('SELECT 1').get();res.writeHead(200,{'Content-Type':'text/plain'});res.end('ok');return;}
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>3500000){res.writeHead(413);res.end('Request too large');return;}chunks.push(chunk);}
    const headers=new Headers();for(const [key,value] of Object.entries(req.headers)){if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value);}
    // Never accept a browser-supplied platform identity. This deployment has one
    // server-owned scope; individual access still uses authenticated staff sessions.
    headers.set('oai-authenticated-user-id','render-prototype');
    const request=new Request(origin+(req.url.startsWith('/')?req.url:'/'),{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
    const response=await worker.fetch(request,{DB,GEMINI_API_KEY:process.env.GEMINI_API_KEY,OPENAI_API_KEY:process.env.OPENAI_API_KEY});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){console.error('Request failed:',error.message);if(!res.headersSent)res.writeHead(500);res.end('Server error');}
});
server.listen(port,'0.0.0.0',()=>console.log(`Mini/B listening on ${port}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>{sqlite.close();process.exit(0);}));
