// Device smoke test: serves docs/ on a local port and checks the built site in headless Chrome at
// Chromebook, iPad (landscape and portrait) and iPhone portrait sizes. Usage: node test-devices.mjs [screenshot-dir]
// Checks per device: 0 JS errors, no requests leaving the site, start / driving / quiz layouts stay on screen with
// no overlapping HUD panels, touch targets are at least 44px, a touch tap starts the game and a held touch moves
// the train, all 23 engines build, and the anonymous event hooks fire (in 'debug' mode, which sends nothing).
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import os from 'node:os';
const ROOT=path.join(path.dirname(new URL(import.meta.url).pathname),'docs'), shotDir=process.argv[2];
const DEVICES=[
  {name:'Chromebook',w:1366,h:768,dpr:1,touch:false},
  {name:'iPad landscape',w:1024,h:768,dpr:2,touch:true},
  {name:'iPad portrait',w:768,h:1024,dpr:2,touch:true},
  {name:'iPhone portrait',w:390,h:844,dpr:3,touch:true},
  {name:'iPhone landscape',w:844,h:390,dpr:3,touch:true},
  {name:'Small phone portrait',w:360,h:640,dpr:3,touch:true},
  {name:'Small phone landscape',w:667,h:375,dpr:2,touch:true},
];
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end('not found'); return; }
  r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const BASE=`http://127.0.0.1:${server.address().port}/`, CDP=+(process.env.CDP_PORT||9334);
const chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${CDP}`,'--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'fsq-dev-')),'--window-size=1400,900','--use-angle=metal','--enable-gpu','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let failed=0; const check=(ok,msg)=>{ if(!ok) failed++; console.log((ok?'  ok   ':'  FAIL ')+msg); };

// Runs in the page. Returns layout problems for the given element ids / selectors.
const LAYOUT=`(ids,opts)=>{ opts=opts||{}; const vw=innerWidth,vh=innerHeight,out=[],boxes=[];
  const vis=el=>{ if(!el) return null; const cs=getComputedStyle(el); if(el.hidden||cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0) return null; const r=el.getBoundingClientRect(); return r.width>1&&r.height>1?r:null; };
  for(const id of ids){ const el=document.querySelector(id), r=vis(el); if(!r){ if((opts.need||[]).includes(id)) out.push(id+' is not visible'); continue; }
    if(r.left<-1||r.top<-1||r.right>vw+1||r.bottom>vh+1) out.push(id+' is clipped: '+[r.left,r.top,r.right,r.bottom].map(Math.round).join(',')+' in '+vw+'x'+vh);
    boxes.push([id,r]); }
  if(!opts.noOverlap) for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++){ const a=boxes[i][1],b=boxes[j][1], ox=Math.min(a.right,b.right)-Math.max(a.left,b.left), oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    if(ox>2&&oy>2) out.push(boxes[i][0]+' overlaps '+boxes[j][0]+' by '+Math.round(ox)+'x'+Math.round(oy)); }
  for(const sel of opts.targets||[]) for(const el of document.querySelectorAll(sel)){ const r=vis(el); if(!r) continue; const nm=sel+'['+(el.id||el.textContent.trim().slice(0,14))+']';
    if(r.width<44||r.height<44) out.push(nm+' touch target is '+Math.round(r.width)+'x'+Math.round(r.height));
    if(!opts.scrolls&&(r.left<-1||r.top<-1||r.right>vw+1||r.bottom>vh+1)) out.push(nm+' is off screen'); }
  if(document.documentElement.scrollWidth>vw+1) out.push('page scrolls sideways: '+document.documentElement.scrollWidth+' > '+vw);
  return out; }`;

try{
  let tabs; for(let i=0;i<40;i++){ await sleep(250); try{ tabs=await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); if(tabs.length) break; }catch{} }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend=new Map(); let errs=[], offsite=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result||m.error); pend.delete(m.id); }
    if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' '));
    if(m.method==='Network.requestWillBeSent'){ const u=m.params.request.url; if(!u.startsWith(BASE)&&!/^(data|blob|about):/.test(u)) offsite.push(u); } };
  const send=(method,params={})=>new Promise(r=>{ pend.set(++id,r); ws.send(JSON.stringify({id,method,params})); });
  const ev=async x=>{ const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result?.value; };
  const layout=(ids,opts)=>ev(`(${LAYOUT})(${JSON.stringify(ids)},${JSON.stringify(opts||{})})`);
  const center=async sel=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  const press=async(sel,holdMs,touch)=>{ const p=await center(sel);
    if(touch){ await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]}); await sleep(holdMs); await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
    else { await send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1}); await sleep(holdMs); await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1}); } };
  const shot=async name=>{ if(!shotDir) return; fs.mkdirSync(shotDir,{recursive:true}); const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(shotDir,name+'.png'),Buffer.from(r.data,'base64')); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"window.FSQ_ANALYTICS={provider:'debug'};"});

  for(const d of DEVICES){ const tag=d.name.toLowerCase().replace(/\W+/g,'-'); errs=[]; offsite=[];
    console.log(`\n${d.name} (${d.w}x${d.h}${d.touch?', touch':''})`);
    await send('Emulation.setDeviceMetricsOverride',{width:d.w,height:d.h,deviceScaleFactor:d.dpr,mobile:d.touch});
    await send('Emulation.setTouchEmulationEnabled',{enabled:d.touch,maxTouchPoints:d.touch?5:0});
    await send('Page.navigate',{url:BASE+'parents.html'}); await sleep(400); await ev('localStorage.clear()'); await send('Page.navigate',{url:BASE+'play.html?'+tag});
    let ready=false; for(let i=0;i<120&&!ready;i++){ await sleep(250); try{ ready=await ev("!!document.getElementById('go')&&!document.getElementById('go').disabled&&!!window.__game"); }catch{} }
    check(ready,'game loads and the start button is ready'); if(!ready) continue;
    if(d.touch) check(await ev("matchMedia('(pointer:coarse)').matches"),'page sees a touch screen');

    // start view
    let p=await layout(['#start .card'],{need:['#start .card'],targets:d.touch?['#go','#start button','#start a']:['#go']});
    check(!p.length,'start view fits'+(p.length?': '+p.join('; '):'')); await shot(tag+'-1-start');

    // driving view, started with a real tap
    await press('#go',60,d.touch); await sleep(2600);
    check(await ev('window.__game.G.started'),(d.touch?'tap':'click')+' on Start begins the game');
    const HUD=['#order','#tally','#cab','#pad','#locoBar','#minimap','#cabX','#approach'];
    // On a phone the next-stop panel takes the place of the order panel while a station is coming up.
    const swap=await ev("document.body.classList.contains('ap')&&getComputedStyle(document.getElementById('order')).display==='none'");
    p=await layout(HUD,{need:[swap?'#approach':'#order','#tally','#cab','#pad','#locoBar'],targets:d.touch?['#pad .pbtn','#locoBar button','#tally button']:['#pad .pbtn']});
    check(!p.length,'driving view fits, no clipped or overlapping panels'+(p.length?': '+p.join('; '):'')); await shot(tag+'-2-driving');
    await press('#bPower',1600,d.touch); await sleep(300);
    check(await ev('window.__game.G.v>0.05'),'holding Power moves the train'); await press('#bBrake',1200,d.touch);

    // quiz view
    await ev('window.__game.openQuiz()'); await sleep(900);
    check(await ev("document.body.classList.contains('quizzing')&&document.getElementById('qText').textContent.length>3"),'quiz opens with a question');
    p=await layout(['#quiz .card'],{need:['#quiz .card'],targets:['#quiz .choice','#qHintBtn'],scrolls:true});
    const fits=await ev("(()=>{const c=document.querySelector('#quiz .card');return c.scrollHeight<=c.clientHeight+2||getComputedStyle(c).overflowY!=='visible'})()");
    check(!p.length&&fits,'quiz view fits, answers are big enough to tap'+(p.length?': '+p.join('; '):'')); await shot(tag+'-3-quiz');
    // answer it (wait out the read-first pause), so question_answered is counted
    let answered=false; for(let i=0;i<40&&!answered;i++){ await sleep(300); answered=await ev("(()=>{const b=[...document.querySelectorAll('#qChoices .choice')].find(b=>!b.disabled&&b.offsetParent);if(!b)return false;const n=(window.__fsqEvents||[]).length;b.click();return (window.__fsqEvents||[]).length>n})()"); }
    check(answered,'an answer can be picked');

    // engines
    const built=await ev("(()=>{const g=window.__game,bad=[];for(let i=0;i<g.LOCOS.length;i++){try{g.ensureLoco(i);if(!g.LOCOS[i].grp)bad.push(i+': no model')}catch(e){bad.push(i+': '+e.message)}}return {n:g.LOCOS.length,bad}})()");
    check(built.n===23&&!built.bad.length,`all ${built.n} engines build`+(built.bad.length?': '+built.bad.join('; '):''));

    // event hooks
    const names=await ev("(window.__fsqEvents||[]).map(e=>e[0])"), evs=await ev("JSON.stringify(window.__fsqEvents||[])");
    check(names.includes('game_start')&&names.includes('question_answered'),'event hooks fire: '+evs.slice(0,260));
    check(await ev("document.cookie===''"),'no cookies set');
    check(!offsite.length,'no requests leave the site'+(offsite.length?': '+offsite.slice(0,3).join(', '):''));

    // home page
    await send('Page.navigate',{url:BASE}); await sleep(900);
    p=await layout(['.mark','h1','.hero .btn'],{need:['.mark','h1','.hero .btn'],targets:['.btn','header a','footer a','.more'],scrolls:true});
    check(!p.length,'home page fits'+(p.length?': '+p.join('; '):''));
    check(await ev("[...document.images].every(i=>i.complete&&i.naturalWidth>0)||new Promise(r=>setTimeout(()=>r([...document.images].filter(i=>i.loading!=='lazy').every(i=>i.naturalWidth>0)),1500))"),'home page images load'); await shot(tag+'-0-home');
    // grown-ups page
    await send('Page.navigate',{url:BASE+'parents.html'}); await sleep(900);
    p=await layout([],{targets:['.btn','main a'],scrolls:true});
    check(!p.length,'grown-ups page fits'+(p.length?': '+p.join('; '):'')); await shot(tag+'-4-parents');
    check(!errs.length,'0 JS errors'+(errs.length?': '+errs.slice(0,5).join(' | '):''));
  }
  console.log(failed?`\n${failed} check(s) FAILED`:'\nAll device checks passed');
} finally { chrome.kill(); server.close(); }
process.exit(failed?1:0);
