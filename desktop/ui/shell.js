'use strict';
const api=window.streamlane,$=id=>document.getElementById(id);
let state=null,currentPanel=null,noticeTimer;
const HOME='streamlane://home';
function el(tag,attrs={},text=''){const e=document.createElement(tag);for(const [k,v]of Object.entries(attrs)){if(k==='class')e.className=v;else e.setAttribute(k,String(v));}if(text)e.textContent=text;return e;}
function notice(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,4500);}
async function call(action,payload){const result=await api.call(action,payload);if(result?.error)notice(result.error);return result;}
function active(){return state?.tabs.find(t=>t.id===state.activeId);}
function visit(url,newTab=false){closePanel();void call(newTab?'tab:new':'navigate',{url});}
function closePanel(){currentPanel=null;$('panel').hidden=true;void call('panel',{open:false});}
function addButton(parent,label,handler,cls){const b=el('button',cls?{class:cls}:{},label);b.onclick=handler;parent.append(b);return b;}
const defaultDials=[
 ['Notion','https://www.notion.so','N','notion'],['Substack','https://substack.com','▤','substack'],
 ['Figma','https://figma.com','F','figma'],['X','https://x.com','𝕏','x'],
 ['GitHub','https://github.com','GH','github'],['YouTube','https://www.youtube.com','▶','youtube'],
 ['ChatGPT','https://chatgpt.com','◎','gpt']
];
let dialsKey='';
function renderDials(){
 const key=JSON.stringify(state.bookmarks);if(key===dialsKey)return;dialsKey=key;
 const items=[...defaultDials,...state.bookmarks.map(b=>[b.title,b.url,b.title.slice(0,1).toUpperCase(),''])].slice(0,11);
 $('dials').replaceChildren();
 for(const [name,url,icon,cls]of items){
  const button=el('button',{class:'dial',title:url});const tile=el('span',{class:'tile'});tile.append(el('span',{class:'tile-icon '+cls},icon));
  button.append(tile,el('span',{class:'dial-label'},name));button.onclick=()=>visit(url);$('dials').append(button);
 }
 const button=el('button',{class:'dial',title:'Add a site'}),tile=el('span',{class:'tile'});tile.append(el('span',{class:'tile-icon add'},'+'));button.append(tile,el('span',{class:'dial-label'},'Add site'));button.onclick=()=>openPanel('add');$('dials').append(button);
}
function render(next){
 state=next;const t=active();if(!t)return;
 $('tabs').replaceChildren();
 for(const item of state.tabs){
  const wrap=el('div',{class:'tab'+(item.id===state.activeId?' active':'')});
  const choose=el('button',{class:'tab-select',role:'tab','aria-selected':item.id===state.activeId,title:item.title});
  choose.append(el('span',{class:'tab-favicon'},item.detached?'▷':item.loading?'◌':'◈'),el('span',{class:'tab-title'},item.title||'New tab'));
  choose.onclick=()=>{closePanel();void call('tab:select',{id:item.id});};
  const close=el('button',{class:'tab-close','aria-label':'Close '+item.title},'×');close.onclick=()=>void call('tab:close',{id:item.id});
  wrap.append(choose,close);$('tabs').append(wrap);
 }
 if(document.activeElement!==$('address'))$('address').value=t.url===HOME?'':t.url;
 $('back').disabled=!t.canBack;$('forward').disabled=!t.canForward;$('reload').textContent=t.loading?'×':'↻';
 $('shield-count').textContent=String(t.blocked);$('shield-button').classList.toggle('off',!t.protected);
 $('bookmark').textContent=state.bookmarks.some(b=>b.url===t.url)?'★':'☆';
 $('home').hidden=t.url!==HOME;
 $('tab-message').hidden=!t.detached&&!t.error;
 if(t.detached){$('message-title').textContent='Your video has its own space.';$('message-description').textContent='Keep watching in Streamlane Player while you explore another tab.';$('message-button').textContent='Bring video back';$('message-button').onclick=()=>void call('media:return',{id:t.id});}
 else if(t.error){$('message-title').textContent='This page couldn’t load';$('message-description').textContent=t.error;$('message-button').textContent='Try again';$('message-button').onclick=()=>void call('reload');}
 renderDials();
}
function row(container,title,description,control){
 const r=el('div',{class:'panel-row'}),label=el('div',{class:'row-label'});label.append(el('strong',{},title));if(description)label.append(el('small',{},description));r.append(label);if(control)r.append(control);container.append(r);return r;
}
function toggle(value,fn,label){const c=el('input',{type:'checkbox','aria-label':label});c.checked=value;c.onchange=()=>fn(c.checked);return c;}
function button(label,fn){const b=el('button',{},label);b.onclick=fn;return b;}
function openPanel(name){
 if(!state)return;
 currentPanel=name;void call('panel',{open:true});$('panel').hidden=false;
 const content=$('panel-content');content.replaceChildren();
 const names={bookmarks:'Your bookmarks',history:'Browsing history',downloads:'Downloads',settings:'Easy setup',shields:'Your protection',add:'Add a favorite site'};
 $('panel-title').textContent=names[name]||name;
 if(name==='settings'){
  content.append(el('p',{class:'panel-description'},'Make Streamlane feel like your space.'));
  row(content,'Automatically open videos in the player','A video you start opens in its own window. Closing the player returns it to the tab.',toggle(state.settings.autoPopout,v=>call('setting',{key:'autoPopout',value:v}),'Automatically open videos'));
  row(content,'Continue where you left off','Restore your open web tabs when Streamlane starts.',toggle(state.settings.restoreTabs,v=>call('setting',{key:'restoreTabs',value:v}),'Restore tabs'));
  row(content,'Ad & tracker protection',state.shield.status,button('Manage',()=>openPanel('shields')));
  row(content,'Local video files','Play MP4, WebM and other formats supported by the browser.',button('Open file',()=>call('media:file')));
  content.append(el('p',{class:'section-note'},'Shortcuts: Ctrl+L address bar · Ctrl+T new tab · Ctrl+W close tab · Ctrl+Tab next tab · Ctrl+Shift+P video player. Streamlane '+state.version+'.'));
 }
 if(name==='shields'){
  const card=el('div',{class:'status-card'});card.append(el('div',{class:'status-number'},state.shield.blocked.toLocaleString()),el('p',{},'Ad and tracker requests blocked this session'));content.append(card);
  row(content,'Filter lists',state.shield.status,button('Update now',async()=>{notice('Updating protection…');await call('shields:update');if(currentPanel==='shields')openPanel('shields');}));
  const t=active();if(t&&/^https?:/.test(t.url))row(content,'Protection for this site',t.url,toggle(t.protected,()=>call('shields:toggle'),'Protection for current site'));
  content.append(el('p',{class:'section-note'},'Uses Ghostery’s filtering engine, EasyList-compatible lists, and YouTube-specific protection. Site changes and server-inserted ads can still affect blocking. This is independent software and does not use Brave Shields.'));
  if(state.shield.updated)content.append(el('p',{class:'section-note'},'Filters saved '+new Date(state.shield.updated).toLocaleString()));
 }
 if(name==='bookmarks'){
  addButton(content,'Add a site',()=>openPanel('add'),'primary');
  if(!state.bookmarks.length)content.append(el('p',{class:'empty'},'Use the star in the address bar to save a page here.'));
  for(const b of state.bookmarks){const r=row(content,b.title,b.url,button('Open',()=>visit(b.url)));r.append(button('Remove',async()=>{await call('bookmark:remove',{url:b.url});state=await api.state();openPanel('bookmarks');}));}
 }
 if(name==='history'){
  if(state.history.length)addButton(content,'Clear history',async()=>{await call('history:clear');state=await api.state();openPanel('history');},'primary');
  else content.append(el('p',{class:'empty'},'Pages you visit will appear here.'));
  for(const h of state.history)row(content,h.title,h.url+' · '+new Date(h.time).toLocaleDateString(),button('Open',()=>visit(h.url)));
 }
 if(name==='downloads'){
  if(!state.downloads.length)content.append(el('p',{class:'empty'},'Your downloads will appear here. Websites can download files through the normal Save dialog.'));
  for(const d of state.downloads)row(content,d.name,d.status+' · '+(d.received/1048576).toFixed(1)+' MB'+(d.total?' of '+(d.total/1048576).toFixed(1)+' MB':''),d.status==='downloading'?button('Cancel',()=>call('downloads:cancel',{id:d.id})):null);
 }
 if(name==='add'){
  const form=el('form',{class:'panel-form'}),nameLabel=el('label',{},'Name'),urlLabel=el('label',{},'Website address');
  const title=el('input',{required:true,placeholder:'My favorite site',maxlength:100}),url=el('input',{required:true,type:'url',placeholder:'https://example.com'});
  nameLabel.append(title);urlLabel.append(url);form.append(nameLabel,urlLabel,el('button',{class:'primary',type:'submit'},'Add site'));
  form.onsubmit=async e=>{e.preventDefault();const result=await call('bookmark:add',{title:title.value,url:url.value});if(!result.error)closePanel();};content.append(form);title.focus();
 }
}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>openPanel(b.dataset.panel));
document.querySelectorAll('[data-url]').forEach(b=>b.onclick=()=>visit(b.dataset.url,true));
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{closePanel();void call(b.dataset.action);});
$('address-form').onsubmit=e=>{e.preventDefault();visit($('address').value);$('address').blur();};
$('search-form').onsubmit=e=>{e.preventDefault();visit($('search').value);};
$('new-tab').onclick=()=>{closePanel();void call('tab:new');};
$('back').onclick=()=>call('back');$('forward').onclick=()=>call('forward');
$('reload').onclick=()=>call(active()?.loading?'stop':'reload');
$('bookmark').onclick=()=>call('bookmark');$('shield-button').onclick=()=>openPanel('shields');
$('player-button').onclick=()=>call('media:detach');$('close-panel').onclick=closePanel;
api.onFocusAddress(()=>{$('address').focus();$('address').select();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePanel();});
api.subscribe(render);void api.state().then(render);
