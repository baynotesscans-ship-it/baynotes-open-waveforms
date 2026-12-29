'use strict'
const $=id=>document.getElementById(id)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const opts=(list,x)=>list.map(v=>`<option ${x===v?'selected':''}>${esc(v)}</option>`).join('')
let db={},timer
try{db=JSON.parse(localStorage.getItem('openwaves.presets')||'{}')}catch{}
function save(){try{localStorage.setItem('openwaves.presets',JSON.stringify(db))}catch{alert('Preset only available until this page is closed.')}}
function toast(message){
 clearTimeout(timer)
 $('toast').textContent=message
 $('toast').hidden=false
 timer=setTimeout(()=>$('toast').hidden=true,3000)
}
function downloadBlob(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function dialog(title,body,submit,fn){
 const m=$('modal')
 m.innerHTML=`<form><h2>${esc(title)}</h2>${body}<button class=primary>${esc(submit)}</button> <button type=button onclick="document.querySelector('dialog').close()">Cancel</button></form>`
 m.querySelector('form').onsubmit=e=>{e.preventDefault();if(fn(Object.fromEntries(new FormData(e.target)))!==false)m.close()}
 m.showModal()
}
function render(){
 $('page').innerHTML=scopeLibrary()
 if(trace)bindTrace()
}
render()
