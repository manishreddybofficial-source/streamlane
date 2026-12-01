'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('streamlane',{
  call:(action,payload)=>ipcRenderer.invoke('browser:command',action,payload),
  state:()=>ipcRenderer.invoke('browser:state'),
  subscribe:(callback)=>{const listener=(_e,state)=>callback(state);ipcRenderer.on('browser:state',listener);return()=>ipcRenderer.removeListener('browser:state',listener);},
  onFocusAddress:(callback)=>{const listener=()=>callback();ipcRenderer.on('browser:focus-address',listener);return()=>ipcRenderer.removeListener('browser:focus-address',listener);}
});
