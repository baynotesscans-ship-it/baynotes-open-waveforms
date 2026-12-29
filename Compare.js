'use strict'
function compareOptions(){
 let t=trace
 return `<details id=comparePanel><summary>Compare with another capture</summary>
 <div class="row waveControls"><input hidden id=sourceList>
 <button onclick="refInput.click()">Open reference CSV</button><input hidden type=file accept=".csv" id=refInput onchange="loadReference('',this.files[0]);this.value=''"></div>
 <div id=refControls></div><small>Align the first samples, then shift the reference by milliseconds. Match signal units before comparing. Both traces use the same vertical scale in the selected lane.</small></details>`
}
async function loadReference(id,file){
 let t=trace
 try{
 if(!id&&!file){clearReference();return}
 const r=null,b=file
 if(b.size>12*1048576)throw Error('Use a reference under 12 MB.')
 let parsed=parseTrace(await b.text())
 if(t!==trace||!$('refControls'))return
 t.ref={...parsed,name:r?.title||file.name,primary:0,secondary:0,shift:0}
 renderRef()
 }catch(e){alert(e.message)}
}
function clearReference(){
 delete trace.ref
 $('sourceList').value='';$('refControls').innerHTML='';plot()
}
function renderRef(){
 const r=trace.ref
 if(!r)return
 const channelOptions=(s,k)=>s.signals.map((a,i)=>`<option value="${i}" ${k===i?'selected':''}>${esc(a.name)}</option>`).join('')
 $('comparePanel').open=true
 $('refControls').innerHTML=`<div class=row><strong style="color:#ec96de" class=grow>Reference · ${esc(r.name)}</strong><button onclick="clearReference()">Remove overlay</button></div><div class=four>
 <label>Primary channel<select onchange="trace.ref.primary=+this.value;plot()">${channelOptions(trace,r.primary)}</select></label>
 <label>Reference channel<select onchange="trace.ref.secondary=+this.value;plot()">${channelOptions(r,r.secondary)}</select></label>
 <label>Reference time unit<select onchange="trace.ref.unit=this.value;plot()">${opts(['','s','ms','us','ns'],r.unit)}</select></label>
 <label>Shift (ms)<input type=number step=any value="${r.shift}" id=refShift oninput="trace.ref.shift=+this.value;plot()"></label></div><small id=compareStatus></small>`
 plot()
}
function referenceWindow(t){
 const r=t.ref;if(!r)return
 const factor={s:1000,ms:1,us:.001,ns:.000001}
 const status=$('compareStatus')
 if(!factor[t.unit]||!factor[r.unit]){status.textContent='Select both time units.';return}
 if(!t.visible[r.primary]){status.textContent='Show the primary channel to compare.';return}
 let a=factor[r.unit]/factor[t.unit],delta=r.shift/factor[t.unit]
 const at=i=>(r.time[i]-r.time[0])*a+t.time[0]+delta
 const d=r.signals[r.secondary].data
 let first=0,last=r.count-1
 while(first<=last&&at(first)<t.time[t.lo])first++
 while(last>=first&&at(last)>t.time[t.hi])last--
 if(first>=last){status.textContent='Fewer than two reference samples in this window. Adjust the shift or reset zoom.';return}
 let min=Infinity,max=-Infinity
 for(let i=first;i<=last;i++){min=Math.min(min,d[i]);max=Math.max(max,d[i])}
 status.textContent='Pink dashed line · '+(last-first+1).toLocaleString()+' reference samples in view. The table reports the primary capture.'
 return {first,last,at,d,min,max,channel:r.primary}
}
