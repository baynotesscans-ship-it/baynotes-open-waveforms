'use strict'
// MIT: UI for TraceCore; analysis does not classify vehicle faults.
function signalTools(){
 const ch=trace.signals.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join('')
 return `<details id="signalTools"><summary>Automatic measurements · PWM · CAN pair · ramp · crank gaps</summary>
 <div class="two"><label>Measurement<select id="metricMode"><option value="basic">Basic / RMS</option><option value="pulse">Frequency / duty cycle</option><option value="pair">Differential &amp; common mode</option><option value="ramp">Current / voltage ramp</option><option value="gap">Crank gap candidates</option></select></label>
 <label>Channel<select id="metricChannel">${ch}</select></label></div>
 <div class="two" id="metricThresholds" hidden><label>Threshold (signal units)<input id="metricLevel" type="number" step="any"></label><label>Hysteresis (signal units)<input id="metricHyst" type="number" min="0" step="any"></label></div>
 <div id="metricPair" hidden><label>Second channel<select id="metricSecond">${ch}</select></label><small>Use channels with matching physical units and scales. Subtraction is first minus second; common mode is their average. This is signal inspection, not CAN decoding.</small></div>
 <label id="metricGap" hidden>Minimum gap / median rising-edge period<input id="metricGapRatio" type="number" min="1.01" step="0.1" value="1.6"></label>
 <small id="metricHint">Results use the A–B interval. RMS and average integrate between samples with linear interpolation.</small>
 <div class="row"><button class="primary" onclick="measureSignals()">Measure A–B</button><button id="metricCopy" disabled onclick="copySignalMetrics()">Copy results</button>${typeof active==='function'?'<button id="metricAppend" disabled onclick="appendSignalMetrics()">Append results to RO</button>':''}</div>
 <div id="metricStatus" role="status" class="info"></div></details>`
}
function metricModeChanged(){
 const m=$('metricMode').value
 $('metricThresholds').hidden=!['pulse','gap'].includes(m)
 $('metricPair').hidden=m!=='pair'
 $('metricGap').hidden=m!=='gap'
 $('metricHint').textContent=({
  basic:'A–B interval. Mean and RMS integrate between samples using linear interpolation.',
  pulse:'Uses complete rising-to-rising cycles only. Adjust threshold and hysteresis; short or sparse captures may not contain a complete period.',
  pair:'Inspect synchronized, identically scaled channels. Compare against vehicle-specific service information; no protocol decoding or pass/fail.',
  ramp:'Reports endpoint slope and extrema across A–B. Place cursors at the beginning and end of the ramp, excluding switching/flyback events.',
  gap:'Reports unusually long rising-edge intervals relative to their median. Missing-tooth, RPM or TDC inference requires confirmed wheel geometry and stable speed.'
 })[m]
 clearSignalMetrics()
}
function setMetricThreshold(){
 const s=trace.signals[+$('metricChannel').value],span=s.max-s.min
 $('metricLevel').value=Number((s.min+span/2).toPrecision(8))
 $('metricHyst').value=Number((span*.05).toPrecision(6))
 clearSignalMetrics()
}
function clearSignalMetrics(){
 if(!$('metricStatus'))return
 $('metricStatus').textContent='';$('metricCopy').disabled=true
 if($('metricAppend'))$('metricAppend').disabled=true
}
function bindSignalTools(){
 if(!$('signalTools'))return
 $('metricSecond').selectedIndex=Math.min(1,trace.signals.length-1)
 $('metricChannel').onchange=setMetricThreshold
 $('metricMode').onchange=metricModeChanged
 $('signalTools').oninput=clearSignalMetrics
 setMetricThreshold();metricModeChanged()
}
function measureSignals(){
 clearSignalMetrics()
 const t=trace,a=Math.min(t.a,t.b),b=Math.max(t.a,t.b),ch=+$('metricChannel').value,m=$('metricMode').value
 const level=$('metricLevel').valueAsNumber,hyst=$('metricHyst').valueAsNumber,rows=[]
 const number=x=>x===null?'Not resolved':fmt(x)
 const row=(k,v,unit='')=>rows.push(k+': '+number(v)+(v===null?'':' '+unit))
 try{
  const base=TraceCore.metrics(t,a,b,ch)
  rows.push('A–B · '+t.signals[ch].name)
  row('Duration',base.duration*1000,'ms');row('Samples',base.samples)
  row('Median sample interval',base.medianInterval*1e6,'µs');row('Largest sample interval',base.maxInterval*1e6,'µs')
  if(m==='basic'||m==='ramp'){
   row('Minimum',base.min);row('Maximum',base.max);row('Peak-to-peak',base.vpp);row('Mean',base.mean);row('RMS',base.rms);row('AC RMS',base.acRms)
   if(m==='ramp'){row('Endpoint slope',base.slope/1000,'signal units/ms');rows.push('Endpoint slope only; not an inferred injector or coil fault.')}
  }else if(m==='pulse'){
   const p=TraceCore.pulse(t,a,b,ch,level,hyst)
   row('Threshold',level);row('Hysteresis',hyst);row('Complete cycles',p.cycles);row('Frequency',p.frequency,'Hz');row('Period',p.period===null?null:p.period*1000,'ms');row('High width',p.highWidth===null?null:p.highWidth*1000,'ms');row('Duty',p.duty,'%');row('Period spread',p.periodSpread===null?null:p.periodSpread*1000,'ms')
   if(!p.cycles)rows.push('No complete cycles. Widen A–B, verify threshold or use a faster capture.')
   else if(base.maxInterval>p.period/10)rows.push('Caution: sparse or irregular sampling; timing may be inaccurate.')
  }else if(m==='pair'){
   const c=+$('metricSecond').value,p=TraceCore.paired(t,a,b,ch,c)
   rows.push('Second channel: '+t.signals[c].name,'Confirm identical units, probes and polarity.')
   row('Differential minimum',p.diffMin);row('Differential maximum',p.diffMax);row('Common-mode minimum',p.commonMin);row('Common-mode maximum',p.commonMax)
  }else{
   const g=TraceCore.gaps(t,a,b,ch,level,hyst,$('metricGapRatio').valueAsNumber)
   row('Rising edges',g.edges);row('Median edge period',g.base===null?null:g.base*1000,'ms');row('Gap candidates',g.gaps.length)
   for(const p of g.gaps.slice(0,20))rows.push('At '+fmt(p.time*1000)+' ms · '+fmt(p.interval*1000)+' ms · '+fmt(p.ratio)+'× median')
   if(g.gaps.length>20)rows.push('Showing first 20 candidates.')
   rows.push('Candidates only. Not a decoded wheel pattern or timing diagnosis.')
  }
  $('metricStatus').textContent=rows.join('\n');$('metricCopy').disabled=false
  if($('metricAppend'))$('metricAppend').disabled=!canAppendTrace()
 }catch(e){$('metricStatus').textContent=e.message}
}
function copySignalMetrics(){
 const result=$('metricStatus').textContent;if(!result||$('metricCopy').disabled)return
 // Local file export also works when file:// has no clipboard permission.
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(result).then(()=>toast('Results copied'),()=>downloadBlob(new Blob([result]),'BayNotes-measurements.txt'))
 else downloadBlob(new Blob([result]),'BayNotes-measurements.txt')
}
function appendSignalMetrics(){
 if(typeof canAppendTrace!=='function'||!canAppendTrace()||$('metricAppend').disabled)return
 const j=active();j.memo+=(j.memo?'\n':'')+trace.title+'\n'+$('metricStatus').textContent;save();toast('Measurements added to #'+j.ro)
}
