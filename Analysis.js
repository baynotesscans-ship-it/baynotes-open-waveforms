'use strict'
function analysisOptions(){
 const ch=trace.signals.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('')
 return `<details id=analysis><summary>CKP / CMP timing, relative compression & presets</summary>
 <div class="row line"><label class=grow>Local preset<select id=profileList><option value="">Choose a saved setup</option></select></label><button onclick="applyProfile()">Load</button><button onclick="saveProfile()">Save setup</button></div>
 <small>Presets save channel assignments and analysis settings in this browser. Match channel order, polarity and units before reuse.</small>
 <div class=two><label>Analysis<select id=mode><option value=phase>CKP / CMP edge timing</option><option value=compression>Relative compression</option></select></label>
 <label id=firstLabel><span id=firstName>CKP</span><select id=first>${ch}</select></label></div>
 <div id=phaseFields>
 <div class=four><label>CMP<select id=second>${ch}</select></label><label>CKP threshold<input type=number id=ckThreshold step=any></label><label>CMP threshold<input type=number id=cmThreshold step=any></label><label>Crank RPM<input type=number id=crankRPM step=any min=0 placeholder="Optional"></label></div>
 <div class=two><label>CKP edge<select id=ckEdge><option>Rising</option><option>Falling</option></select></label><label>CMP edge<select id=cmEdge><option>Rising</option><option>Falling</option></select></label></div>
 <small>Place A just before a repeatable crank reference and B after the cam event. Measures the first selected CKP crossing after A to each following CMP edge through B. Degrees use constant RPM. No TDC or missing-tooth detection. Compare the same edges with a verified trace.</small></div>
 <div id=compressionFields hidden><div class=four><label>Firing sequence<input id=order placeholder="1 3 4 2"></label><label>Current baseline<input id=baseline type=number step=any value=0></label><label>Peak polarity<select id=polarity><option>Positive</option><option>Negative</option></select></label><label>Complete cycles<input id=cycles type=number min=1 max=20 value=1></label></div>
 <small>Use starter current with a known baseline. Span complete 720° cycles between A and B, starting halfway between peaks before the first listed cylinder. Use position numbers if unsynchronized. Equal time windows assume even firing and stable cranking. Compare with the trace before assigning cylinders.</small></div>
 <div class=row><button class=primary onclick="analyze()">Analyze selection</button></div><div id=analysisOut class=info></div></details>`
}
const profileKeys=['mode','first','second','ckThreshold','cmThreshold','crankRPM','ckEdge','cmEdge','order','baseline','polarity','cycles','waveUnit']
function vehicleKey(){return 'Local'}
function profiles(){return Array.isArray(db.profiles)?db.profiles:[]}
function profileList(){
 $('profileList').innerHTML='<option value="">Choose a saved setup</option>'+profiles().map((p,i)=>`<option value="${i}" ${p.vehicle===vehicleKey()?'selected':''}>${esc(p.vehicle)} · ${esc(p.name)}</option>`).join('')
}
function saveProfile(){
 const name=prompt('Setup name for '+vehicleKey());if(!name?.trim())return
 const p={vehicle:vehicleKey(),name:name.trim(),values:Object.fromEntries(profileKeys.map(k=>[k,$(k).value])),names:trace.signals.map(s=>s.name)}
 const list=profiles(),idx=list.findIndex(v=>v.vehicle===p.vehicle&&v.name===p.name)
 if(idx>=0&&!confirm('Replace this setup?'))return
 list[idx<0?list.length:idx]=p;db.profiles=list;save();profileList();toast('Preset saved')
}
function applyProfile(){
 const p=profiles()[$('profileList').value];if(!p)return
 if(+p.values.first>=trace.signals.length||p.values.mode==='phase'&&+p.values.second>=trace.signals.length)return toast('Required channel missing')
 if(JSON.stringify(p.names)!==JSON.stringify(trace.signals.map(s=>s.name))&&!confirm('Channel labels differ. Use these channel positions anyway?'))return
 profileKeys.forEach(k=>$(k).value=p.values[k]);trace.unit=$('waveUnit').value;modeChanged();plot()
}
function modeChanged(){
 const phase=$('mode').value==='phase'
 $('phaseFields').hidden=!phase;$('compressionFields').hidden=phase;$('firstName').textContent=phase?'CKP':'Starter current';clearAnalysis()
}
function clearAnalysis(){if($('analysisOut')){$('analysisOut').textContent=''}}
function bindAnalysis(){
 $('second').selectedIndex=Math.min(1,trace.signals.length-1)
 for(const [a,b] of [['first','ckThreshold'],['second','cmThreshold']]){
 const auto=()=>{const s=trace.signals[+$(a).value];if(s)$(b).value=Number(((s.min+s.max)/2).toPrecision(6))}
 $(a).onchange=auto;auto()
 }
 $('mode').onchange=modeChanged;$('analysis').oninput=clearAnalysis;profileList();modeChanged()
}
function crossings(t,ch,level,rise,a,b){
 const d=t.signals[ch].data,out=[]
 for(let i=a+1;i<=b;i++){
 if(rise?d[i-1]<level&&d[i]>=level:d[i-1]>level&&d[i]<=level)out.push(t.time[i-1]+(t.time[i]-t.time[i-1])*(level-d[i-1])/(d[i]-d[i-1]))
 }
 return out
}
function analyze(){
 const t=trace,a=Math.min(t.a,t.b),b=Math.max(t.a,t.b),c=+$('first').value,out=$('analysisOut')
 clearAnalysis()
 if(a===b||!t.unit){out.textContent='Choose a time unit and separate A and B.';return}
 const ms={s:1000,ms:1,us:.001,ns:.000001}[t.unit],lines=[]
 if($('mode').value==='phase'){
 const m=+$('second').value,k=$('ckThreshold').valueAsNumber,l=$('cmThreshold').valueAsNumber,rpm=$('crankRPM').valueAsNumber
 if(m===c||!Number.isFinite(k+l)||rpm<=0){out.textContent='Choose two different channels, enter thresholds and use positive RPM or leave it blank.';return}
 const edges=crossings(t,c,k,$('ckEdge').value==='Rising',a,b),cams=crossings(t,m,l,$('cmEdge').value==='Rising',a,b).filter(v=>v>=edges[0])
 if(!cams.length){out.textContent='No qualifying CKP / CMP pair. Check cursors, edges and thresholds.';return}
 lines.push('CKP '+t.signals[c].name+' '+$('ckEdge').value+' @ '+k+' · CMP '+t.signals[m].name+' '+$('cmEdge').value+' @ '+l,'Reference '+fmt(edges[0])+' '+t.unit+' · '+edges.length+' crank edges · '+cams.length+' cam events'+(rpm?' · '+rpm+' RPM':''))
 let n=0
 for(const cam of cams.slice(0,40)){while(n+1<edges.length&&edges[n+1]<=cam)n++
 const dt=(cam-edges[0])*ms
 lines.push('CAM '+fmt(cam)+' '+t.unit+' · CKP edge '+(n+1)+' · Δ '+fmt(dt)+' ms'+(rpm?' · ≈ '+fmt(dt*rpm*.006)+'° from reference':''))}
 if(cams.length>40)lines.push('Showing first 40 events.')
 }else{
 const names=$('order').value.trim().split(/[\s,/-]+/),cycles=$('cycles').valueAsNumber,base=$('baseline').valueAsNumber,sign=$('polarity').value==='Positive'?1:-1
 if(names.length<2||names.length>16||new Set(names).size!==names.length||!Number.isInteger(cycles)||cycles<1||cycles>20||!Number.isFinite(base)){out.textContent='Enter 2–16 unique positions, a baseline and 1–20 complete cycles.';return}
 const total=names.length*cycles,peaks=Array(total).fill(-Infinity),counts=Array(total).fill(0)
 for(let i=a;i<b;i++){let bin=Math.min(total-1,Math.floor(total*(t.time[i]-t.time[a])/(t.time[b]-t.time[a])));peaks[bin]=Math.max(peaks[bin],sign*(t.signals[c].data[i]-base));counts[bin]++}
 if(Math.min(...counts)<3||Math.min(...peaks)<=0){out.textContent='Insufficient positive peak data. Check baseline, polarity and selection.';return}
 const avg=names.map((_,i)=>peaks.filter((v,z)=>z%names.length===i).reduce((s,v)=>s+v,0)/cycles),max=Math.max(...avg)
 lines.push('Relative compression · '+t.signals[c].name+' · '+cycles+' cycle(s) · baseline '+base+' · '+$('polarity').value)
 names.forEach((v,i)=>lines.push(v+' · mean peak '+fmt(avg[i])+' · '+(100*avg[i]/max).toFixed(1)+'% of strongest'))
 lines.push('Relative peaks only. Cylinder labels require a sync reference.')
 }
 out.textContent=lines.join('\n')
}
