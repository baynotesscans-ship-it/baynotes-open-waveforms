'use strict'
// MIT licensed; no vendor samples or hardware code. Numeric tabular captures only.
const TraceCore=(()=>{
 const timeFactors=Object.freeze({s:1,ms:1e-3,us:1e-6,ns:1e-9})
 const timeUnit=s=>{const m=String(s).toLowerCase().replace(/[μµ]/g,'u').match(/(?:^|[^a-z])(ns|us|ms|s|seconds?)(?:$|[^a-z])/);return m?m[1].replace(/^seconds?$/,'s'):''}
 const csvCell=v=>/[",\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v)
 function split(line,sep){
  const out=[];let field='',quoted=false,closed=false
  for(let i=0;i<line.length;i++){
   const c=line[i]
   if(quoted){if(c==='"'){if(line[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c}
   else if(c===sep){out.push(field.trim());field='';closed=false}
   else if(c==='"'&&!field.trim()&&!closed){field='';quoted=true}
   else if(closed){if(!/\s/.test(c))throw Error('Unexpected text after quoted field.')}
   else if(c==='"')throw Error('Unexpected quote in field.')
   else field+=c
  }
  if(quoted)throw Error('Unclosed quoted field. Multiline fields are unsupported.')
  out.push(field.trim());return out
 }
 function delimiter(line){
  const candidates=['\t',';',','].map(sep=>{try{return [sep,split(line,sep).length]}catch{return [sep,0]}})
  // Prefer explicit tab/semicolon separators; decimal commas are common in semicolon exports.
  return candidates.find(c=>c[1]>1)?.[0]||','
 }
 function rows(raw,skip=0){
  if(!Number.isInteger(skip)||skip<0)throw Error('Metadata rows must be a nonnegative integer.')
  if(typeof raw!=='string'||raw.length>12*1048576)throw Error('Use a text capture under 12 MB.')
  if(/\u0000/.test(raw))throw Error('Binary or UTF-16 file detected. Export UTF-8 CSV or tab-separated text.')
  const lines=raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).slice(skip).filter(s=>s.trim())
  if(!lines.length)throw Error('No rows after skipped lines.')
  const sep=delimiter(lines[0]);return {lines,sep,split:s=>split(s,sep),number:v=>v===''?NaN:Number(sep===';'?v.replace(',','.'):v)}
 }
 function parse(raw){
  const s=rows(raw),{lines}=s,first=s.split(lines[0]),n=first.length-1
  if(n<1||n>8)throw Error('Expected time and one to eight signal columns.')
  if(!first[0])throw Error('Missing first time column or label.')
  let header=!Number.isFinite(s.number(first[0])),offset=Number(header)
  let labels=header?first.slice(1):Array.from({length:n},(_,i)=>'CH '+(i+1)),unit=header?timeUnit(first[0]):''
  if(lines[offset]&&/^\(?\s*(ms|s|us|µs|μs|ns|seconds?)\s*\)?$/i.test(s.split(lines[offset])[0])){
   const units=s.split(lines[offset++]);if(units.length!==n+1)throw Error('Units row must match channel count.')
   unit=timeUnit(units[0]);labels=labels.map((l,i)=>(l+' '+units[i+1]).trim())
  }
  const count=lines.length-offset
  if(count<2||count>250000)throw Error('Use 2 to 250,000 sample rows per capture.')
  const time=new Float64Array(count),signals=labels.map((name,i)=>({name:name||'CH '+(i+1),min:Infinity,max:-Infinity,data:new Float64Array(count)}))
  for(let i=0;i<count;i++){
   const row=s.split(lines[i+offset]).map(s.number)
   if(row.length!==n+1||!row.every(Number.isFinite))throw Error('Invalid numeric sample at data row '+(i+1)+'. Check separators or missing values.')
   time[i]=row[0]
   if(i&&(time[i]<=time[i-1]||!Number.isFinite(time[i]-time[i-1])))throw Error('Time must increase on every row with finite intervals.')
   signals.forEach((ch,k)=>{const v=row[k+1];ch.data[i]=v;ch.min=Math.min(ch.min,v);ch.max=Math.max(ch.max,v)})
  }
  return {time,signals,count,unit}
 }
 function normalize(raw,mode,interval,skip){
  const s=rows(raw,skip),{lines}=s
  if(!['time','index','values'].includes(mode))throw Error('Unknown capture layout.')
  if(mode==='time'){const result=lines.join('\n');parse(result);return result}
  if(!Number.isFinite(interval)||interval<=0)throw Error('Enter a positive sample interval in microseconds.')
  const indexed=mode==='index',first=s.split(lines[0]),n=first.length-Number(indexed)
  if(n<1||n>8)throw Error('Choose 1–8 signal columns.')
  if(first.some(v=>!v))throw Error('Missing field in first row.')
  const header=indexed?!Number.isFinite(s.number(first[0])):first.some(v=>!Number.isFinite(s.number(v))),start=Number(header)
  if(lines.length-start<2||lines.length-start>250000)throw Error('Use 2 to 250,000 sample rows per capture.')
  const names=header?first.slice(Number(indexed)).map((v,i)=>v||'CH '+(i+1)):Array.from({length:n},(_,i)=>'CH '+(i+1))
  const out=[['Time (us)',...names].map(csvCell).join(',')]
  let previous
  for(let i=start;i<lines.length;i++){
   const parts=s.split(lines[i])
   if(indexed){const idx=s.number(parts.shift());if(!Number.isSafeInteger(idx)||previous!==undefined&&idx!==previous+1)throw Error('Sample indexes must increase by one.');previous=idx}
   const values=parts.map(s.number)
   if(values.length!==n||!values.every(Number.isFinite))throw Error('Invalid numeric sample or inconsistent channel count at data row '+(i-start+1)+'.')
   out.push([(i-start)*interval,...values].join(','))
  }
  const result=out.join('\n');parse(result);return result
 }
 const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),k=Math.floor(s.length/2);return s.length%2?s[k]:(s[k-1]+s[k])/2}
 function selection(t,a,b,ch){
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>=t.count||a>=b||!t.signals[ch])throw Error('Choose a valid channel and separate cursors.')
  if(!timeFactors[t.unit])throw Error('Select the correct time unit first.')
  return t.signals[ch].data
 }
 function metrics(t,a,b,ch){
  const d=selection(t,a,b,ch),factor=timeFactors[t.unit]
  let min=d[a],max=d[a],area=0,sq=0,intervals=[]
  for(let i=a+1;i<=b;i++){
   const v=d[i],p=d[i-1],dt=(t.time[i]-t.time[i-1])*factor
   min=Math.min(min,v);max=Math.max(max,v);area+=dt*(p+v)/2;sq+=dt*(p*p+p*v+v*v)/3;intervals.push(dt)
  }
  const duration=(t.time[b]-t.time[a])*factor,mean=area/duration,rms=Math.sqrt(sq/duration),dtMedian=median(intervals)
  if(![duration,mean,rms,dtMedian].every(Number.isFinite)||duration<=0||dtMedian<=0)throw Error('Invalid numeric range or duration.')
  return {samples:b-a+1,duration,min,max,vpp:max-min,mean,rms,acRms:Math.sqrt(Math.max(0,rms*rms-mean*mean)),medianInterval:dtMedian,maxInterval:intervals.reduce((m,x)=>Math.max(m,x),0),slope:(d[b]-d[a])/duration}
 }
 function edges(t,a,b,ch,level,hysteresis){
  const d=selection(t,a,b,ch)
  if(!Number.isFinite(level)||!Number.isFinite(hysteresis)||hysteresis<0)throw Error('Enter a finite threshold and nonnegative hysteresis.')
  const low=level-hysteresis/2,high=level+hysteresis/2
  let state=d[a]<=low?'low':d[a]>=high?'high':null,pending=null;const transitions=[]
  for(let i=a+1;i<=b;i++){
   const p=d[i-1],v=d[i]
   if(state===null){if(v<=low)state='low';else if(v>=high)state='high';continue}
   const rise=state==='low'
   if(rise?p<level&&v>=level:p>level&&v<=level)pending=t.time[i-1]+(t.time[i]-t.time[i-1])*(level-p)/(v-p)
   if(pending!==null&&(rise?v>=high:v<=low)){
    if(pending!==null)transitions.push({rise,time:pending*timeFactors[t.unit]})
    state=rise?'high':'low';pending=null
   }else if(rise?v<=low:v>=high)pending=null
  }
  return transitions
 }
 function pulse(t,a,b,ch,level,hysteresis){
  const e=edges(t,a,b,ch,level,hysteresis),r=e.filter(x=>x.rise).map(x=>x.time)
  const periods=[],widths=[],duties=[]
  let k=0
  for(let i=1;i<r.length;i++){
   const period=r[i]-r[i-1];if(period<=0)continue
   while(k<e.length&&(e[k].rise||e[k].time<=r[i-1]))k++
   if(k<e.length&&!e[k].rise&&e[k].time<r[i]){
    periods.push(period);const width=e[k].time-r[i-1];widths.push(width);duties.push(width/period*100)
   }
  }
  const med=median(periods)
  return {transitions:e.length,rising:r.length,cycles:periods.length,frequency:med?1/med:null,period:med,highWidth:median(widths),duty:median(duties),periodSpread:periods.length?periods.reduce((m,x)=>Math.max(m,x),0)-periods.reduce((m,x)=>Math.min(m,x),Infinity):null}
 }
 function gaps(t,a,b,ch,level,hysteresis,ratio=1.6){
  if(!Number.isFinite(ratio)||ratio<=1)throw Error('Gap ratio must exceed 1.')
  const r=edges(t,a,b,ch,level,hysteresis).filter(x=>x.rise).map(x=>x.time),dt=r.slice(1).map((x,i)=>x-r[i]),base=median(dt)
  if(dt.length<4||!base)return {edges:r.length,base:null,gaps:[]}
  return {edges:r.length,base,gaps:dt.map((value,i)=>({time:r[i+1],interval:value,ratio:value/base})).filter(v=>v.ratio>=ratio)}
 }
 function paired(t,a,b,high,low){
  const h=selection(t,a,b,high),l=selection(t,a,b,low)
  if(high===low)throw Error('Select two different channels.')
  let dmin=Infinity,dmax=-Infinity,cmin=Infinity,cmax=-Infinity
  for(let i=a;i<=b;i++){const d=h[i]-l[i],c=(h[i]+l[i])/2;dmin=Math.min(dmin,d);dmax=Math.max(dmax,d);cmin=Math.min(cmin,c);cmax=Math.max(cmax,c)}
  return {diffMin:dmin,diffMax:dmax,commonMin:cmin,commonMax:cmax}
 }
 return Object.freeze({parse,normalize,metrics,pulse,gaps,paired,edges,median,timeFactors})
})()
if(typeof module!=='undefined'&&module.exports)module.exports=TraceCore
