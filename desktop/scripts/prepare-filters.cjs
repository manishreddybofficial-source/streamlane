const fs=require('node:fs/promises');
const {FiltersEngine}=require('@ghostery/adblocker');
(async()=>{
 const engine=await FiltersEngine.fromPrebuiltAdsAndTracking((url,opts)=>fetch(url,{...opts,signal:AbortSignal.timeout(45000)}));
 await fs.mkdir('assets',{recursive:true});
 await fs.writeFile('assets/filters.bin',engine.serialize());
 console.log('Bundled full ad and tracking protection:',engine.serialize().length,'bytes');
})().catch(error=>{console.error(error);process.exit(1);});
