'use strict'
// MIT licensed. Deterministic practice traces, never taken from a vehicle.
const waveExamples=[
 {id:'timing',title:'Crank and cam',detail:'Synthetic 36−1 wheel and cam reference · 1,000 RPM',columns:['CKP (V)','CMP (V)'],dt:0.02,count:12001,at:t=>[Math.floor(t*.6)%36===35?0:t*.6%1<.5?5:0,t%120>=20&&t%120<70?5:0]},
 {id:'current',title:'Starter current',detail:'Four positions · third peak at 75% · two cycles',columns:['Starter (A)'],dt:0.5,count:2401,at:t=>[[160,160,120,160][Math.floor(t/150)%4]*Math.sin(Math.PI*(t%150)/150)**2]},
 {id:'duty',title:'PWM command',detail:'100 Hz · 35% duty · 0–5 V',columns:['PWM (V)'],dt:.01,count:5001,at:t=>[t%10<3.5?5:0]},
 {id:'pair',title:'Differential signal',detail:'Mirrored transitions · two voltage channels',columns:['High (V)','Low (V)'],dt:.0001,count:2001,at:t=>{const bit=Number('0100110101110010'[Math.floor(t*500)%16]);return [2.5+bit,2.5-bit]}},
 {id:'ramp',title:'Actuator current ramp',detail:'Synthetic linear ramp · 2 A in 4 ms · command trace',columns:['Current (A)','Command (V)'],dt:.02,count:1501,at:t=>{const x=t%10;return [x<4?x/2:x<4.4?2*(4.4-x)/.4:0,x<4?5:0]}},
 {id:'four-channel',title:'Four-channel timing exercise',detail:'Synthetic synchronized drive, current, supply and sync',columns:['Drive (V)','Current (A)','Supply (V)','Sync (V)'],dt:.02,count:3001,at:t=>{const x=t%20;return [x<6?5:0,x<6?x/3:0,x<6?12.2-.2*x/6:12.2,t%40<2?5:0]}}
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
 trace.a=0;trace.b=index===1||index===2||index===3||index===5?trace.hi:index===4?200:Math.round(trace.hi/2)
 if(index===1){$('mode').value='compression';$('order').value='1 2 3 4';$('cycles').value='2';modeChanged()}
 if(index===0)$('crankRPM').value=1000
 plot()
}
function wavePanel(){
 return `<section><div class=row><div class=grow><em>Open waveform library · MIT</em><h2>Practice captures</h2></div><button onclick="hantekPicker.click()">Hantek demo import</button><input id=hantekPicker type=file hidden accept=".csv,.tsv,.txt" onchange="demoFile(this)"></div>
 <small>These generated examples teach measurement techniques. They are not known-good vehicle references.</small>
 <div class=two>${waveExamples.map((w,i)=>`<div style="background:#12161b;padding:14px;border-radius:10px"><h3>${w.title}</h3><svg viewBox="0 0 300 60" width="100%" height="60" aria-hidden=true>${w.columns.map((_,k)=>{const v=Array.from({length:601},(_,j)=>w.at(j*w.dt*(w.count-1)/600)[k]),min=Math.min(...v),span=Math.max(...v)-min||1;return `<polyline fill="none" stroke="${k?'#78cefa':'#ffac61'}" points="${v.map((y,x)=>x*.5+','+(52-(y-min)/span*42)).join(' ')}"/>`}).join('')}</svg><small>${w.detail}</small><div class=row style="margin-top:10px"><button onclick="practice(${i})">Open example</button><button onclick="downloadBlob(new Blob([waveCSV(waveExamples[${i}])]),'synthetic-${w.id}.csv')">CSV</button></div></div>`).join('')}</div>
 <small>Target: Hantek 6074BE. If the vendor application exports a spreadsheet, save it as UTF-8 CSV first. Only numeric text is supported; live USB and native AMR/XLS/XLSX are not implemented. The demo importer opens a temporary practice trace, separate from job records.</small></section>`
}
function normalizeDemo(raw,mode,interval,skip){return TraceCore.normalize(raw,mode,interval,skip)}
async function demoFile(input){
 const f=input.files[0];input.value='';if(!f)return
 if(f.size>12*1048576)return alert('Use a text export under 12 MB.')
 const raw=await f.text()
 dialog('Hantek demo import',`<small>Preview the first five lines and match the layout. Confirm physical units and probe scaling before analysis. Skip metadata before the column header.</small><pre style="overflow:auto">${esc(raw.slice(0,800).split('\n').slice(0,5).join('\n'))}</pre><label>Layout<select name=layout><option value=time>Time, then channels</option><option value=index>Sample number, then channels</option><option value=values>Signal columns only</option></select></label><label>Metadata lines to skip<input name=skip type=number min=0 step=1 value=0 required></label><label>Sample interval (µs) for non-time layouts<input name=dt type=number step=any min=0></label><p id=demoError></p>`,'Open practice trace',d=>{
 try{
 const body=normalizeDemo(raw,d.layout,+d.dt,+d.skip)
 if(new Blob([body]).size>12*1048576)throw Error('Normalized capture exceeds 12 MB.')
 parseTrace(body)
 openTrace({title:'Demo · '+f.name,demo:true},new Blob([body])).catch(e=>alert(e.message))
 }catch(e){$('demoError').textContent=e.message;return false}
 })
}
