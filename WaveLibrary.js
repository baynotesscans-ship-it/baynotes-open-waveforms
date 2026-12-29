'use strict'
// MIT licensed. Deterministic practice traces, never taken from a vehicle.
const waveExamples=[
 {id:'timing',title:'Crank and cam',detail:'Synthetic 36−1 wheel and cam reference · 1,000 RPM',columns:['CKP (V)','CMP (V)'],dt:0.02,count:12001,at:t=>[Math.floor(t*.6)%36===35?0:t*.6%1<.5?5:0,t%120>=20&&t%120<70?5:0]},
 {id:'current',title:'Starter current',detail:'Four positions · third peak at 75% · two cycles',columns:['Starter (A)'],dt:0.5,count:2401,at:t=>[[160,160,120,160][Math.floor(t/150)%4]*Math.sin(Math.PI*(t%150)/150)**2]},
 {id:'duty',title:'PWM command',detail:'100 Hz · 35% duty · 0–5 V',columns:['PWM (V)'],dt:.01,count:5001,at:t=>[t%10<3.5?5:0]},
 {id:'pair',title:'Differential signal',detail:'Mirrored transitions · two voltage channels',columns:['High (V)','Low (V)'],dt:.0001,count:2001,at:t=>{const bit=Number('0100110101110010'[Math.floor(t*500)%16]);return [2.5+bit,2.5-bit]}}
]
function waveCSV(item){
 const rows=['Time (ms),'+item.columns.join(',')]
 for(let i=0;i<item.count;i++){
 const t=+(i*item.dt).toFixed(6)
 rows.push([t,...item.at(t).map(v=>+v.toFixed(5))].join(','))
 }
 return rows.join('\n')+'\n'
}
async function practice(index){
 const item=waveExamples[index]
 await openTrace({demo:true,title:'Synthetic · '+item.title},new Blob([waveCSV(item)]))
 trace.a=0;trace.b=index===1?trace.hi:index===2?1000:Math.round(trace.hi/2)
 if(index===1){$('mode').value='compression';$('order').value='1 2 3 4';$('cycles').value='2';modeChanged()}
 if(index===0)$('crankRPM').value=1000
 plot()
}
function wavePanel(){
 return `<section><div class=row><div class=grow><em>Open waveform library · MIT</em><h2>Practice captures</h2></div><button onclick="hantekPicker.click()">Hantek demo import</button><input id=hantekPicker type=file hidden accept=".csv,.txt" onchange="demoFile(this)"></div>
 <small>These generated examples teach measurement techniques. They are not known-good vehicle references.</small>
 <div class=two>${waveExamples.map((w,i)=>`<div style="background:#12161b;padding:14px;border-radius:10px"><h3>${w.title}</h3><svg viewBox="0 0 300 60" width="100%" height="60" aria-hidden=true>${w.columns.map((_,k)=>{const v=Array.from({length:601},(_,j)=>w.at(j*w.dt*(w.count-1)/600)[k]),min=Math.min(...v),span=Math.max(...v)-min||1;return `<polyline fill="none" stroke="${k?'#78cefa':'#ffac61'}" points="${v.map((y,x)=>x*.5+','+(52-(y-min)/span*42)).join(' ')}"/>`}).join('')}</svg><small>${w.detail}</small><div class=row style="margin-top:10px"><button onclick="practice(${i})">Open example</button><button onclick="downloadBlob(new Blob([waveCSV(waveExamples[${i}])]),'synthetic-${w.id}.csv')">CSV</button></div></div>`).join('')}</div>
 <small>Export numeric CSV or tab-separated text from your scope. The demo importer opens a temporary practice trace, separate from job records.</small></section>`
}
function normalizeDemo(raw,mode,interval,skip){
 const lines=raw.replace(/^\uFEFF/,'').trim().split(/\r\n?|\n/).slice(skip).filter(l=>l.trim())
 if(!lines.length)throw Error('No rows after skipped lines.')
 const sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':','
 const cells=s=>s.trim().split(sep).map(t=>t.trim().replace(/^"(.*)"$/,'$1').trim())
 if(mode==='time')return lines.join('\n')
 if(!Number.isFinite(interval)||interval<=0)throw Error('Enter a positive sample interval in microseconds.')
 const indexed=mode==='index'
 const start=cells(lines[0]).some(v=>!Number.isFinite(Number(sep===';'?v.replace(',','.'):v)))?1:0
 const n=cells(lines[0]).length-Number(indexed)
 if(n<1||n>8)throw Error('Choose 1–8 signal columns.')
 const out=[['Time (us)',...Array.from({length:n},(_,k)=>'CH '+(k+1))].join(',')]
 let previous
 for(let i=start;i<lines.length;i++){
 const parts=cells(lines[i])
 if(indexed){
 const index=parts.shift()
 if(!index||!Number.isInteger(+index)||previous!==undefined&&+index!==previous+1)throw Error('Sample indexes must increase by one.')
 previous=+index
 }
 if(parts.length!==n)throw Error('Inconsistent number of channels.')
 out.push([(i-start)*interval,...parts.map(v=>sep===';'?v.replace(',','.'):v)].join(','))
 }
 return out.join('\n')
}
async function demoFile(input){
 const f=input.files[0];input.value='';if(!f)return
 if(f.size>12*1048576)return alert('Use a text export under 12 MB.')
 const raw=await f.text()
 dialog('Hantek demo import',`<small>Preview the first five lines and match the layout. Skip metadata before the column header.</small><pre style="overflow:auto">${esc(raw.slice(0,800).split('\n').slice(0,5).join('\n'))}</pre><label>Layout<select name=layout><option value=time>Time, then channels</option><option value=index>Sample number, then channels</option><option value=values>Signal columns only</option></select></label><label>Metadata lines to skip<input name=skip type=number min=0 step=1 value=0 required></label><label>Sample interval (µs) for non-time layouts<input name=dt type=number step=any min=0></label><p id=demoError></p>`,'Open practice trace',d=>{
 try{
 const body=normalizeDemo(raw,d.layout,+d.dt,+d.skip)
 if(new Blob([body]).size>12*1048576)throw Error('Normalized capture exceeds 12 MB.')
 parseTrace(body)
 openTrace({title:'Demo · '+f.name,demo:true},new Blob([body])).catch(e=>alert(e.message))
 }catch(e){$('demoError').textContent=e.message;return false}
 })
}
