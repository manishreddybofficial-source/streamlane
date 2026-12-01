'use strict';
const {FilterSet,Engine}=require('adblock-rs');
const {createHash}=require('node:crypto');
const sources=require('./filter-sources.json');
const fallback=[
 '||doubleclick.net^','||googlesyndication.com^','||googleadservices.com^',
 '||adservice.google.com^','||ads.youtube.com^','||youtube.com/api/stats/ads^',
 '||youtube.com/pagead/^','||amazon-adsystem.com^','||adnxs.com^','||taboola.com^','||outbrain.com^'
].join('\n');
const conditions={ext_ublock:true,env_chromium:true,cap_user_stylesheet:true,env_firefox:false,env_edge:false,env_safari:false,env_mobile:false,ext_ubol:false,env_mv3:false,env_devbuild:false,ext_devbuild:false,cap_html_filtering:false,false:false,ext_abp:false,adguard:false,adguard_ext_chromium:true,adguard_ext_opera:true};
function condition(expression){
 return expression.trim().split(/\s*\|\|\s*/).some(part=>part.split(/\s*&&\s*/).every(token=>{
   token=token.trim();const neg=token.startsWith('!');const value=conditions[neg?token.slice(1):token]??false;return neg?!value:value;
 }));
}
function preprocess(text){
 const stack=[];let active=true;const out=[];
 for(const raw of text.split(/\r?\n/)){
   const line=raw.trim();
   if(line.startsWith('!#if ')){const yes=condition(line.slice(5));stack.push({parent:active,yes,elseSeen:false});active=active&&yes;}
   else if(line==='!#else'){const s=stack.at(-1);if(!s||s.elseSeen)throw new Error('Invalid filter conditional');s.elseSeen=true;active=s.parent&&!s.yes;}
   else if(line==='!#endif'){const s=stack.pop();if(!s)throw new Error('Unbalanced filter conditional');active=s.parent;}
   else if(active&&!line.startsWith('!#include'))out.push(raw);
 }
 if(stack.length)throw new Error('Unclosed filter conditional');
 return out.join('\n');
}
function createEngine(lists=[],resources=[]){
 const set=new FilterSet();
 set.addFilters(fallback);
 for(const item of lists)set.addFilters(preprocess(item.text),{permissions:item.permissions||0});
 const engine=new Engine(set);engine.useResources(resources);return engine;
}
async function downloadLists(fetcher=fetch){
 const results=[];
 // Limit concurrent downloads so refresh does not compete with video playback.
 for(let start=0;start<sources.length;start+=4){
   results.push(...await Promise.all(sources.slice(start,start+4).map(async source=>{
     const key=createHash('md5').update(source.url).digest('hex');
     const mirror='https://raw.githubusercontent.com/brave/adblock-lists-mirror/refs/heads/lists/lists/'+key+'.txt';
     let text;
     for(const url of [mirror,source.url]){
       try{const r=await fetcher(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('HTTP '+r.status);text=await r.text();if(text.length>15000000||/^\s*</.test(text)||text.length<10)throw new Error('Invalid filter list');preprocess(text);break;}catch(error){text=undefined;if(url===source.url)throw error;}
     }
     return {...source,text};
   })));
 }
 return {format:1,updated:new Date().toISOString(),lists:results};
}
module.exports={fallback,preprocess,createEngine,downloadLists};
