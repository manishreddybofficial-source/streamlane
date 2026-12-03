'use strict';
const assert=require('node:assert/strict'),{_electron:electron}=require('playwright');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
(async()=>{
 const html=String.raw`<!doctype html><title>Protection fixture</title><script>
window.inlineResult=JSON.parse('{"adPlacements":[1],"playerAds":[1],"adSlots":[1],"streamingData":{"url":"preserve"}}');
window.inlineConstant=window.streamlaneFixtureFlag;
</script><h1>Ordinary content remains</h1><div class="fixture-ad">Banner advertisement</div><div class="fixture-tile">Sponsored</div><div class="fixture-tile">Organic</div><script>setTimeout(()=>{const d=document.createElement('div');d.className='fixture-tile';d.textContent='Sponsored dynamic';document.body.append(d);},100);</script>`;
 const server=http.createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':req.url==='/json'?'application/json':'text/html','Content-Security-Policy':"script-src 'self' 'unsafe-inline'; object-src 'none'"});
  res.end(req.url==='/json'?'{"adSlots":[1],"videoDetails":{"videoId":"keep"}}':html);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'streamlane-shields-'));
 const fixturePath=path.join(profile,'rules.json');
 await fs.writeFile(fixturePath,JSON.stringify({rules:[
  '127.0.0.1##+js(json-prune, adPlacements playerAds adSlots)',
  '127.0.0.1##+js(set-constant, streamlaneFixtureFlag, true)',
  '127.0.0.1##.fixture-ad',
  '127.0.0.1##.fixture-tile:has-text(Sponsored)'
 ].join('\n')}));
 let app;
 try{
  app=await electron.launch({args:[path.join(__dirname,'..')],env:{...process.env,STREAMLANE_TEST:'1',STREAMLANE_TEST_PROFILE:profile,STREAMLANE_FILTER_FIXTURE:fixturePath},timeout:60000});
  const shell=await app.firstWindow();await shell.waitForFunction(async()=>window.streamlane&&(await window.streamlane.state()).tabs.length);
  const command=(action,payload)=>shell.evaluate(([a,p])=>window.streamlane.call(a,p),[action,payload]);
  await command('navigate',{url:origin});
  let page;
  for(let i=0;i<200;i++){page=app.windows().find(p=>!p.isClosed()&&p.url()===origin+'/');if(page)break;await new Promise(r=>setTimeout(r,100));}
  assert(page);await page.waitForLoadState('domcontentloaded');
  const result=await page.evaluate(()=>({inline:inlineResult,constant:inlineConstant,node:typeof require,bridge:typeof window.streamlane}));
  assert.equal(result.inline.adPlacements,undefined,'JSON prune must run before first inline script');
  assert.equal(result.inline.playerAds,undefined);assert.equal(result.inline.streamingData.url,'preserve');
  assert.equal(result.constant,true,'set-constant runs at document start');assert.equal(result.node,'undefined');assert.equal(result.bridge,'undefined');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.fixture-ad')).display==='none');
  await page.waitForFunction(()=>[...document.querySelectorAll('.fixture-tile')].filter(e=>e.textContent.includes('Sponsored')).every(e=>getComputedStyle(e).display==='none'));
  assert.equal(await page.locator('.fixture-tile').filter({hasText:'Organic'}).isVisible(),true);
  const json=await page.evaluate(()=>fetch('/json').then(r=>r.text()).then(t=>JSON.parse(t)));
  assert.equal(json.adSlots,undefined);assert.equal(json.videoDetails.videoId,'keep');
  await page.screenshot({path:path.join(__dirname,'../shields-preview.png')});
  const navigation=page.waitForNavigation();await command('shields:toggle');await navigation;
  assert.deepEqual(await page.evaluate(()=>inlineResult.adPlacements),[1],'site toggle restores ordinary scripts');
  assert.equal(await page.locator('.fixture-ad').isVisible(),true);
  console.log('PASS: native Brave engine, document-start uBO scripts under CSP, JSON pruning, constants, CSS ads, dynamic procedural hiding, ordinary content preserved, site-off behavior, no Node exposure.');
 }finally{if(app)await app.close();server.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
