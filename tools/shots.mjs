// Close-up renders of the diesels and freight cars, plus triangle and draw-call counts for a whole train.
// Usage: CHROME=/path/to/chrome-headless-shell CDP_PORT=9423 node tools/shots.mjs <out-dir> [tag] [only]
//   tag is put in front of each file name (for example "before" or "after"); only is a comma list of shot names to limit the run.
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const [out,tag='shot',only='']=process.argv.slice(2); if(!out){ console.error('need an output directory'); process.exit(1); }
fs.mkdirSync(out,{recursive:true});
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))), url='file://'+root+'/docs/play.html', port=process.env.CDP_PORT||9423, W=1600, H=900;
const chrome=spawn(process.env.CHROME,['--headless=new','--remote-debugging-port='+port,'--user-data-dir=/tmp/fsq-shots-'+Date.now(),`--window-size=${W},${H}`,'--use-angle=metal','--enable-gpu','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
  let tabs; for(let i=0;i<40;i++){ await sleep(250); try{ tabs=await (await fetch('http://127.0.0.1:'+port+'/json')).json(); if(tabs.length) break; }catch{} }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend=new Map(), errs=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result||m.error); pend.delete(m.id); }
    if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' ')); };
  const send=(method,params={})=>new Promise(r=>{ pend.set(++id,r); ws.send(JSON.stringify({id,method,params})); });
  const ev=async x=>{ const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) errs.push('eval: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text)); return r.result?.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});
  let ready=false; for(let i=0;i<160&&!ready;i++){ await sleep(250); ready=await ev("!!document.getElementById('go')&&!document.getElementById('go').disabled&&!!window.__game"); }
  await ev("document.getElementById('go').click()"); await sleep(2500);
  // helper inside the page: render one frame from a camera placed relative to a vehicle, return a PNG data URL and the renderer's counts
  await ev(`(()=>{ const g=window.__game, T=THREE; window.__shot={
    setup(li,cargo,ncars){ g.P.sel.loco=li; g.P.sel.units=0; if(ncars!==undefined) g.P.sel.cars=ncars; for(let i=0;i<5;i++) g.G.cargo[i]=cargo[i%cargo.length]; g.G.v=0; if(g.SKY.mode!==0) g.setSky(0,true); g.applyLook(); g.cars.forEach(c=>{ c.userData.cargo.visible=true; }); for(let i=0;i<3;i++) g.step(.016); g.cars.forEach(c=>{ c.userData.cargo.visible=true; }); },
    
    target(what){ if(what==='loco') return g.LOCOS[g.P.sel.loco].grp; if(what==='caboose') return g.caboose; if(what==='ai') return g.AI_TRAIN.loco; if(what==='aicar') return g.AI_TRAIN.cars[1]; return g.cars[+what]; },
    snap(what,off,look,fov,studio){ const o=this.target(what); let sc=o; while(sc.parent) sc=sc.parent; g.cars.forEach(c=>{ if(c.visible) c.userData.cargo.visible=true; }); o.updateMatrixWorld(true);
      const cam=new T.PerspectiveCamera(fov,${W}/${H},.3,4000), p=new T.Vector3(off[0],off[1],off[2]).applyMatrix4(o.matrixWorld), q=new T.Vector3(look[0],look[1],look[2]).applyMatrix4(o.matrixWorld);
      cam.position.copy(p); cam.lookAt(q); cam.updateMatrixWorld(true);
      // studio: hide the scenery, keep the lights and the trains, and lay a plain pair of rails and a grey floor under the subject
      const keep=new Set([g.caboose,...g.cars,g.AI_TRAIN.loco,g.AI_TRAIN.cab,...g.AI_TRAIN.cars]); for(const l of g.LOCOS){ if(l.grp) keep.add(l.grp); if(l.tender) keep.add(l.tender.grp); }
      const hid=[], bg=sc.background, fog=sc.fog; let rig=null;
      if(studio){ for(const c of sc.children){ if(c.visible&&!c.isLight&&!keep.has(c)&&!(c.parent===sc&&c.type==='Object3D')){ c.visible=false; hid.push(c); } } sc.background=new T.Color(0x8fa3b5); sc.fog=null;
        rig=new T.Group(); const mr=new T.MeshStandardMaterial({color:0x6a625a,roughness:.5,metalness:.7}), mf=new T.MeshStandardMaterial({color:0x77746c,roughness:1,metalness:0});
        for(const z of [-.7525,.7525]){ const r=new T.Mesh(new T.BoxGeometry(400,.17,.07),mr); r.position.set(0,-.085,z); rig.add(r); } const f=new T.Mesh(new T.BoxGeometry(600,.1,300),mf); f.position.y=-.5; f.receiveShadow=true; rig.add(f);
        rig.position.copy(o.position); rig.rotation.y=o.rotation.y; sc.add(rig); }
      const r=g.renderer, old=r.getRenderTarget(); r.setRenderTarget(null); r.info.autoReset=true; r.shadowMap.needsUpdate=true; r.render(sc,cam); const info={calls:r.info.render.calls,tris:r.info.render.triangles}; const url=r.domElement.toDataURL('image/png'); r.setRenderTarget(old);
      if(studio){ sc.remove(rig); for(const c of hid) c.visible=true; sc.background=bg; sc.fog=fog; }
      return {url,info}; },
    count(o){ let tris=0, meshes=0; o.traverse(c=>{ if(c.isMesh&&c.visible){ let v=c; let vis=true; while(v){ if(!v.visible){ vis=false; break; } v=v.parent; } if(!vis) return; meshes++; const ge=c.geometry; tris+=(ge.index?ge.index.count:ge.attributes.position.count)/3; } }); return {tris:Math.round(tris),meshes}; } }; })()`);
  const idx={container:0,lumber:1,logs:2,crates:3,coils:4,pipes:5,gravel:8,coal:9,milk:16,fuel:17};   // positions in the game's CARGO list
  const shots=[], want=only?only.split(','):null, add=(name,li,cargo,what,off,look,fov,studio=1)=>{ if(!want||want.some(w=>name.startsWith(w))) shots.push({name,li,cargo,what,off,look,fov,studio}); };
  const mix=[idx.container,idx.container,idx.coal,idx.fuel,idx.lumber];
  for(const [nm,li,half] of [['sd40',0,11],['widecab',15,11],['estar',3,12],['switcher',20,8]]){
    add(nm+'-side',li,mix,'loco',[0,2.6,95],[0,2.5,0],half>10?8.2:6.2);
    add(nm+'-front34',li,mix,'loco',[30,7,17],[1,2.2,0],half>10?19:15);
    add(nm+'-rear34',li,mix,'loco',[-30,7,17],[-1,2.2,0],half>10?19:15);
    add(nm+'-truck',li,mix,'loco',[nm==='switcher'?4:6.5,1.6,14],[nm==='switcher'?4:6.5,1.1,0],17);
  }
  add('car-container-side',0,mix,'0',[0,2.4,80],[0,2.4,0],7.6);
  add('car-boxcar-side',0,mix,'1',[0,2.4,80],[0,2.4,0],7.6);
  add('car-boxcar-34',0,mix,'1',[22,6,14],[0,2,0],19);
  add('car-gondola-side',0,mix,'2',[0,2.4,80],[0,2.4,0],7.6);
  add('car-gondola-34',0,mix,'2',[22,6,14],[0,2,0],19);
  add('car-tank-side',0,mix,'3',[0,2.4,80],[0,2.4,0],7.6);
  add('car-tank-34',0,mix,'3',[22,6,14],[0,2,0],19);
  add('car-lumber-side',0,mix,'4',[0,2.4,80],[0,2.4,0],7.6);
  add('car-truck',0,mix,'1',[5.7,1.3,9],[5.7,.8,0],17);
  add('coupling',0,mix,'1',[8.4,2.2,10],[8.4,1.0,0],22);
  add('caboose-side',0,mix,'caboose',[0,2.6,70],[0,2.5,0],7.6);
  add('caboose-rear34',0,mix,'caboose',[-20,6,13],[0,2,0],19);
  add('caboose-front34',0,mix,'caboose',[20,6,13],[0,2,0],19);
  add('train-side',0,mix,'1',[14,9,150],[14,2,0],22);
  add('train-34',0,mix,'0',[75,16,45],[-8,2,0],26);
  add('train-world',0,mix,'0',[40,9,28],[-6,2,0],30,0);
  add('ai-loco',0,mix,'ai',[30,7,17],[1,2.2,0],19);
  add('ai-car',0,mix,'aicar',[22,6,14],[0,2,0],19);
  for(const [nm,li] of [['zombie',4],['unicorn',5],['army',6],['shark',12],['star',13],['dragon',14],['rex',7],['plow',18]]) add('skin-'+nm,li,mix,'loco',[30,7,17],[1,2.4,0],19);
  let cur=null;
  for(const s of shots){ const key=s.li+'|'+s.cargo.join(','); if(key!==cur){ await ev(`__shot.setup(${s.li},${JSON.stringify(s.cargo)},1)`); await sleep(700); cur=key; }
    const what=/^\d$/.test(s.what)?s.what:`'${s.what}'`; const r=await ev(`__shot.snap(${JSON.stringify(s.what)},${JSON.stringify(s.off)},${JSON.stringify(s.look)},${s.fov},${s.studio})`);
    if(!r){ console.log('FAILED',s.name); continue; } fs.writeFileSync(path.join(out,tag+'-'+s.name+'.png'),Buffer.from(r.url.split(',')[1],'base64')); console.log(s.name,JSON.stringify(r.info)); }
  // the view from the cab of each diesel, as the game itself draws it
  if(!want||want.includes('cab')) for(const [nm,li] of [['sd40',0],['widecab',15],['estar',3],['switcher',20]]){ await ev(`__shot.setup(${li},${JSON.stringify(mix)},1); window.__game.setView(true)`); await sleep(1200);
    const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(out,tag+'-cab-'+nm+'.png'),Buffer.from(r.data,'base64')); await ev('window.__game.setView(false)'); console.log('cab-'+nm); }
  // counts: per vehicle, and one frame of the whole player train seen from the side
  await ev(`__shot.setup(0,${JSON.stringify(mix)},1)`); await sleep(500);
  const cnt=await ev(`(()=>{ const g=window.__game, o={}; for(const [n,i] of [['sd40',0],['widecab',15],['estar',3],['switcher',20]]){ const l=g.ensureLoco(i); const v=l.grp.visible; l.grp.visible=true; o[n]=__shot.count(l.grp); l.grp.visible=v; } g.cars.forEach((c,i)=>{ if(c.visible){ c.userData.cargo.visible=true; o['car'+i]=__shot.count(c); } }); o.caboose=__shot.count(g.caboose); o.aiLoco=__shot.count(g.AI_TRAIN.loco); o.aiCar=__shot.count(g.AI_TRAIN.cars[0]); o.frame=__shot.snap('1',[14,9,150],[14,2,0],26,0).info; o.studio=__shot.snap('1',[14,9,150],[14,2,0],26,1).info; return JSON.stringify(o); })()`);
  console.log('counts',cnt); fs.writeFileSync(path.join(out,tag+'-counts.json'),cnt||'{}');
  console.log('errors:',errs.length,errs.slice(0,8));
} finally { chrome.kill(); }
