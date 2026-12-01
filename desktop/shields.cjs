'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { host } = require('./core.cjs');
const fallback = [
  '||doubleclick.net^','||googlesyndication.com^','||googleadservices.com^',
  '||adservice.google.com^','||ads.youtube.com^','||youtube.com/api/stats/ads^',
  '||youtube.com/pagead/^','||youtube.com/ptracking^','||amazon-adsystem.com^',
  '||adsrvr.org^','||adnxs.com^','||scorecardresearch.com^','||taboola.com^','||outbrain.com^'
].join('\n');
class Shields {
  constructor(directory, onChange) {
    this.directory=directory; this.onChange=onChange; this.engine=FiltersEngine.parse(fallback);
    this.state={status:'Basic protection',updated:null,blocked:0}; this.disabled=new Set(); this.counts=new Map(); this.updating=null;
  }
  enabled(url) { return !this.disabled.has(host(url)); }
  async init() {
    for (const file of [path.join(this.directory,'filters.bin'),path.join(__dirname,'assets','filters.bin')]) {
      try { this.engine=FiltersEngine.deserialize(new Uint8Array(await fs.readFile(file))); this.state.status='Ads and trackers blocked'; this.state.updated=(await fs.stat(file)).mtime.toISOString(); break; } catch {}
    }
  }
  async update() {
    if(this.updating)return this.updating;
    this.updating=(async()=>{
      this.state.status='Updating protection'; this.onChange();
      try {
        const engine=await FiltersEngine.fromPrebuiltAdsAndTracking((url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(30000)}));
        await fs.mkdir(this.directory,{recursive:true});
        await fs.writeFile(path.join(this.directory,'filters.tmp'),engine.serialize());
        await fs.rename(path.join(this.directory,'filters.tmp'),path.join(this.directory,'filters.bin'));
        this.engine=engine; this.state.updated=new Date().toISOString(); this.state.status='Ads and trackers blocked';
      } catch { this.state.status=this.state.updated?'Using saved protection · update unavailable':'Basic protection · update unavailable'; }
      finally { this.updating=null; this.onChange(); }
    })(); return this.updating;
  }
  attach(session, urlForContents) {
    session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,done)=>{
      const source=urlForContents(details.webContentsId)||details.referrer||details.url;
      if(!this.enabled(source)||details.resourceType==='mainFrame')return done({});
      try {
        const req=Request.fromRawDetails({url:details.url,sourceUrl:source,type:details.resourceType,requestId:String(details.id),tabId:details.webContentsId});
        const result=this.engine.match(req);
        if(result.match||result.redirect){
          this.state.blocked++; this.counts.set(details.webContentsId,(this.counts.get(details.webContentsId)||0)+1); this.onChange();
          return done(result.redirect ? {redirectURL:result.redirect.dataUrl} : {cancel:true});
        }
      } catch {}
      done({});
    });
  }
  cosmetics(url, dom) {
    if(!this.enabled(url))return {active:false,styles:'',scripts:[]};
    const req=Request.fromRawDetails({url,sourceUrl:url,type:'main_frame'});
    return this.engine.getCosmeticsFilters({
      url,hostname:host(url),domain:req.domain,
      classes:dom?.classes?.slice(0,2000),ids:dom?.ids?.slice(0,2000),hrefs:[],
      getBaseRules:!dom,getInjectionRules:!dom,getExtendedRules:false,getRulesFromHostname:!dom,getRulesFromDOM:!!dom
    });
  }
}
module.exports={Shields,fallback};
