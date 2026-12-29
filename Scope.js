'use strict'
let trace=null
function exportWave(){
 const c=$('wave'),o=document.createElement('canvas'),d=devicePixelRatio||1
 o.width=c.width;o.height=c.height+Math.ceil(96*d)
 const g=o.getContext('2d')
 g.fillStyle='#0d1015';g.fillRect(0,0,o.width,o.height);g.drawImage(c,0,56*d)
 g.scale(d,d);g.font='bold 15px Segoe UI';g.fillStyle='#ffb764';g.fillText('Open Waveforms   /   '+trace.title,12,21,o.width/d-22)
 g.fillStyle='#e2e5eb';g.font='13px Consolas'
 g.fillText($('labela').textContent+'    '+$('labelb').textContent+'    '+$('delta').textContent,12,43,o.width/d-22)
 g.fillText(trace.ref&&referenceWindow(trace)?'Reference: '+trace.ref.name+'   Shift: '+trace.ref.shift+' ms':'Horizontal axis: '+(trace.unit||'unspecified')+'   |   Frequency assumes one full cycle',12,o.height/d-14,o.width/d-22)
 o.toBlob(b=>downloadBlob(b,'BayNotes-scope.png'),'image/png')
}
const colors=['#ffb764','#76d4fb','#88e1ae','#e9a3f7','#ff8585','#a9a5ff','#f3ea78','#77f3ec']
function parseTrace(csv){
 const lines=csv.replace(/^\uFEFF/,'').trim().split(/\r\n?|\n/).filter(s=>s.trim())
 const delimiter=lines[0]?.includes('\t')?'\t':lines[0]?.includes(';')?';':','
 const split=l=>l.split(delimiter).map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim())
 if(lines.length<2)throw Error('At least two samples required.')
 const first=split(lines[0]),n=first.length-1
 if(n<1||n>8)throw Error('Expected time and one to eight signal columns.')
 const num=s=>s===''?NaN:Number(delimiter===';'?s.replace(',','.'):s)
 let header=!Number.isFinite(num(first[0])),offset=Number(header)
 let labels=header?first.slice(1):Array.from({length:n},(_,i)=>'CH '+(i+1)),unit=header?first[0]:''
 if(lines[offset]&&/^\(?\s*(ms|s|us|µs|μs|ns)\s*\)?$/i.test(split(lines[offset])[0])){
 const units=split(lines[offset++]);unit=units[0];labels=labels.map((l,i)=>l+' '+(units[i+1]||'')) }
 const count=lines.length-offset
 if(count<2||count>250000)throw Error('Use 2 to 250,000 sample rows per capture.')
 const time=new Float64Array(count),signals=labels.map((name,i)=>({name:name||'CH '+(i+1),min:Infinity,max:-Infinity,data:new Float64Array(count)}))
 for(let i=0;i<count;i++){
 const parts=split(lines[i+offset]),row=parts.map(num)
 if(row.length!==n+1||!row.every(Number.isFinite))throw Error('Invalid numeric sample at data row '+(i+1)+'. Check separators or missing values.')
 time[i]=row[0]
 if(i&&time[i]<=time[i-1])throw Error('Time must increase on every row.')
 signals.forEach((s,k)=>{const v=row[k+1];s.data[i]=v;s.min=Math.min(s.min,v);s.max=Math.max(s.max,v)})
 }
 const detected=unit.toLowerCase().replace(/[μµ]/g,'u').match(/(?:^|[^a-z])(ns|us|ms|s|seconds?)(?:$|[^a-z])/)
 return {time,signals,count,unit:detected?detected[1].replace(/^seconds?$/,'s'):''}
}
function scopeLibrary(){
 if(trace)return scopeView()
 return `<div class=stack><section class=hero><div class=row><div class=grow><em>Waveform viewer</em><h2>Compare signals and measure timing</h2></div><button onclick="demoTrace()">Try sample</button><button class=primary onclick="tracePicker.click()">Open CSV</button><input hidden type=file id=tracePicker accept=".csv" onchange="standaloneTrace(this)"></div>
 <p class=muted>Open a CSV for temporary analysis. Files stay in this tab. Only saved presets persist.</p>
 <details><summary>CSV format</summary><p>Use increasing time in the first column and up to eight numeric channels. Optional header and units rows. Comma, semicolon or tab separated. Up to 250,000 rows and 12 MB.</p><pre>Time (ms),CKP (V),CMP (V)
0,0,5
0.1,5,5
0.2,5,0</pre></details></section>
 ${wavePanel()}</div>`
}
async function standaloneTrace(input){
 const f=input.files[0];if(!f)return
 input.value=''
 try{await openTrace({title:f.name},f)}catch(e){alert(e.message)}
}
function demoTrace(){
 let s='Time (ms),Signal A (V),Signal B (V)\n'
 for(let i=0;i<=2000;i++)s+=i/20+','+(i%400<200?5:0)+','+(i%800>=100&&i%800<500?5:0)+'\n'
 openTrace({title:'Synthetic • 50 Hz and 25 Hz',demo:true},new Blob([s]))
}
async function openTrace(r,b){
 if(b.size>12*1048576)throw Error('CSV exceeds 12 MB.')
 const parsed=parseTrace(await b.text())
 trace={...parsed,title:r.title,source:r.id,preview:r.demo,lo:0,hi:parsed.count-1,a:0,b:Math.max(1,Math.round((parsed.count-1)/5)),cursor:'a',visible:parsed.signals.map(()=>true)}
 render(6);window.scrollTo(0,0)
}
function scopeView(){
 const t=trace
 return `<section><div class=row><div class=grow><em>${t.count.toLocaleString()} samples · Independent channel scales</em><h2>${esc(t.title)}</h2></div><button onclick="trace=null;render(6)">Back to library</button></div>
 <div class="row waveControls"><label>Time unit<select id=waveUnit onchange="trace.unit=this.value;plot()">${opts(['','s','ms','us','ns'],t.unit)}</select></label>
 ${t.signals.map((s,i)=>`<label style="color:${colors[i]}"><input type=checkbox ${t.visible[i]?'checked':''} onchange="trace.visible[${i}]=this.checked;plot()">${esc(s.name)}</label>`).join('')}
 <div class=grow></div><button onclick="exportWave()">Save plot</button><button onclick="zoomTrace()">Zoom A–B</button><button onclick="trace.lo=0;trace.hi=trace.count-1;plot()">Reset</button></div>
 ${analysisOptions()}${compareOptions()}<canvas id=wave></canvas>
 <div class=two>${['a','b'].map(k=>`<label class=mono><span id="label${k}"></span><input type=range min=0 max=${t.count-1} value=${t[k]} id="range${k}" oninput="trace['${k}']=+this.value;plot()"></label>`).join('')}</div>
 <div class=row><div class=grow><b id=delta class=answer></b><br><small id=cue></small></div></div><div id=readings class=scroll></div>
 <small>Δt uses the selected time unit. Frequency assumes A–B spans exactly one period. Channel statistics use the visible time window. Min and max are measured samples.</small></section>`
}
function canAppendTrace(){return false}
function zoomTrace(){let t=trace;if(t.a===t.b)return toast('Separate the cursors first');t.lo=Math.min(t.a,t.b);t.hi=Math.max(t.a,t.b);plot()}
function bindTrace(){
 if(!$('wave'))return
 $('wave').onclick=e=>{
 const t=trace,r=e.target.getBoundingClientRect(),fraction=Math.max(0,Math.min(1,(e.clientX-r.left-72)/(r.width-84)))
 const target=t.time[t.lo]+fraction*(t.time[t.hi]-t.time[t.lo])
 let l=t.lo,h=t.hi
 while(l<h){let m=(l+h)>>1;if(t.time[m]<target)l=m+1;else h=m}
 t[t.cursor]=l>t.lo&&target-t.time[l-1]<t.time[l]-target?l-1:l
 t.cursor=t.cursor==='a'?'b':'a';plot()
 }
 if(trace.ref)renderRef();else plot();bindAnalysis()
}
window.addEventListener('resize',()=>{if($('wave'))plot()})
const fmt=v=>Number(v.toPrecision(6)).toString()
function plot(){clearAnalysis();
 const t=trace,c=$('wave'),dpr=devicePixelRatio||1,w=c.clientWidth
 const series=t.signals.map((s,i)=>({...s,i})).filter(s=>t.visible[s.i])
 const h=Math.max(220,series.length*140)+32
 c.style.height=h+'px';c.width=w*dpr;c.height=h*dpr
 const g=c.getContext('2d');g.scale(dpr,dpr);g.font='12px Consolas'
 const step=(h-32)/Math.max(1,series.length),width=w-84
 const start=t.time[t.lo],span=t.time[t.hi]-start
 const x=i=>72+(t.time[i]-start)/span*width
 const line=(a,b,c,d,color)=>{g.beginPath();g.strokeStyle=color;g.moveTo(a,b);g.lineTo(c,d);g.stroke()}
 for(let i=0;i<=10;i++){let px=72+i*width/10;line(px,8,px,h-25,'#25303a')
 if(i%(w<650?5:2)===0){g.fillStyle='#adb5c0';g.fillText(fmt(start+span*i/10),Math.min(px-8,w-56),h-6)}}
 const rows=[],ref=referenceWindow(t)
 series.forEach((s,k)=>{
 let min=Infinity,max=-Infinity
 for(let i=t.lo;i<=t.hi;i++){min=Math.min(min,s.data[i]);max=Math.max(max,s.data[i])}
 let top=step*k+24,band=step-36
 const over=ref&&ref.channel===s.i
 const ymax=over?Math.max(max,ref.max):max,ymin=over?Math.min(min,ref.min):min
 const y=v=>top+band*(ymax===ymin ? .5 : (ymax-v)/(ymax-ymin))
 for(let i=0;i<=4;i++){let py=top+i*band/4;line(72,py,w-12,py,'#283039')}
 g.fillStyle=colors[s.i];g.fillText(s.name,7,top-7)
 g.fillText(fmt(ymax),6,top+12);g.fillText(fmt(ymin),6,top+band)
 g.beginPath();g.strokeStyle=colors[s.i];g.lineWidth=1.5
 for(let i=t.lo;i<=t.hi;i++)g.lineTo(x(i),y(s.data[i]))
 g.stroke();g.lineWidth=1
 if(over){
 g.save();g.beginPath();g.setLineDash([6,4]);g.lineWidth=1.8;g.strokeStyle='#ec96de'
 for(let i=ref.first;i<=ref.last;i++)g.lineTo(72+(ref.at(i)-start)/span*width,y(ref.d[i]))
 g.stroke();g.restore()
 }
 rows.push([s.name,...[s.data[t.a],s.data[t.b],s.data[t.b]-s.data[t.a],min,max,max-min].map(fmt)])
 })
 for(const k of ['a','b']){
 let i=t[k],px=x(i),slider=$('range'+k)
 slider.min=t.lo;slider.max=t.hi;slider.value=i
 $('label'+k).textContent=k.toUpperCase()+' · '+fmt(t.time[i])+' '+t.unit
 line(px,0,px,h-22,k==='a'?'#fbf6da':'#c3adff')
 g.fillStyle='#fff';g.fillText(k.toUpperCase(),px-4,12)
 }
 const diff=Math.abs(t.time[t.b]-t.time[t.a]),scale={s:1,ms:1e-3,us:1e-6,ns:1e-9}[t.unit]
 $('delta').textContent=!scale?'Select a time unit':'Δt '+fmt(diff)+' '+t.unit+(diff?' · '+fmt(1/(diff*scale))+' Hz':'')
 $('cue').textContent='Click waveform to place '+t.cursor.toUpperCase()+' or use the sliders.'
 $('readings').innerHTML='<table><thead><tr><th>Channel</th><th>A</th><th>B</th><th>B − A</th><th>Min</th><th>Max</th><th>Peak–peak</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 t.details=rows.map(r=>r[0]+' · A '+r[1]+' · B '+r[2]+' · Δ '+r[3]+' · p-p '+r[6])
}
