const {_electron:electron}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
(async()=>{
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'streamlane-live-'));let app;
 const diagnostics=[];
 const report={url:'https://www.youtube.com/watch?v=jNQXAC9IVRw',checkedAt:new Date().toISOString(),playback:false,adVisible:null,blockedRequests:0,observation:''};
 try{
  app=await electron.launch({args:[path.join(__dirname,'..')],env:{...process.env,STREAMLANE_TEST:'1',STREAMLANE_TEST_PROFILE:profile},timeout:60000});
  app.on('window',page=>{page.on('pageerror',e=>diagnostics.push('script: '+e.message));page.on('requestfailed',r=>{if(diagnostics.length<30)diagnostics.push('request: '+r.url().slice(0,160)+' '+r.failure()?.errorText);});});
  const shell=await app.firstWindow();await shell.waitForFunction(async()=>window.streamlane&&(await window.streamlane.state()).tabs.length);
  await shell.evaluate(()=>window.streamlane.call('setting',{key:'autoPopout',value:false}));
  await shell.evaluate(url=>window.streamlane.call('navigate',{url}),report.url);
  let remote;
  for(let i=0;i<60;i++){remote=app.windows().find(p=>p.url().startsWith('https://www.youtube.com'));if(remote)break;await new Promise(r=>setTimeout(r,500));}
  if(!remote)throw new Error('YouTube did not load within 30 seconds');
  await remote.waitForLoadState('domcontentloaded',{timeout:30000}).catch(()=>{});
  const reject=remote.getByRole('button',{name:/Reject all/i});if(await reject.count())await reject.first().click({timeout:3000}).catch(()=>{});
  const play=remote.locator('.ytp-large-play-button');
  if(await play.count())await play.first().click({timeout:5000}).catch(()=>{});
  await remote.waitForFunction(()=>{const v=document.querySelector('video');return v&&!v.paused&&v.currentTime>2;},{},{timeout:20000}).catch(()=>{});
  Object.assign(report,await remote.evaluate(()=>{
   const v=document.querySelector('video'),ad=document.querySelector('.ad-showing,.ad-interrupting');
   const error=document.querySelector('.ytp-error-content-wrap,#error-screen,.yt-playability-error-supported-renderers');
   return {playback:!!v&&!v.paused&&v.currentTime>2,currentTime:v?.currentTime||0,adVisible:!!ad,observation:error?.textContent?.trim().slice(0,500)||document.title};
  }));
  report.blockedRequests=(await shell.evaluate(()=>window.streamlane.state())).shield.blocked;
  report.details=await remote.evaluate(()=>({url:location.href,title:document.title,ready:document.readyState,text:document.body?.innerText?.slice(0,2500),videos:document.querySelectorAll('video').length}));
  if(!report.playback){
    await shell.evaluate(()=>window.streamlane.call('shields:toggle'));
    await remote.waitForLoadState('domcontentloaded',{timeout:30000}).catch(()=>{});
    await remote.waitForFunction(()=>document.querySelector('video')?.readyState>1,{},{timeout:15000}).catch(()=>{});
    report.withShieldsOff=await remote.evaluate(()=>({url:location.href,title:document.title,ready:document.readyState,text:document.body?.innerText?.slice(0,2500),videos:document.querySelectorAll('video').length,videoReady:document.querySelector('video')?.readyState}));
  }
  report.diagnostics=diagnostics;
 }catch(e){report.observation=e.message;}
 finally{if(app)await app.close();await fs.rm(profile,{recursive:true,force:true});}
 await fs.writeFile(path.join(__dirname,'../youtube-smoke.json'),JSON.stringify(report,null,2));console.log('YOUTUBE_SMOKE '+JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1;});
