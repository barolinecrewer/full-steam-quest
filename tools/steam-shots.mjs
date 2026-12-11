// Close-up renders of one engine for modelling work. Usage:
//   CHROME=<chrome-headless-shell> CDP_PORT=9413 node tools/steam-shots.mjs <outDir> <prefix> <locoIndex> [view,view...] [theta]
// Views: side, sideL, front, rear, top, gear, gear2, nose, cab. Prints triangle and mesh counts for the engine (and tender).
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const [outDir,prefix='shot',locoI='1',viewsArg='side,front,rear,top,gear',thetaArg='0.6']=process.argv.slice(2);
const ROOT=path.join(path.dirname(new URL(import.meta.url).pathname),'..','docs'), CDP=+(process.env.CDP_PORT||9413), W=1800, H=800;
const chrome=spawn(process.env.CHROME,['--headless=new',`--remote-debugging-port=${CDP}`,'--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'fsq-shot-')),`--window-size=${W},${H}`,'--use-angle=metal','--enable-gpu','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const VIEWS={ // [camera position, look-at] in engine-local coordinates (x forward, y up, z right), fov, span hint
  side:[[-6.5,3,120],[-6.5,2.6,0],11], sideL:[[-6.5,3,-120],[-6.5,2.6,0],11], eng:[[.5,3,90],[.5,2.7,0],10.5],
  front:[[34,7,17],[3,2.4,0],30], rear:[[-48,8,19],[-12,2.4,0],30], top:[[-6.5,120,.01],[-6.5,0,0],11],
  gear:[[4.5,1.6,40],[4.5,1.5,0],11], gearL:[[6.5,1.4,-26],[6.5,1.4,0],11], gearC:[[6.5,1.4,26],[6.5,1.4,0],11], gear2:[[-4,1.6,40],[-4,1.5,0],11], nose:[[24,4.5,7],[11,2.6,0],26], cab:[[-22,5,11],[-10,2.8,0],28],
  small:[[0,3,60],[0,2.4,0],11], small34:[[18,6,12],[0,2,0],30], smallR:[[-18,6,12],[0,2,0],30] };
try{
  let tabs; for(let i=0;i<40;i++){ await sleep(250); try{ tabs=await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); if(tabs.length) break; }catch{} }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend=new Map(), errs=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result||m.error); pend.delete(m.id); }
    if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' ')); };
  const send=(method,params={})=>new Promise(r=>{ pend.set(++id,r); ws.send(JSON.stringify({id,method,params})); });
  const ev=async x=>{ const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result?.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'file://'+path.join(ROOT,'play.html')});
  let ready=false; for(let i=0;i<120&&!ready;i++){ await sleep(250); try{ ready=await ev("!!document.getElementById('go')&&!document.getElementById('go').disabled&&!!window.__game"); }catch{} }
  await ev("document.getElementById('go').click()"); await sleep(2500);
  await ev(`(()=>{const g=window.__game,i=${+locoI}; if(!g.P.own.loco.includes(i)) g.P.own.loco.push(i); g.P.sel.loco=i; g.applyLook(); })()`); await sleep(1200);
  const stats=await ev(`(()=>{const g=window.__game,l=g.LOCOS[${+locoI}]; const cnt=o=>{ let tris=0,meshes=0; o.traverse(m=>{ if(!m.isMesh||!m.geometry) return; let v=true; for(let p=m;p&&p!==o.parent;p=p.parent) if(!p.visible) v=false; if(!v) return; meshes++; const ge=m.geometry, n=(ge.index?ge.index.count:ge.attributes.position.count)/3; tris+=n*(m.isInstancedMesh?m.count:1); }); return {tris:Math.round(tris),meshes}; };
    const out={eng:cnt(l.grp)}; const tg=${+locoI}===1?g.steam.tender:(l.tender&&l.tender.grp); if(tg) out.tender=cnt(tg); return JSON.stringify(out); })()`);
  console.log('loco',locoI,'stats',stats);
  fs.mkdirSync(outDir,{recursive:true});
  for(const v of viewsArg.split(',')){
    if(v==='fp'){ await ev("window.__game.setView(true)"); await sleep(1500); const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(outDir,`${prefix}-fp.png`),Buffer.from(r.data,'base64')); await ev("window.__game.setView(false)"); await sleep(600); continue; }
    const [p,t,fov]=VIEWS[v];
    const data=await ev(`(()=>{const g=window.__game,l=g.LOCOS[${+locoI}],T=THREE,grp=l.grp,scene=grp.parent,r=g.renderer; scene.updateMatrixWorld(true);
      if(${+locoI}===1&&g.steam.update) g.steam.update(${+thetaArg},0);
      const c=window.__shotCam||(window.__shotCam=new T.PerspectiveCamera(20,1,.5,5000)); const P=new T.Vector3(${p.join(',')}).applyMatrix4(grp.matrixWorld), L=new T.Vector3(${t.join(',')}).applyMatrix4(grp.matrixWorld);
      c.fov=${fov}; c.aspect=r.domElement.width/r.domElement.height; c.near=Math.max(.5,P.distanceTo(L)-22); c.far=6000; c.position.copy(P); c.up.set(0,1,0); c.lookAt(L); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      r.render(scene,c); return r.domElement.toDataURL('image/png'); })()`);
    fs.writeFileSync(path.join(outDir,`${prefix}-${v}.png`),Buffer.from(data.split(',')[1],'base64')); }
  if(errs.length) console.log('JS ERRORS:',errs.slice(0,5).join('\n'));
} finally { chrome.kill(); }
process.exit(0);
