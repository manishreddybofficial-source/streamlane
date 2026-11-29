import { useEffect, useRef, useState } from 'react';
import { api, publicHttps, time, type Video } from './library';
type Props = { video: Video; mode: 'youtube'|'community'; instance: string; resume: number; autoNext: boolean; onNext:()=>void; onProgress:(id:string,t:number)=>void; onFallback:()=>void; onTheater:()=>void };
export default function Player({video,mode,instance,resume,autoNext,onNext,onProgress,onFallback,onTheater}:Props) {
 const media=useRef<HTMLVideoElement>(null); const root=useRef<HTMLDivElement>(null); const [url,setUrl]=useState(''); const [error,setError]=useState(''); const [loading,setLoading]=useState(false); const [speed,setSpeed]=useState(1); const [loop,setLoop]=useState(false); const [caption,setCaption]=useState(''); const [notice,setNotice]=useState(''); const [current,setCurrent]=useState(0); const [tracks,setTracks]=useState<{label:string;url:string}[]>([]);
 const native=video.kind!=='youtube'||mode==='community';
 useEffect(()=>{setUrl('');setError('');setNotice('');setCurrent(0);setTracks([]);if(!native)return;
  if(video.kind!=='youtube'){setUrl(video.url||'');return;}
  const controller=new AbortController();setLoading(true);
  void api(instance,`videos/${video.id}`,controller.signal).then(data=>{
   if(controller.signal.aborted)return;
   const formats=Array.isArray(data.formatStreams)?data.formatStreams:[];
   const choices=formats.filter((f:{url?:string;type?:string})=>f.url&&media.current?.canPlayType(f.type||'video/mp4'));
   const chosen=choices.find((f:{resolution?:string})=>f.resolution==='720p')||choices[0];
   if(chosen){setUrl(publicHttps(chosen.url));setTracks(choices.map((f:{url:string;qualityLabel?:string;resolution?:string})=>({label:f.qualityLabel||f.resolution||'Standard',url:publicHttps(f.url)})));}
   else if(data.hlsUrl&&media.current?.canPlayType('application/vnd.apple.mpegurl'))setUrl(publicHttps(data.hlsUrl));
   else throw new Error('This source has no compatible direct stream for this browser. Use the YouTube player, a direct video file, or a source that supplies compatible streams.');
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Video source unavailable.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[video.id,video.url,native,instance]);
 useEffect(()=>()=>{if(caption)URL.revokeObjectURL(caption);},[caption]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{
  if(!native||!media.current||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target as HTMLElement)?.tagName)||(e.target as HTMLElement)?.isContentEditable)return;
  const m=media.current;const k=e.key.toLowerCase();
  if([' ','k','j','l','m','f','t','arrowleft','arrowright'].includes(k)||/^[0-9]$/.test(k))e.preventDefault();
  if(k===' '||k==='k'){if(m.paused)void m.play().catch(()=>setNotice('Press Play to start this video.'));else m.pause();}
  if(k==='j'||k==='arrowleft')m.currentTime=Math.max(0,m.currentTime-10);
  if(k==='l'||k==='arrowright')m.currentTime=Math.min(m.duration||Infinity,m.currentTime+10);
  if(k==='m')m.muted=!m.muted;
  if(k==='t')onTheater();
  if(k==='f')void root.current?.requestFullscreen().catch(()=>setNotice('Use the fullscreen button in the video controls.'));
  if(/^[0-9]$/.test(k)&&Number.isFinite(m.duration))m.currentTime=Number(k)/10*m.duration;
 };document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[native,onTheater]);
 const stamp=video.start ?? resume;
 const pip=async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else if(media.current&&document.pictureInPictureEnabled)await media.current.requestPictureInPicture();else setNotice('Picture-in-picture is not supported in this browser.');}catch{setNotice('Start playing first, then try picture-in-picture.');}};
 return <div className="player-wrap" ref={root}>
  <div className="screen">
   {!native?<iframe key={video.id} title={video.title} src={`https://www.youtube-nocookie.com/embed/${video.id}?playsinline=1&rel=0&start=${Math.floor(stamp||0)}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>:<video key={video.id} ref={media} src={url||undefined} controls playsInline autoPlay={autoNext} preload="metadata" loop={loop} onLoadedMetadata={()=>{const m=media.current;if(m){m.playbackRate=speed;if(stamp&&Number.isFinite(m.duration))m.currentTime=Math.min(stamp,Math.max(0,m.duration-1));}}} onTimeUpdate={()=>{const t=media.current?.currentTime||0;setCurrent(t);if(video.kind==='youtube'&&Math.floor(t)%5===0)onProgress(video.id,t);}} onEnded={()=>{if(autoNext&&!loop)onNext();}} onError={()=>{if(url)setError('The stream could not be played. It may be unavailable, expired, or use an unsupported codec.');}}>
    {caption&&<track key={caption} kind="captions" src={caption} srcLang="en" label="Your captions" default/>}
   </video>}
   {native&&(loading||error)&&<div className="player-state" role="status"><span className="state-icon">{loading?'◷':'!'}</span><h2>{loading?'Finding a playable stream':'Video source unavailable'}</h2><p>{loading?'Connecting to your selected source…':error}</p>{error&&video.kind==='youtube'&&<button className="primary" onClick={onFallback}>Use YouTube player</button>}</div>}
  </div>
  {native&&<div className="native-tools"><button onClick={()=>{if(media.current)media.current.currentTime=Math.max(0,media.current.currentTime-10);}} aria-label="Rewind 10 seconds">↶ 10s</button><button onClick={()=>{if(media.current)media.current.currentTime=Math.min(media.current.duration||Infinity,media.current.currentTime+10);}} aria-label="Forward 10 seconds">10s ↷</button><label>Speed<select value={speed} onChange={e=>{const n=+e.target.value;setSpeed(n);if(media.current)media.current.playbackRate=n;}}>{[.25,.5,.75,1,1.25,1.5,1.75,2].map(s=><option key={s} value={s}>{s}×</option>)}</select></label>{tracks.length>1&&<label>Quality<select value={url} onChange={e=>{if(media.current)onProgress(video.id,media.current.currentTime);setUrl(e.target.value);}}>{tracks.map((s,i)=><option value={s.url} key={i}>{s.label}</option>)}</select></label>}<button aria-pressed={loop} onClick={()=>setLoop(!loop)}>Loop {loop?'on':'off'}</button><button onClick={()=>void pip()}>Mini player</button><label className="file-label">Captions<input type="file" accept=".vtt,text/vtt" onChange={e=>{const f=e.target.files?.[0];if(f){if(f.size>5_000_000){setNotice('Caption files must be under 5 MB.');return;}setCaption(URL.createObjectURL(f));setNotice('Captions loaded. Enable CC in the video controls.');}}}/></label><span className="mono">{time(current)}</span></div>}
  <div className="player-caption"><span className="source-dot"/>{!native?'YouTube player · Ads may appear':video.kind==='local'?'Local file · Stays on this device':video.kind==='direct'?'Direct file · No ads inserted by Streamlane':'Community stream · Availability depends on the source'}{notice&&<span role="status">{notice}</span>}</div>
 </div>;
}
