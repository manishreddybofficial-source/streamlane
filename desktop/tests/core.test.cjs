const {test}=require('node:test');const assert=require('node:assert/strict');
const {address,webURL,HOME,youtubeHost,mediaCommand}=require('../core.cjs');
const {FiltersEngine,Request}=require('@ghostery/adblocker');const {fallback}=require('../shields.cjs');
test('address bar handles search, hosts, local development, and empty input',()=>{
 assert.equal(address(''),HOME);assert.equal(address('example.com/a'),'https://example.com/a');
 assert.equal(address('localhost:4321/a'),'http://localhost:4321/a');
 assert.equal(address('how do stars form'),'https://www.google.com/search?q=how%20do%20stars%20form');
 assert.equal(address('https://example.com'),'https://example.com/');
});
test('untrusted addresses cannot open system or file protocols',()=>{
 for(const input of ['javascript:alert(1)','file:///etc/passwd','data:text/html,x','shell:AppsFolder','mailto:me@example.com'])assert.throws(()=>address(input));
 assert.equal(webURL('https://user:secret@example.com'),null);assert.equal(webURL('file:///tmp/x'),null);
});
test('YouTube detection is bounded to owned domains',()=>{
 assert.equal(youtubeHost('https://www.youtube.com/watch?v=123'),true);
 assert.equal(youtubeHost('https://youtube.com.evil.test'),false);
});
test('media commands are allowlisted and numeric values bounded',()=>{
 assert.deepEqual(mediaCommand('volume',100),{action:'volume',value:1});
 assert.deepEqual(mediaCommand('rate',-1),{action:'rate',value:.25});
 assert.deepEqual(mediaCommand('seek','not-a-number'),{action:'seek',value:0});
 assert.throws(()=>mediaCommand('eval','alert(1)'));
});
test('offline shields block ad hosts and allow ordinary media',()=>{
 const engine=FiltersEngine.parse(fallback);
 const check=url=>engine.match(Request.fromRawDetails({url,sourceUrl:'https://www.youtube.com/',type:'script'})).match;
 assert.equal(check('https://googleads.g.doubleclick.net/pagead/id'),true);
 assert.equal(check('https://www.youtube.com/s/player/base.js'),false);
 assert.equal(check('https://rr1.googlevideo.com/videoplayback?id=hello'),false);
});
