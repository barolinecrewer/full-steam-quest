// Measures how loud the music is next to the engine. Usage: node tools/music-levels.mjs  (after python3 build.py; CHROME and CDP_PORT as for the tests)
// It swaps the page's sound engine for an offline one that is stepped in time with the real clock, so the game plays normally for 30 seconds while every sample is kept.
// Runs: the train driving with the music off, with it Soft and with it On; then the music alone for each sky through the same master volume and compressor.
// Prints peak and RMS in dBFS for each, and fails if anything clips or the music is not well under the engine.
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const ROOT=path.dirname(path.dirname(new URL(import.meta.url).pathname)), URL_='file://'+path.join(ROOT,'docs/play.html'), PORT=+(process.env.CDP_PORT||9335), SECS=+(process.argv[2]||30), WAV=process.argv[3];   // a folder as the second argument also saves the mixes and both starter engine demos
const chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port='+PORT,'--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'fsq-mus-')),'--window-size=1200,700','--use-angle=metal','--enable-gpu','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let failed=0;
const STATS=`buf=>{ let pk=0, sum=0, n=0, loud=0; const win=Math.floor(buf.sampleRate*.4); for(let c=0;c<buf.numberOfChannels;c++){ const d=buf.getChannelData(c); let w=0; for(let i=0;i<d.length;i++){ const x=d[i], a=Math.abs(x); if(a>pk) pk=a; sum+=x*x; n++; w+=x*x; if(i>=win){ w-=d[i-win]*d[i-win]; if(w/win>loud) loud=w/win; } } }
  const db=v=>v>0?+(20*Math.log10(v)).toFixed(1):-120; return {peak:db(pk),rms:db(Math.sqrt(sum/n)),loudest:db(Math.sqrt(loud))}; }`;
const WAVE=`buf=>{ const n=buf.length, ch=buf.numberOfChannels, b=new DataView(new ArrayBuffer(44+n*ch*2)), put=(o,s)=>{ for(let i=0;i<s.length;i++) b.setUint8(o+i,s.charCodeAt(i)); };
  put(0,'RIFF'); b.setUint32(4,36+n*ch*2,true); put(8,'WAVEfmt '); b.setUint32(16,16,true); b.setUint16(20,1,true); b.setUint16(22,ch,true); b.setUint32(24,buf.sampleRate,true); b.setUint32(28,buf.sampleRate*ch*2,true); b.setUint16(32,ch*2,true); b.setUint16(34,16,true); put(36,'data'); b.setUint32(40,n*ch*2,true);
  const d=[]; for(let c=0;c<ch;c++) d.push(buf.getChannelData(c)); for(let i=0,o=44;i<n;i++) for(let c=0;c<ch;c++,o+=2) b.setInt16(o,Math.max(-1,Math.min(1,d[c][i]))*32767,true);
  const u=new Uint8Array(b.buffer); let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); }`;
const keep=(wav,s)=>{ if(wav&&s.wav){ fs.mkdirSync(WAV,{recursive:true}); fs.writeFileSync(path.join(WAV,wav),Buffer.from(s.wav,'base64')); } delete s.wav; return s; };
try{
  let tabs; for(let i=0;i<40;i++){ await sleep(250); try{ tabs=await (await fetch('http://127.0.0.1:'+PORT+'/json')).json(); if(tabs.length) break; }catch{} }
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  let id=0; const pend=new Map(), errs=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result||m.error); pend.delete(m.id); } if(m.method==='Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text); };
  const send=(method,params={})=>new Promise(r=>{ pend.set(++id,r); ws.send(JSON.stringify({id,method,params})); });
  const ev=async x=>{ const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text); return r.result?.value; };
  await send('Runtime.enable'); await send('Page.enable');
  const load=async()=>{ await send('Page.navigate',{url:URL_}); let ready=false; for(let i=0;i<160&&!ready;i++){ await sleep(250); ready=await ev("!!document.getElementById('go')&&!document.getElementById('go').disabled&&!!window.__game&&!!window.__gameMusic").catch(()=>false); } if(!ready) throw new Error('page did not load'); };
  // the whole game, recorded: level 0 off, 1 soft, 2 on; drive true holds the throttle open
  const record=async(level,drive,wav,engine=null)=>{ await load(); return keep(wav,await ev(`(async()=>{ const g=__game, sr=44100, ctx=new OfflineAudioContext(2,sr*${SECS},sr); window.AudioContext=function(){ return ctx; };
    g.H.justRide=true; g.H.musicOff=${level===0}; g.H.musicLoud=${level===2}; document.getElementById('go').click(); await new Promise(r=>setTimeout(r,300)); g.input.power=${drive};
    const engine=${engine}; let topSpeed=0;
    if(engine!==null){ g.P.sel.loco=engine; g.applyLook(); }
    const t0=performance.now(); for(let t=1/30;t<${SECS};t+=1/30) ctx.suspend(t).then(async()=>{ const w=t0+t*1000-performance.now(); if(w>0) await new Promise(r=>setTimeout(r,w));
      if(engine!==null){
        const phase=t/${SECS};
        g.input.horn=phase>.07&&phase<.16;
        g.input.power=phase>.18&&phase<.57;
        g.input.brake=phase>.64;
        topSpeed=Math.max(topSpeed,Math.abs(g.G.v));
      }
      ctx.resume(); });
    const buf=await ctx.startRendering(), s=(${STATS})(buf); s.mph=Math.round((engine===null?Math.abs(g.G.v):topSpeed)*2.237); s.music=__gameMusic.state().on; s.loco='engine '+g.P.sel.loco+' ('+((g.LOCOS[g.P.sel.loco]||{}).kind||'?')+')'; if(${!!wav}) s.wav=(${WAVE})(buf); return s; })()`)); };
  // the music alone: same master volume (0.7) and compressor as the game, the given bus level, one sky
  const alone=async(mood,level,wav)=>keep(wav,await ev(`(async()=>{ const sr=44100, ctx=new OfflineAudioContext(2,sr*${SECS},sr), nb=ctx.createBuffer(1,sr*2,sr), d=nb.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    const master=ctx.createGain(), comp=ctx.createDynamicsCompressor(); master.gain.value=.7; comp.threshold.value=-18; comp.knee.value=20; comp.ratio.value=4; comp.attack.value=.005; comp.release.value=.22; master.connect(comp); comp.connect(ctx.destination);
    const m=__gameMusic.make(ctx,master,nb,()=>${mood}); let most=0; m.ctl(${level},0); m.run(.5); for(let t=.25;t<${SECS};t+=.25) ctx.suspend(t).then(()=>{ m.ctl(${level},0); m.run(t+.5); most=Math.max(most,m.live()); ctx.resume(); });
    const buf=await ctx.startRendering(), s=(${STATS})(buf); s.mostNodes=most; s.made=m.made(); m.stop(true); if(${!!wav}) s.wav=(${WAVE})(buf); return s; })()`));
  const show=(name,s)=>console.log(name.padEnd(34),'peak',String(s.peak).padStart(6),'dBFS  rms',String(s.rms).padStart(6),'dBFS  loudest 0.4 s',String(s.loudest).padStart(6),'dBFS',s.mph!==undefined?' '+s.mph+' mph, '+s.loco:'','');
  const check=(ok,msg)=>{ if(!ok) failed++; console.log((ok?'  ok   ':'  FAIL ')+msg); };
  console.log(SECS+' second renders at 44.1 kHz');
  const drv=await record(0,true); show('driving, music off',drv);
  const soft=await record(1,true); show('driving, music Soft',soft);
  const loud=await record(2,true,WAV&&'driving-music-on.wav'); show('driving, music On',loud);
  const idle=await record(0,false); show('standing, music off',idle);
  const idleOn=await record(2,false,WAV&&'standing-music-on.wav'); show('standing, music On',idleOn);
  const names=['day','sunset','night','snow'], on=[], sf=[], LV=await ev('__gameMusic.levels');
  for(let m=0;m<4;m++){ const s=await alone(m,LV[2],WAV&&'music-'+names[m]+'.wav'); on.push(s); show('music alone, On, '+names[m],s); }
  for(let m=0;m<4;m++){ const s=await alone(m,LV[1]); sf.push(s); show('music alone, Soft, '+names[m],s); }
  const worst=Math.max(...on.map(s=>s.rms)), worstS=Math.max(...sf.map(s=>s.rms)), pk=Math.max(idleOn.peak,...on.map(s=>s.peak));
  check(soft.music&&loud.music&&!drv.music,'music was playing in the Soft and On runs and not in the off run');
  check(pk<=-3,'highest peak with the music On, alone or over a standing engine, is '+pk+' dBFS (limit -3)');
  check(loud.peak<=drv.peak+1,'driving peak is '+loud.peak+' dBFS with the music On and '+drv.peak+' without (the engine sets it, through the game\'s limiter)');
  check(worst<=drv.rms-8,'music On alone is at most '+worst+' dBFS rms, '+(drv.rms-worst).toFixed(1)+' dB under the engine driving ('+drv.rms+')');
  check(worstS<=drv.rms-12,'music Soft alone is at most '+worstS+' dBFS rms, '+(drv.rms-worstS).toFixed(1)+' dB under the engine driving');
  check(loud.rms-drv.rms<1.5,'turning the music On changes the driving mix by '+(loud.rms-drv.rms).toFixed(1)+' dB');
  if(WAV){
    for(const [engine,name] of [[0,'diesel'],[1,'titan']]){
      const mix=await record(0,false,name+'.wav',engine);
      show(name+' idle, horn, power, brakes',mix);
      check(mix.mph>0&&mix.peak<0&&mix.rms>-40,name+' moved and produced audio without clipping');
    }
  }
  check(errs.length===0,'JS errors: '+errs.length+' '+errs.slice(0,3).join(' | '));
} finally { chrome.kill(); }
process.exit(failed?1:0);
