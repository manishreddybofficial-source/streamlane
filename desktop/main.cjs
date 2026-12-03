'use strict';
const {app,BrowserWindow,WebContentsView,ipcMain,session,dialog,Menu,net,protocol}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const {HOME,address,webURL,host,number,mediaCommand}=require('./core.cjs');
const {Shields}=require('./shields.cjs');
const {embedded}=require('./embedded.cjs');
const frameCode=(action,value)=>'('+embedded.toString()+')('+JSON.stringify(action)+','+JSON.stringify(value??null)+')';
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{scheme:'streamlane-media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
if(process.env.STREAMLANE_TEST_PROFILE)app.setPath('userData',process.env.STREAMLANE_TEST_PROFILE);
let win,profile,shield,webSession,activeId,saveTimer,stateTimer,quitting=false,panel=false;
const tabs=new Map(),players=new Map(),localFiles=new Map(),downloads=[];
const defaults={autoPopout:true,restoreTabs:true,bookmarks:[],history:[],disabled:[],savedTabs:[]};
let settings={...defaults};
const shellPath=path.join(__dirname,'ui','index.html');
const playerPath=path.join(__dirname,'ui','player.html');
const shellUrl=pathToFileURL(shellPath).href;
const playerUrl=pathToFileURL(playerPath).href;
function save(){
  clearTimeout(saveTimer);saveTimer=setTimeout(()=>{void persist();},350);
}
async function persist(){
  settings.disabled=[...shield.disabled];
  settings.savedTabs=[...tabs.values()].map(t=>webURL(t.url)||HOME).slice(0,30);
  await fs.mkdir(profile,{recursive:true});
  await fs.writeFile(path.join(profile,'settings.tmp'),JSON.stringify(settings));
  await fs.rename(path.join(profile,'settings.tmp'),path.join(profile,'settings.json'));
}
function snapshot(){
  return {activeId,tabs:[...tabs.values()].map(t=>({
    id:t.id,title:t.title,url:t.url,loading:t.loading,error:t.error,
    canBack:t.view?.webContents.navigationHistory.canGoBack()||false,
    canForward:t.view?.webContents.navigationHistory.canGoForward()||false,
    blocked:shield?.counts.get(t.view?.webContents.id)||0,
    protected:shield?.enabled(t.url)??true,detached:players.has(t.id),media:t.media||null
  })),settings:{autoPopout:settings.autoPopout,restoreTabs:settings.restoreTabs},bookmarks:settings.bookmarks,history:settings.history.slice(0,200),downloads:downloads.map(({item,...d})=>d),shield:shield?.state||{},version:app.getVersion()};
}
function sendState(){
  if(stateTimer)return;stateTimer=setTimeout(()=>{
    stateTimer=null;layout();const state=snapshot();
    if(win&&!win.isDestroyed())win.webContents.send('browser:state',state);
    for(const [id,p] of players)if(!p.isDestroyed())p.webContents.send('browser:state',{...state,playerTabId:id,alwaysOnTop:p.isAlwaysOnTop()});
  },80);
}
function trusted(event){
  const url=event.senderFrame?.url;
  return event.senderFrame===event.sender.mainFrame&&
    ((win&&event.sender===win.webContents&&url===shellUrl)||
     ([...players.values()].some(p=>!p.isDestroyed()&&p.webContents===event.sender)&&url===playerUrl));
}
function pageTab(event){return [...tabs.values()].find(t=>t.view?.webContents===event.sender&&event.sender.session===webSession);}
function layout(){
  if(!win||win.isDestroyed())return;
  const [width,height]=win.getContentSize();
  for(const t of tabs.values()){
    if(!t.view||players.has(t.id))continue;
    t.view.setVisible(t.id===activeId&&!panel&&!t.error);
    t.view.setBounds({x:60,y:104,width:Math.max(0,width-70),height:Math.max(0,height-114)});
  }
}
function playerLayout(id){
  const p=players.get(id),t=tabs.get(id);if(!p||p.isDestroyed()||!t?.view)return;
  const [w,h]=p.getContentSize();t.view.setBounds({x:0,y:52,width:w,height:Math.max(0,h-172)});t.view.setVisible(true);
}
function handleKeys(contents){
  contents.on('before-input-event',(e,input)=>{
    if(input.type!=='keyDown')return;
    const mod=input.control||input.meta;const k=input.key.toLowerCase();
    const detached=[...tabs.values()].find(t=>t.view?.webContents===contents&&players.has(t.id));
    if(detached&&!mod&&!input.alt&&[' ','arrowleft','arrowright','f','m','escape'].includes(k)){
      e.preventDefault();const p=players.get(detached.id);
      if(k==='f')p.setFullScreen(!p.isFullScreen());
      else if(k==='escape')p.setFullScreen(false);
      else if(detached.mediaFrame)controlMedia(detached,k===' '?{action:'toggle'}:k==='m'?{action:'mute'}:{action:'relative',value:k==='arrowleft'?-10:10});
      return;
    }
    if(mod&&['l','t','w'].includes(k)){
      e.preventDefault();
      if(k==='l'){win.focus();win.webContents.send('browser:focus-address');}
      if(k==='t')createTab();
      if(k==='w')closeTab(activeId);
    }
    if(mod&&input.shift&&k==='p'){e.preventDefault();void detach(activeId);}
    if(k==='f5'||(mod&&k==='r')){e.preventDefault();tabs.get(activeId)?.view?.webContents.reload();}
    if(mod&&k==='tab'){e.preventDefault();const ids=[...tabs.keys()],i=ids.indexOf(activeId);activate(ids[(i+(input.shift?ids.length-1:1))%ids.length]);}
    if(input.alt&&k==='arrowleft'){e.preventDefault();const c=tabs.get(activeId)?.view?.webContents;if(c?.navigationHistory.canGoBack())c.navigationHistory.goBack();}
  });
}
function createTab(url=HOME){
  if(tabs.size>=40)throw new Error('Close a tab before opening another.');
  const t={id:randomUUID(),url:HOME,title:'Speed Dial',view:null,error:'',loading:false,suppressPopout:false,media:null,mediaFrame:null};
  tabs.set(t.id,t);activeId=t.id;panel=false;
  if(url!==HOME)navigate(t,url);
  layout();save();sendState();return t.id;
}
function activate(id){if(!tabs.has(id))return;activeId=id;panel=false;layout();sendState();}
function destroyView(t){
  if(t.view){
    if(!win.isDestroyed())win.contentView.removeChildView(t.view);
    const wc=t.view.webContents;
    shield.counts.delete(wc.id);
    if(!wc.isDestroyed())wc.close();
    t.view=null;
  }
  if(t.localToken){localFiles.delete(t.localToken);t.localToken=null;}
}
function closeTab(id){
  const t=tabs.get(id);if(!t)return;
  const p=players.get(id);
  if(p&&!p.isDestroyed()){p.contentView.removeChildView(t.view);players.delete(id);p.destroy();}
  destroyView(t);tabs.delete(id);
  if(activeId===id)activeId=[...tabs.keys()].at(-1);
  if(!tabs.size&&!quitting)createTab();
  layout();save();sendState();
}
function makeView(t){
  const view=new WebContentsView({webPreferences:{session:webSession,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false,autoplayPolicy:'document-user-activation-required'}});
  t.view=view;win.contentView.addChildView(view);view.setBorderRadius(12);
  const wc=view.webContents;
  handleKeys(wc);
  wc.setWindowOpenHandler(({url,disposition})=>{
    if(webURL(url)){const old=activeId;createTab(url);if(disposition==='background-tab')activate(old);}
    return {action:'deny'};
  });
  wc.on('will-navigate',(e,url)=>{if(!webURL(url))e.preventDefault();});
  wc.on('will-redirect',(e,url)=>{if(!webURL(url))e.preventDefault();});
  wc.on('will-attach-webview',e=>e.preventDefault());
  wc.on('did-start-navigation',(_e,_url,_inPlace,isMainFrame)=>{
    if(isMainFrame){t.error='';t.suppressPopout=false;t.media=null;t.mediaFrame=null;}
  });
  wc.on('did-start-loading',()=>{t.loading=true;sendState();});
  wc.on('did-stop-loading',()=>{t.loading=false;sendState();});
  const navigated=(_e,url)=>{t.url=url;t.error='';save();sendState();};
  wc.on('did-navigate',navigated);wc.on('did-navigate-in-page',(_e,url,isMainFrame)=>{if(isMainFrame)navigated(_e,url);});
  wc.on('page-title-updated',(_e,title)=>{
    t.title=title.slice(0,200);const p=players.get(t.id);if(p&&!p.isDestroyed())p.setTitle(t.title+' · Streamlane Player');sendState();
  });
  wc.on('did-finish-load',()=>{
    if(webURL(t.url)){
      settings.history=[{url:t.url,title:t.title,time:Date.now()},...settings.history.filter(h=>h.url!==t.url)].slice(0,500);save();
    }
    if(players.has(t.id))sendStage(t,true);
    sendState();
  });
  wc.on('did-fail-load',(_e,code,description,_url,isMainFrame)=>{
    if(isMainFrame&&code!==-3){t.error=description||'This page could not be loaded.';t.loading=false;sendState();}
  });
  wc.on('render-process-gone',()=>{t.error='This tab stopped. Reload to try again.';t.loading=false;sendState();});
  wc.on('context-menu',(_e,p)=>{
    const menu=[];
    if(p.linkURL&&webURL(p.linkURL))menu.push({label:'Open link in new tab',click:()=>createTab(p.linkURL)});
    if(p.mediaType==='video')menu.push({label:'Open in Streamlane Player',click:()=>void detach(t.id)});
    menu.push({role:'copy'},{role:'paste'},{label:'Reload',click:()=>wc.reload()});
    Menu.buildFromTemplate(menu).popup({window:players.get(t.id)||win});
  });
  return view;
}
function navigate(t,input){
  const url=address(input);
  if(players.has(t.id)){createTab(url);return;}
  if(url===HOME){destroyView(t);t.url=HOME;t.title='Speed Dial';t.error='';t.media=null;layout();save();sendState();return;}
  t.url=url;t.error='';t.loading=true;t.suppressPopout=false;
  const view=t.view||makeView(t);void view.webContents.loadURL(url).catch(()=>{});
  panel=false;layout();save();sendState();
}
function sendStage(t,enabled){
  try{
    const frames=t.view.webContents.mainFrame.framesInSubtree;
    if(!enabled){
      t.view.webContents.mainFrame.send('page:stage',false);
      for(const frame of frames)if(frame!==t.view.webContents.mainFrame)void frame.executeJavaScript(frameCode('unstage')).catch(()=>{});
      t.stageToken=null;return;
    }
    if(!t.stageToken)t.stageToken=randomUUID();
    const token=t.stageToken;
    t.view.webContents.mainFrame.send('page:stage-token',token);
    const arms=frames.filter(frame=>frame!==t.view.webContents.mainFrame).map(frame=>frame.executeJavaScript(frameCode('arm',token)).catch(()=>{}));
    void Promise.allSettled(arms).then(()=>{
      if(t.stageToken!==token)return;
      if(t.mediaFrame===t.view.webContents.mainFrame)t.mediaFrame.send('page:stage',{enabled:true,token});
      else if(t.mediaFrame)void t.mediaFrame.executeJavaScript(frameCode('stage',token)).catch(()=>{});
    }).catch(()=>{});
  }catch{}
}
function controlMedia(t,command){
  if(t.mediaFrame===t.view.webContents.mainFrame)t.mediaFrame.send('page:control',command);
  else void t.mediaFrame.executeJavaScript(frameCode('control',command),true).catch(()=>{});
}
async function detach(id){
  const t=tabs.get(id);if(!t?.view||!t.media?.present)throw new Error('Start a video on this page first.');
  const existing=players.get(id);if(existing){existing.show();existing.focus();return;}
  const p=new BrowserWindow({width:960,height:680,minWidth:480,minHeight:400,title:t.title+' · Streamlane Player',backgroundColor:'#10151d',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  players.set(id,p);win.contentView.removeChildView(t.view);p.contentView.addChildView(t.view);t.view.setBorderRadius(0);
  p.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  p.webContents.on('will-navigate',e=>e.preventDefault());
  p.on('resize',()=>playerLayout(id));
  p.on('close',()=>{
    if(!players.has(id))return;
    p.contentView.removeChildView(t.view);players.delete(id);
    if(!quitting&&win&&!win.isDestroyed()){
      win.contentView.addChildView(t.view);t.view.setBorderRadius(12);t.suppressPopout=true;sendStage(t,false);layout();sendState();
    }
  });
  await p.loadFile(playerPath);
  playerLayout(id);sendStage(t,true);layout();sendState();
}
function returnToTab(id){
  const p=players.get(id);if(p&&!p.isDestroyed())p.close();
  activate(id);win.show();win.focus();
}
ipcMain.handle('browser:state',event=>{if(!trusted(event))throw new Error('Untrusted sender');return snapshot();});
ipcMain.on('page:rules',event=>{
  const t=pageTab(event);const url=event.senderFrame?.url||event.sender.getURL();
  try{event.returnValue=t&&webURL(url)?shield.cosmetics(url,undefined,t.url):{active:false,styles:'',scripts:[]};}catch{event.returnValue={active:false,styles:'',scripts:[]};}
});
ipcMain.handle('page:cosmetics',(event,dom)=>{
  const t=pageTab(event),url=event.senderFrame?.url;
  if(!t||!webURL(url)||!Array.isArray(dom?.classes)||!Array.isArray(dom?.ids))return {};
  if(!dom.classes.every(x=>typeof x==='string')||!dom.ids.every(x=>typeof x==='string'))return {};
  const result=shield.cosmetics(url,dom,t.url);return {styles:result.styles};
});
function receiveMedia(t,frame,data){
  if(!t||!data||typeof data!=='object')return;
  if(!data.present){if(t.mediaFrame!==frame)return;}
  else if(t.mediaFrame&&t.mediaFrame!==frame&&t.media?.playing&&!data.started)return;
  t.mediaFrame=frame;
  t.media={present:!!data.present,playing:!!data.playing,current:number(data.current,0,1e9),duration:number(data.duration,0,1e9),volume:number(data.volume,0,1,1),rate:number(data.rate,.25,4,1),muted:!!data.muted,loop:!!data.loop};
  if(players.has(t.id))sendStage(t,true);
  if(data.started&&data.userActivated&&settings.autoPopout&&!t.suppressPopout&&t.id===activeId&&!players.has(t.id))void detach(t.id).catch(()=>{});
  sendState();
}
ipcMain.on('page:media',(event,data)=>receiveMedia(pageTab(event),event.senderFrame,data));
const polling=new Set();
setInterval(()=>{
  if(quitting)return;
  for(const t of tabs.values()){
    if(!t.view||t.view.webContents.isDestroyed()||(t.id!==activeId&&!players.has(t.id)))continue;
    const main=t.view.webContents.mainFrame;
    for(const frame of main.framesInSubtree.filter(f=>f!==main).slice(0,20)){
      if(polling.has(frame))continue;
      polling.add(frame);
      void frame.executeJavaScript(frameCode('read')).then(data=>{
        if(tabs.has(t.id))receiveMedia(t,frame,data);
      }).catch(()=>{}).finally(()=>polling.delete(frame));
    }
  }
},700).unref();
ipcMain.handle('browser:command',async(event,action,payload={})=>{
  if(!trusted(event))throw new Error('Untrusted sender');
  try{
    const t=tabs.get(payload?.id||activeId);
    switch(action){
      case 'tab:new':return {id:createTab(payload.url?address(payload.url):HOME)};
      case 'tab:select':activate(payload.id);break;
      case 'tab:close':closeTab(payload.id||activeId);break;
      case 'navigate':if(t)navigate(t,payload.url);break;
      case 'back':if(t?.view?.webContents.navigationHistory.canGoBack())t.view.webContents.navigationHistory.goBack();break;
      case 'forward':if(t?.view?.webContents.navigationHistory.canGoForward())t.view.webContents.navigationHistory.goForward();break;
      case 'reload':t?.view?.webContents.reload();break;
      case 'stop':t?.view?.webContents.stop();break;
      case 'home':if(t)navigate(t,HOME);break;
      case 'panel':panel=!!payload.open;layout();break;
      case 'bookmark':
        if(t&&webURL(t.url)){
          const i=settings.bookmarks.findIndex(b=>b.url===t.url);
          if(i>=0)settings.bookmarks.splice(i,1);else settings.bookmarks.push({url:t.url,title:t.title});
          save();
        }break;
      case 'bookmark:add':{
        const url=webURL(payload.url);if(!url)throw new Error('Enter a complete http or https address.');
        settings.bookmarks=settings.bookmarks.filter(b=>b.url!==url);
        settings.bookmarks.push({url,title:String(payload.title||host(url)).slice(0,100)});save();break;
      }
      case 'bookmark:remove':settings.bookmarks=settings.bookmarks.filter(b=>b.url!==payload.url);save();break;
      case 'history:clear':settings.history=[];save();break;
      case 'setting':
        if(['autoPopout','restoreTabs'].includes(payload.key)){settings[payload.key]=!!payload.value;save();}break;
      case 'shields:toggle':
        if(t&&webURL(t.url)){const h=host(t.url);if(shield.disabled.has(h))shield.disabled.delete(h);else shield.disabled.add(h);save();t.view?.webContents.reload();}break;
      case 'shields:update':await shield.update();break;
      case 'media:detach':await detach(t.id);break;
      case 'media:return':returnToTab(t.id);break;
      case 'media:control':{
        const command=mediaCommand(payload.action,payload.value);
        if(!t?.mediaFrame)throw new Error('No video is available.');
        controlMedia(t,command);break;
      }
      case 'media:top':{const p=players.get(t?.id);if(p)p.setAlwaysOnTop(!p.isAlwaysOnTop());break;}
      case 'media:fullscreen':{const p=players.get(t?.id);if(p)p.setFullScreen(!p.isFullScreen());break;}
      case 'media:file':{
        const picked=await dialog.showOpenDialog(win,{title:'Open a video',properties:['openFile'],filters:[{name:'Video',extensions:['mp4','webm','mkv','mov','m4v','ogv']}]});
        if(picked.canceled)return;
        const file=picked.filePaths[0],token=randomUUID();
        const id=createTab(),local=tabs.get(id);local.localToken=token;localFiles.set(token,file);
        local.title=path.basename(file);local.url='Local video';
        const view=makeView(local);await view.webContents.loadFile(path.join(__dirname,'ui','local.html'),{query:{media:'streamlane-media://local/'+token}});
        layout();break;
      }
      case 'downloads:cancel':downloads.find(d=>d.id===payload.id)?.item?.cancel();break;
      default:throw new Error('Unknown browser action.');
    }
    sendState();return {ok:true};
  }catch(error){return {error:error.message};}
});
app.whenReady().then(async()=>{
  profile=app.getPath('userData');
  try{
    const saved=JSON.parse(await fs.readFile(path.join(profile,'settings.json'),'utf8'));
    settings={...defaults,...saved};
    for(const key of ['bookmarks','history','disabled','savedTabs'])if(!Array.isArray(settings[key]))settings[key]=[];
    settings.bookmarks=settings.bookmarks.filter(b=>b&&webURL(b.url)&&typeof b.title==='string').slice(0,500);
    settings.history=settings.history.filter(b=>b&&webURL(b.url)&&typeof b.title==='string').slice(0,500);
  }catch{}
  shield=new Shields(profile,sendState);shield.disabled=new Set(settings.disabled.filter(x=>typeof x==='string'));await shield.init();
  webSession=session.fromPartition('persist:streamlane-web');
  webSession.registerPreloadScript({type:'frame',filePath:path.join(__dirname,'remote-preload.cjs')});
  shield.attach(webSession,id=>[...tabs.values()].find(t=>t.view?.webContents.id===id)?.url);
  webSession.protocol.handle('streamlane-media',request=>{
    const token=new URL(request.url).pathname.slice(1),file=localFiles.get(token);
    if(!file)return new Response('Not found',{status:404});
    return net.fetch(pathToFileURL(file).href,{headers:request.headers});
  });
  webSession.setPermissionCheckHandler((_wc,permission)=>['fullscreen'].includes(permission));
  webSession.setPermissionRequestHandler((wc,permission,callback,details)=>{
    if(permission==='fullscreen')return callback(true);
    if(!['media','geolocation','notifications'].includes(permission))return callback(false);
    const origin=details.requestingUrl||wc.getURL();
    dialog.showMessageBox(win,{type:'question',title:'Site permission',message:host(origin)+' requests '+permission,buttons:['Block','Allow once'],defaultId:0,cancelId:0}).then(r=>callback(r.response===1)).catch(()=>callback(false));
  });
  webSession.on('will-download',(_event,item)=>{
    const d={id:randomUUID(),name:item.getFilename(),received:0,total:item.getTotalBytes(),status:'downloading',item};downloads.unshift(d);
    item.on('updated',()=>{d.received=item.getReceivedBytes();d.total=item.getTotalBytes();sendState();});
    item.once('done',(_e,state)=>{d.status=state;d.item=null;sendState();});sendState();
  });
  win=new BrowserWindow({width:1380,height:900,minWidth:820,minHeight:600,title:'Streamlane',backgroundColor:'#f6f6ef',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  handleKeys(win.webContents);win.on('resize',layout);
  win.on('close',()=>{quitting=true;clearTimeout(saveTimer);void persist().catch(()=>{});for(const id of [...tabs.keys()])closeTab(id);});
  await win.loadFile(shellPath);
  if(settings.restoreTabs&&settings.savedTabs.length)for(const url of settings.savedTabs.slice(0,20))createTab(webURL(url)||HOME);
  else createTab();
  if(process.env.STREAMLANE_TEST!=='1'){
    void shield.update();
    setInterval(()=>void shield.update(),2*60*60*1000).unref();
  }
}).catch(error=>{console.error(error);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
