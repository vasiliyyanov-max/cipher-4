'use strict';
// Minimal same-origin host + consent-based, first-party analytics.
// No IP address, user-agent, email, name, or precise location is stored.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, '..', 'cipher4-data');
const EVENTS_FILE = path.join(DATA_DIR, 'events.jsonl');
const ADMIN_TOKEN = process.env.ANALYTICS_ADMIN_TOKEN || '';
const MIME = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.json':'application/json' };
const ALLOWED = new Set(['app_open','daily_open','game_complete','invite_click','pwa_install','pwa_install_dismiss','pwa_installed','analytics_consent']);
fs.mkdirSync(DATA_DIR, { recursive: true });
function send(res, status, body, type='application/json; charset=utf-8') { res.writeHead(status, {'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':'no-store'}); res.end(body); }
function readBody(req, limit=4096) { return new Promise((resolve,reject)=>{let size=0, chunks=[];req.on('data',c=>{size+=c.length;if(size>limit){reject(new Error('too_large'));req.destroy();}else chunks.push(c)});req.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));req.on('error',reject);}); }
function safeEq(a,b) { const x=Buffer.from(String(a)); const y=Buffer.from(String(b)); return x.length===y.length && crypto.timingSafeEqual(x,y); }
async function analyticsReport() {
  if (!fs.existsSync(EVENTS_FILE)) return {events:0, uniqueVisitors:0, dailyActive:[], retention:{d1:null,d7:null}};
  const lines=(await fs.promises.readFile(EVENTS_FILE,'utf8')).split('\n').filter(Boolean);
  const events=[]; for(const line of lines){try{events.push(JSON.parse(line))}catch{}}
  const visitors=new Set(events.map(e=>e.id));
  const byDay=new Map(); for(const e of events){if(!byDay.has(e.day))byDay.set(e.day,new Set());byDay.get(e.day).add(e.id)}
  const days=[...byDay.keys()].sort();
  const first=new Map(); for(const e of events){if(!first.has(e.id)||e.day<first.get(e.id))first.set(e.id,e.day)}
  const lastDay=days.length?days[days.length-1]:null;
  function retention(offset){let cohort=0,returned=0;for(const [id,day] of first){const target=new Date(day+'T00:00:00Z');target.setUTCDate(target.getUTCDate()+offset);const key=target.toISOString().slice(0,10);if(lastDay && key<=lastDay){cohort++;if(byDay.has(key)&&byDay.get(key).has(id))returned++;}}return cohort?{cohort,returned,rate:Math.round(returned/cohort*1000)/10}:null}
  return {events:events.length,uniqueVisitors:visitors.size,dailyActive:days.map(day=>({day,users:byDay.get(day).size})),retention:{d1:retention(1),d7:retention(7)}};
}
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if(req.method==='POST'&&u.pathname==='/api/events'){
    try{
      const raw=await readBody(req); const p=JSON.parse(raw);
      if(!p||typeof p.id!=='string'||p.id.length>80||!/^([a-zA-Z0-9_-]{8,80})$/.test(p.id)||!ALLOWED.has(p.event)||!/^\d{4}-\d{2}-\d{2}$/.test(p.day)||!Number.isFinite(Date.parse(p.day+'T00:00:00Z'))||new Date(p.day+'T00:00:00Z').toISOString().slice(0,10)!==p.day||!['uk','en'].includes(p.lang))return send(res,400,JSON.stringify({error:'invalid_event'}));
      const row={id:p.id,event:p.event,day:p.day,lang:p.lang,at:new Date().toISOString()};
      if(p.event==='game_complete'&&['daily','challenge','training'].includes(p.mode)&&['won','lost'].includes(p.result)&&Number.isInteger(p.guesses)&&p.guesses>=0&&p.guesses<=8){row.mode=p.mode;row.result=p.result;row.guesses=p.guesses;}
      await fs.promises.appendFile(EVENTS_FILE,JSON.stringify(row)+'\n',{mode:0o600});
      return send(res,202,JSON.stringify({accepted:true}));
    }catch(e){return send(res,e.message==='too_large'?413:400,JSON.stringify({error:'invalid_request'}));}
  }
  if(req.method==='GET'&&u.pathname==='/api/admin/analytics'){
    const auth=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
    if(!ADMIN_TOKEN||!safeEq(auth,ADMIN_TOKEN))return send(res,401,JSON.stringify({error:'unauthorized'}));
    try{return send(res,200,JSON.stringify(await analyticsReport()));}catch{return send(res,500,JSON.stringify({error:'report_failed'}));}
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,JSON.stringify({error:'method_not_allowed'}));
  let pathname=decodeURIComponent(u.pathname); if(pathname==='/')pathname='/index.html';
  const allowedStatic=new Set(['/index.html','/manifest.webmanifest','/sw.js','/icons/icon-192.png','/icons/icon-512.png','/icons/maskable-512.png','/icons/apple-touch-icon.png']);
  if(!allowedStatic.has(pathname))return send(res,404,'Not found','text/plain; charset=utf-8');
  const target=path.resolve(ROOT,'.'+pathname);
  if(!target.startsWith(ROOT+path.sep)&&target!==path.join(ROOT,'index.html'))return send(res,403,'Forbidden','text/plain');
  fs.stat(target,(err,st)=>{if(err||!st.isFile())return send(res,404,'Not found','text/plain; charset=utf-8');const type=MIME[path.extname(target)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':path.basename(target)==='index.html'?'no-cache':'public, max-age=3600'});if(req.method==='HEAD')return res.end();fs.createReadStream(target).pipe(res);});
});
server.listen(PORT,()=>process.stdout.write(`CIPHER-4 listening on http://localhost:${PORT}\n`));
