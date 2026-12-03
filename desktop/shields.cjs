'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {host}=require('./core.cjs');
const {fallback,createEngine,downloadLists}=require('./filter-data.cjs');
const types={mainFrame:'document',subFrame:'subdocument',xhr:'xmlhttprequest',ping:'ping',webSocket:'websocket'};
const hide=selectors=>selectors.map(s=>s+'{display:none!important}').join('\n');
class Shields{
 constructor(directory,onChange){
   this.directory=directory;this.onChange=onChange;this.resources=[];this.engine=createEngine();
   this.state={status:'Basic protection',engine:'Brave adblock-rust',updated:null,blocked:0,listCount:0};
   this.disabled=new Set();this.counts=new Map();this.updating=null;this.cache=new Map();
 }
 enabled(url){return !this.disabled.has(host(url));}
 async init(){
   this.resources=JSON.parse(await fs.readFile(path.join(__dirname,'assets','resources.json'),'utf8'));
   for(const file of [path.join(this.directory,'brave-filters.json'),path.join(__dirname,'assets','brave-filters.json')]){
     try{
       const data=JSON.parse(await fs.readFile(file,'utf8'));
       if(data.format!==1||!Array.isArray(data.lists)||!data.lists.length)continue;
       this.engine=createEngine(data.lists,this.resources);this.state.updated=data.updated;this.state.listCount=data.lists.length;
       this.state.status='Ads and trackers blocked';break;
     }catch{}
   }
   // Test-only deterministic rules, unavailable to webpages or normal launches.
   if(process.env.STREAMLANE_TEST==='1'&&process.env.STREAMLANE_FILTER_FIXTURE){
     const data=JSON.parse(await fs.readFile(process.env.STREAMLANE_FILTER_FIXTURE,'utf8'));
     this.engine=createEngine([{text:data.rules,permissions:1}],this.resources);
   }
 }
 async update(){
   if(this.updating)return this.updating;
   this.updating=(async()=>{
     this.state.status='Updating protection';this.onChange();
     try{
       const data=await downloadLists(),engine=createEngine(data.lists,this.resources);
       if(engine.check('https://www.youtube.com/s/player/base.js','https://www.youtube.com/','script'))throw new Error('Filter validation failed');
       await fs.mkdir(this.directory,{recursive:true});
       const temp=path.join(this.directory,'brave-filters.tmp');
       await fs.writeFile(temp,JSON.stringify(data));await fs.rename(temp,path.join(this.directory,'brave-filters.json'));
       this.engine=engine;this.cache.clear();this.state.updated=data.updated;this.state.listCount=data.lists.length;this.state.status='Ads and trackers blocked';
     }catch{this.state.status=this.state.updated?'Using saved protection - update unavailable':'Basic protection - update unavailable';}
     finally{this.updating=null;this.onChange();}
   })();return this.updating;
 }
 attach(session,urlForContents){
   session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(details,done)=>{
     const top=urlForContents(details.webContentsId)||details.referrer||details.url;
     if(!this.enabled(top)||details.resourceType==='mainFrame')return done({});
     try{
       const source=details.referrer||top;
       const result=this.engine.check(details.url,source,types[details.resourceType]||details.resourceType||'other',details.method||'',true);
       if(result.redirect||result.should_block){
         this.state.blocked++;this.counts.set(details.webContentsId,(this.counts.get(details.webContentsId)||0)+1);this.onChange();
         return done(result.redirect?{redirectURL:result.redirect}:{cancel:true});
       }
       if(result.rewritten_url&&result.rewritten_url!==details.url)return done({redirectURL:result.rewritten_url});
     }catch{}
     done({});
   });
 }
 cosmetics(url,dom,top=url){
   if(!this.enabled(top))return {active:false,styles:'',scripts:[],procedural:[]};
   let resource=this.cache.get(url);
   if(!resource){
     resource=this.engine.urlCosmeticResources(url);
     if(this.cache.size>150)this.cache.clear();this.cache.set(url,resource);
   }
   const selectors=dom?(resource.generichide?[]:this.engine.hiddenClassIdSelectors(dom.classes.slice(0,2000),dom.ids.slice(0,2000),resource.exceptions)):resource.hide_selectors;
   return {active:true,styles:hide(selectors),scripts:!dom&&resource.injected_script?[resource.injected_script]:[],procedural:!dom?resource.procedural_actions:[]};
 }
}
module.exports={Shields,fallback};
