const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../remote-preload.cjs'),'utf8');
function run(enabled=true,hostname='www.youtube.com'){
 const context={window:{addEventListener(){}},location:{hostname},document:{addEventListener(){}},JSON:{parse:JSON.parse},Response:class{json(){return Promise.resolve({adPlacements:[{}],videoDetails:{videoId:'abc'}});}},setInterval(){},setTimeout(){},console};
 context.require=()=>({ipcRenderer:{sendSync:()=>({active:enabled,scripts:[]}),on(){}},contextBridge:{executeInMainWorld:({func})=>func()},webFrame:{executeJavaScript:()=>Promise.resolve()}});
 vm.runInNewContext(source,context);return context;
}
test('YouTube document-start cleaner keeps streams and removes ad fields',async()=>{
 const c=run();c.window.ytInitialPlayerResponse={adPlacements:[1],adSlots:[1],playerAds:[1],streamingData:{url:'keep'},playabilityStatus:{status:'OK'}};
 assert.equal(c.window.ytInitialPlayerResponse.adPlacements,undefined);assert.equal(c.window.ytInitialPlayerResponse.streamingData.url,'keep');
 const json=c.JSON.parse('{"adSlots":[1],"videoDetails":{"videoId":"abc"}}');assert.equal(json.adSlots,undefined);assert.equal(json.videoDetails.videoId,'abc');
 const response=await new c.Response().json();assert.equal(response.adPlacements,undefined);assert.equal(response.videoDetails.videoId,'abc');
});
test('disabled shields and unrelated sites do not modify JSON parsing',()=>{
 for(const c of [run(false),run(true,'example.com')])assert.equal(c.JSON.parse,JSON.parse);
});

test('cyclic player responses cannot overflow the cleaner',()=>{
 const c=run(),response={adSlots:[1]};response.playerResponse=response;
 c.window.ytInitialPlayerResponse=response;
 assert.equal(response.adSlots,undefined);assert.equal(response.playerResponse,response);
});
test('YouTube handler does not combine conflicting list scriptlets',()=>{
 const injected=[];
 const context={window:{addEventListener(){}},location:{hostname:'www.youtube.com'},document:{addEventListener(){}},JSON:{parse:JSON.parse},Response:class{json(){return Promise.resolve({});}},setInterval(){},setTimeout(){},console};
 context.require=()=>({ipcRenderer:{sendSync:()=>({active:true,scripts:['const JSONPath=1;','const JSONPath=2;']}),on(){}},contextBridge:{executeInMainWorld:({func})=>func()},webFrame:{executeJavaScript:s=>{injected.push(s);return Promise.resolve();}}});
 vm.runInNewContext(source,context);assert.equal(injected.length,0);
 context.location.hostname='example.com';
 vm.runInNewContext(source,{...context});assert.equal(injected.length,2);
 for(const script of injected)assert.doesNotThrow(()=>vm.runInNewContext(script,{}));
});
