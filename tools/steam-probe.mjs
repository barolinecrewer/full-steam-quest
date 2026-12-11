// Runs one expression in the started game and prints the result. Usage: CHROME=... CDP_PORT=9414 node tools/steam-probe.mjs '<js expression>' [waitMs]
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const [expr,wait='0']=process.argv.slice(2);
const ROOT=path.join(path.dirname(new URL(import.meta.url).pathname),'..','docs'), CDP=+(process.env.CDP_PORT||9414);
const chrome=spawn(process.env.CHROME,['--headless=new',`--remote-debugging-port=${CDP}`,'--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'fsq-probe-')),'--window-size=1200,700','--use-angle=metal','--enable-gpu','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
  let tabs; for(let i=0;i<40;i++){ await sleep(250); try{ tabs=await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); if(tabs.length) break; }catch{} }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend=new Map(), errs=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result||m.error); pend.delete(m.id); }
    if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' ')); };
  const send=(method,params={})=>new Promise(r=>{ pend.set(++id,r); ws.send(JSON.stringify({id,method,params})); });
  const ev=async x=>{ const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) return 'THROW '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result?.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate',{url:'file://'+path.join(ROOT,'play.html')});
  let ready=false; for(let i=0;i<120&&!ready;i++){ await sleep(250); try{ ready=await ev("!!document.getElementById('go')&&!document.getElementById('go').disabled&&!!window.__game"); }catch{} }
  await ev("document.getElementById('go').click()"); await sleep(2500);
  if(+wait){ await ev("window.__game.input.power=true"); await sleep(+wait); }
  console.log(await ev(expr)); if(errs.length) console.log('JS ERRORS:',errs.slice(0,5).join('\n'));
} finally { chrome.kill(); }
process.exit(0);
