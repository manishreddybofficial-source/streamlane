'use strict';
// Runs as ordinary webpage JavaScript in a child frame. No Electron/Node APIs.
function embedded(action='read',value){
  const key='__streamlaneEmbeddedMedia_v1';
  let s=window[key];
  if(!s){
    s={previous:false,video:null,style:null,token:null};window[key]=s;
    window.addEventListener('message',event=>{
      if(!s.token||event.data?.streamlaneStage!==s.token)return;
      const child=[...document.querySelectorAll('iframe')].find(x=>x.contentWindow===event.source);
      if(child){focus(child);if(window.parent!==window)window.parent.postMessage({streamlaneStage:s.token},'*');}
    });
  }
  function focus(target){
    if(!target)return;
    for(const el of document.querySelectorAll('[data-sl-embed],[data-sl-parent]')){el.removeAttribute('data-sl-embed');el.removeAttribute('data-sl-parent');}
    target.setAttribute('data-sl-embed','');
    for(let el=target.parentElement;el;el=el.parentElement)el.setAttribute('data-sl-parent','');
    if(!s.style){s.style=document.createElement('style');document.documentElement.append(s.style);
      s.style.textContent='html,body{margin:0!important;overflow:hidden!important;background:#070b10!important}body *{visibility:hidden!important}[data-sl-parent]{transform:none!important;contain:none!important;clip-path:none!important;filter:none!important;opacity:1!important;overflow:visible!important}[data-sl-embed]{visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;object-fit:contain!important;z-index:2147483647!important;background:#070b10!important;border:0!important}';
    }
  }
  if(action==='arm'){s.token=value;return;}
  if(action==='unstage'){
    s.token=null;s.style?.remove();s.style=null;
    for(const el of document.querySelectorAll('[data-sl-embed],[data-sl-parent]')){el.removeAttribute('data-sl-embed');el.removeAttribute('data-sl-parent');}
    return;
  }
  const videos=[...document.querySelectorAll('video')].filter(v=>v.readyState>0);
  const v=videos.sort((a,b)=>Number(!b.paused)-Number(!a.paused)||b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  s.video=v;
  if(action==='stage'){s.token=value;focus(v);if(v&&window.parent!==window)window.parent.postMessage({streamlaneStage:s.token},'*');return;}
  if(action==='control'&&v){
    const n=Number(value.value),a=value.action;
    if(a==='toggle'){if(v.paused)void v.play().catch(()=>{});else v.pause();}
    if(a==='seek'&&Number.isFinite(n))v.currentTime=Math.max(0,Math.min(v.duration||Infinity,n));
    if(a==='relative'&&Number.isFinite(n))v.currentTime=Math.max(0,Math.min(v.duration||Infinity,v.currentTime+n));
    if(a==='volume'&&Number.isFinite(n)){v.volume=Math.max(0,Math.min(1,n));v.muted=false;}
    if(a==='rate'&&Number.isFinite(n))v.playbackRate=Math.max(.25,Math.min(4,n));
    if(a==='mute')v.muted=!v.muted;if(a==='loop')v.loop=!v.loop;
  }
  const playing=!!v&&!v.paused&&!v.ended;
  const started=playing&&!s.previous&&v.videoWidth>0&&v.clientWidth>=160&&v.clientHeight>=80;
  s.previous=playing;
  return {present:!!v,playing,started,userActivated:navigator.userActivation.hasBeenActive,current:v?.currentTime||0,duration:Number.isFinite(v?.duration)?v.duration:0,volume:v?.volume??1,rate:v?.playbackRate||1,muted:!!v?.muted,loop:!!v?.loop};
}
module.exports={embedded};
