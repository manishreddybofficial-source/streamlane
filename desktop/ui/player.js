'use strict';
const api=window.streamlane,$=id=>document.getElementById(id);let tabId=null,media={},dragging=false;
function time(n){n=Math.floor(n||0);const h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=String(n%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+s:m+':'+s;}
async function call(action,payload={}){const result=await api.call(action,{...payload,id:tabId});if(result?.error)$('status').textContent=result.error;}
function control(action,value){void call('media:control',{action,value});}
api.subscribe(state=>{
 tabId=state.playerTabId||tabId;if(!tabId)return;const t=state.tabs.find(t=>t.id===tabId);if(!t)return;
 media=t.media||{};$('title').textContent=t.title;$('current').textContent=time(media.current);$('duration').textContent=media.duration?time(media.duration):'LIVE';
 if(!dragging){$('seek').max=String(media.duration||100);$('seek').value=String(media.current||0);}
 $('seek').disabled=!media.duration;$('play').textContent=media.playing?'Ⅱ':'▶';
 if(document.activeElement!==$('volume'))$('volume').value=String(media.volume??1);
 $('mute').textContent=media.muted?'×':'♪';$('loop').classList.toggle('active',!!media.loop);$('top').classList.toggle('active',!!state.alwaysOnTop);
 if(document.activeElement!==$('speed'))$('speed').value=String(media.rate||1);
});
$('play').onclick=()=>control('toggle');$('rewind').onclick=()=>control('relative',-10);$('forward').onclick=()=>control('relative',10);
$('mute').onclick=()=>control('mute');$('loop').onclick=()=>control('loop');
$('volume').oninput=e=>control('volume',Number(e.target.value));$('speed').onchange=e=>control('rate',Number(e.target.value));
$('seek').onpointerdown=()=>{dragging=true;};$('seek').onchange=e=>{control('seek',Number(e.target.value));dragging=false;};$('seek').onpointerup=()=>{dragging=false;};
$('top').onclick=()=>call('media:top');$('return').onclick=()=>call('media:return');$('fullscreen').onclick=()=>call('media:fullscreen');
document.addEventListener('keydown',e=>{
 if(/INPUT|SELECT/.test(e.target.tagName))return;
 if([' ','ArrowLeft','ArrowRight','f','m'].includes(e.key))e.preventDefault();
 if(e.key===' ')control('toggle');if(e.key==='ArrowLeft')control('relative',-10);if(e.key==='ArrowRight')control('relative',10);
 if(e.key==='f')void call('media:fullscreen');if(e.key==='m')control('mute');
});
