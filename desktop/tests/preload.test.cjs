'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../remote-preload.cjs'),'utf8');
function run(active=true,hostname='www.youtube.com'){
 const injected=[];
 const context={window:{addEventListener(){}},location:{hostname},document:{addEventListener(){}},setInterval(){},setTimeout(){},console};
 context.require=()=>({ipcRenderer:{sendSync:()=>({active,scripts:['const JSONPath=1;','const JSONPath=2;']}),on(){}},webFrame:{executeJavaScript:s=>{injected.push(s);return Promise.resolve();}}});
 vm.runInNewContext(source,context);return injected;
}
test('maintained scriptlets execute on YouTube and ordinary sites in private scopes',()=>{
 for(const host of ['www.youtube.com','example.com']){
   const injected=run(true,host);assert.equal(injected.length,2);
   const context={};for(const code of injected)assert.doesNotThrow(()=>vm.runInNewContext(code,context));
   assert.equal(context.JSONPath,undefined);
 }
});
test('disabled protection injects no scripts',()=>assert.equal(run(false).length,0));
const {preprocess,createEngine}=require('../filter-data.cjs');
test('filter preprocessing preserves nested conditions and correct else branches',()=>{
 const text='!#if env_chromium\nfirst\n!#if env_firefox\nwrong\n!#else\nsecond\n!#endif\n!#else\nwrong2\n!#endif';
 assert.equal(preprocess(text),'first\nsecond');
 assert.throws(()=>preprocess('!#if env_chromium\nx'));
 assert.equal(preprocess('!#if env_firefox || env_chromium\nx\n!#endif'),'x');
});
test('native engine applies exceptions, redirects, method filters and cosmetic rules',()=>{
 const engine=createEngine([{text:'||ads.example.test^\n@@||ads.example.test/allowed^\n||redirect.test^$script,redirect=noop.js\nexample.test##.ad\nexample.test##.tile:has-text(Sponsored)',permissions:0}],
 [{name:'noop.js',aliases:[],kind:{mime:'application/javascript'},content:Buffer.from('void 0').toString('base64')}]);
 assert.equal(engine.check('https://ads.example.test/a','https://example.test/','script'),true);
 assert.equal(engine.check('https://ads.example.test/allowed','https://example.test/','script'),false);
 const redirect=engine.check('https://redirect.test/a','https://example.test/','script','GET',true);
 assert.match(redirect.redirect,/^data:/);
 const res=engine.urlCosmeticResources('https://example.test/');
 assert(res.hide_selectors.includes('.ad'));assert(res.procedural_actions.length);
 console.log('PROCEDURAL_FORMAT',res.procedural_actions[0]);
});
