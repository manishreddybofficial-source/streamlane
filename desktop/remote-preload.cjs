'use strict';
const {ipcRenderer,webFrame}=require('electron');
// No privileged functions are exposed to websites.
let rules={active:false,styles:'',scripts:[]};
try { rules=ipcRenderer.sendSync('page:rules'); } catch {}
if(rules.active){
  // The engine supplies one dependency-deduplicated bundle. A private scope and
  // uBO's expected map prevent global declarations from colliding across rules.
  for(const script of rules.scripts||[]){
    void webFrame.executeJavaScript('(()=>{const scriptletGlobals=new Map();\n'+script+'\n})()')
      .catch(error=>console.warn('Streamlane filter script:',error.message));
  }
}
let css;
const styleParts=new Set();
function applyStyles(text){
  if(!text||!document.documentElement||styleParts.has(text))return;
  styleParts.add(text);
  if(!css){css=document.createElement('style');css.dataset.streamlane='shields';document.documentElement.append(css);}
  css.textContent=[...styleParts].join('\n');
}

// Evaluate adblock-rust's typed procedural selectors without evaluating strings as code.
const proceduralHidden=new Set();
function textMatch(value,pattern){
  const regex=pattern.match(/^\/([\s\S]*)\/([gimsuy]*)$/);
  if(regex){try{return new RegExp(regex[1],regex[2].replace('g','')).test(value);}catch{return false;}}
  return value.includes(pattern.replace(/^["']|["']$/g,''));
}
function proceduralNodes(operators){
  let nodes=[document];
  for(const op of operators){
    const arg=op.arg||'';
    if(op.type==='css-selector')nodes=nodes.flatMap(node=>{
      try{return [...node.querySelectorAll(/^\s*[>+~]/.test(arg)?':scope '+arg:arg)];}catch{return [];}
    });
    else if(op.type==='has-text')nodes=nodes.filter(n=>textMatch(n.textContent||'',arg));
    else if(op.type==='min-text-length')nodes=nodes.filter(n=>(n.textContent||'').length>=Number(arg));
    else if(op.type==='matches-path')nodes=textMatch(location.pathname+location.search,arg)?nodes:[];
    else if(op.type==='matches-attr'){
      const match=arg.match(/^([^=]+)(?:=(.*))?$/);nodes=nodes.filter(n=>match&&[...n.attributes||[]].some(a=>textMatch(a.name,match[1])&&(match[2]===undefined||textMatch(a.value,match[2]))));
    }else if(op.type.startsWith('matches-css')){
      const at=arg.indexOf(':');if(at<0)return [];
      const pseudo=op.type==='matches-css-before'?'::before':op.type==='matches-css-after'?'::after':null;
      nodes=nodes.filter(n=>n.nodeType===1&&textMatch(getComputedStyle(n,pseudo).getPropertyValue(arg.slice(0,at).trim()),arg.slice(at+1).trim()));
    }else if(op.type==='upward'){
      nodes=nodes.map(n=>{if(/^\d+$/.test(arg)){for(let i=0;i<Math.min(Number(arg),256)&&n;i++)n=n.parentElement;return n;}return n.parentElement?.closest(arg);}).filter(Boolean);
    }else if(op.type==='xpath'){
      nodes=nodes.flatMap(n=>{const out=[];try{const r=document.evaluate(arg,n,null,XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,null);for(let i=0;i<Math.min(r.snapshotLength,500);i++){const e=r.snapshotItem(i);if(e.nodeType===1)out.push(e);}}catch{}return out;});
    }else return [];
    nodes=[...new Set(nodes)].slice(0,500);
  }
  return nodes.filter(n=>n.nodeType===1);
}
function applyProcedural(){
  const hidden=new Set();
  for(const text of rules.procedural||[]){
    try{
      const rule=JSON.parse(text),nodes=proceduralNodes(rule.selector||[]);
      for(const node of nodes){
        const action=rule.action;
        if(!action){node.setAttribute('data-sl-procedural','');hidden.add(node);}
        else if(action.type==='remove')node.remove();
        else if(action.type==='style')node.style.cssText+=';'+action.arg;
        else if(action.type==='remove-attr')node.removeAttribute(action.arg);
        else if(action.type==='remove-class')node.classList.remove(action.arg);
      }
    }catch{}
  }
  for(const node of proceduralHidden)if(!hidden.has(node))node.removeAttribute('data-sl-procedural');
  proceduralHidden.clear();for(const node of hidden)proceduralHidden.add(node);
}

let video=null,playerMode=false,stageStyle=null,lastPlaying=false,lastSent=0,stageToken=null;
function selectVideo(){
  const videos=[...document.querySelectorAll('video')];
  return videos.filter(v=>v.readyState>0).sort((a,b)=>Number(b===video)-Number(a===video)||Number(!b.paused)-Number(!a.paused)||(b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight))[0]||null;
}
function paintStage(target=video){
  if(!playerMode||!target)return;
  for(const el of document.querySelectorAll('[data-sl-video],[data-sl-ancestor]')){el.removeAttribute('data-sl-video');el.removeAttribute('data-sl-ancestor');}
  target.setAttribute('data-sl-video','');
  let el=target.parentElement;
  while(el){el.setAttribute('data-sl-ancestor','');el=el.parentElement;}
  if(!stageStyle){
    stageStyle=document.createElement('style');document.documentElement.append(stageStyle);
    stageStyle.textContent='html,body{background:#070b10!important;margin:0!important;overflow:hidden!important}body *{visibility:hidden!important} [data-sl-ancestor]{transform:none!important;contain:none!important;clip-path:none!important;filter:none!important;opacity:1!important;overflow:visible!important} [data-sl-video]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;object-fit:contain!important;z-index:2147483647!important;background:#070b10!important}';
  }
}
function youtubeAds(){
  if(!rules.active||!/(^|\.)youtube\.com$/.test(location.hostname))return false;
  const player=document.querySelector('#movie_player');
  const ad=player?.classList.contains('ad-showing')||player?.classList.contains('ad-interrupting');
  if(ad){
    const skip=document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern');
    if(skip)skip.click();
    const v=player.querySelector('video');
    if(v&&Number.isFinite(v.duration)&&v.duration>0&&v.duration<180)try{v.currentTime=v.duration;}catch{}
  }
  return !!ad;
}
function report(){
  const next=selectVideo();
  if(next!==video){video=next;paintStage();}
  const ad=youtubeAds();
  const playing=!!video&&!video.paused&&!video.ended;
  const now=Date.now();
  if(now-lastSent<450&&playing===lastPlaying)return;
  lastSent=now;
  const visible=!!video&&video.videoWidth>0&&video.clientWidth>=160&&video.clientHeight>=80;
  ipcRenderer.send('page:media',{present:!!video,playing,current:video?.currentTime||0,duration:Number.isFinite(video?.duration)?video.duration:0,volume:video?.volume??1,muted:!!video?.muted,rate:video?.playbackRate||1,loop:!!video?.loop,title:document.title.slice(0,300),started:playing&&!lastPlaying&&visible&&!ad,userActivated:navigator.userActivation.hasBeenActive});
  lastPlaying=playing&&!ad;
}
ipcRenderer.on('page:stage-token',(_e,token)=>{stageToken=token;});
window.addEventListener('message',event=>{
  if(!stageToken||event.data?.streamlaneStage!==stageToken)return;
  const frame=[...document.querySelectorAll('iframe')].find(el=>el.contentWindow===event.source);
  if(!frame)return;
  playerMode=true;paintStage(frame);
  if(window.parent!==window)window.parent.postMessage({streamlaneStage:stageToken},'*');
});
ipcRenderer.on('page:stage',(_e,value)=>{
  playerMode=!!value;
  if(playerMode){
    stageToken=value.token;video=selectVideo();paintStage();
    if(window.parent!==window)window.parent.postMessage({streamlaneStage:stageToken},'*');
  }
  else {stageToken=null;stageStyle?.remove();stageStyle=null;for(const el of document.querySelectorAll('[data-sl-video],[data-sl-ancestor]')){el.removeAttribute('data-sl-video');el.removeAttribute('data-sl-ancestor');}}
});
ipcRenderer.on('page:control',(_e,command)=>{
  video=selectVideo();if(!video)return;
  const n=Number(command.value);
  if(command.action==='toggle'){if(video.paused)void video.play().catch(()=>{});else video.pause();}
  if(command.action==='seek'&&Number.isFinite(n))video.currentTime=Math.max(0,Math.min(video.duration||Infinity,n));
  if(command.action==='relative'&&Number.isFinite(n))video.currentTime=Math.max(0,Math.min(video.duration||Infinity,video.currentTime+n));
  if(command.action==='volume'&&Number.isFinite(n)){video.volume=Math.max(0,Math.min(1,n));video.muted=false;}
  if(command.action==='rate'&&Number.isFinite(n))video.playbackRate=Math.max(.25,Math.min(4,n));
  if(command.action==='mute')video.muted=!video.muted;
  if(command.action==='loop')video.loop=!video.loop;
  report();
});
document.addEventListener('DOMContentLoaded',()=>{
  applyStyles(rules.styles);
  if(rules.active){applyStyles('[data-sl-procedural]{display:none!important}');applyProcedural();}
  if(rules.active){
    if(/(^|\.)youtube\.com$/.test(location.hostname))applyStyles((rules.styles||'')+'\nytd-ad-slot-renderer,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer,.ytp-ad-overlay-container{display:none!important}');
    let scheduled=false;
    const observe=()=>{if(scheduled)return;scheduled=true;setTimeout(()=>{
      scheduled=false;applyProcedural();
      const classes=new Set(),ids=[];
      for(const e of document.querySelectorAll('[class],[id]')){if(classes.size>2000)break;for(const c of e.classList)classes.add(c);if(e.id&&ids.length<2000)ids.push(e.id);}
      ipcRenderer.invoke('page:cosmetics',{classes:[...classes],ids}).then(result=>{if(result?.styles)applyStyles(result.styles);}).catch(()=>{});
    },1500);};
    const observer=new MutationObserver(observe);observer.observe(document.documentElement,{childList:true,subtree:true});observe();
  }
  document.addEventListener('play',report,true);document.addEventListener('pause',report,true);
  setInterval(report,600);report();
});
