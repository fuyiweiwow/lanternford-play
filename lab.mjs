import {editor} from './editor.mjs'
import * as R from './lab-engine.mjs'
const $=id=>document.getElementById(id)
const key='lanternford.lab.v1'
const read=async path=>(await fetch('data/'+path+'.json')).json()
const tools={grind:'研钵',press:'压榨器',pot:'反应锅',filter:'过滤架',pan:'蒸发皿'}
const liquids={water:'清水',pure:'蒸馏水',oil:'油脂'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const notice=t=>$('notice').textContent=t
let s=R.fresh(await read('base')), tool='grind',held=0, research=true,target='',locked=false
try{
  const loaded=JSON.parse(localStorage.getItem(key))
  if(loaded){R.validate(loaded.c);if(loaded.version!==1)throw Error();s=loaded}
}catch{locked=true;notice('无法读取存档，已暂停写入。')}
function apply(fn){
  try{
    if(locked)throw Error('暂停保存，请刷新后重试')
    const d=structuredClone(s),msg=fn(d,d.bottles[held])
    localStorage.setItem(key,JSON.stringify(d))
    s=d;render()
    if(msg)notice(msg)
    return true
  }catch(e){notice(e.message);$('feedback').textContent=e.message;return false}
}
window.onstorage=e=>{if(e.key===key){locked=true;notice('另一页改动了存档，请刷新。')}}
function button(parent,label,fn,sel=false){
  const b=document.createElement('button')
  b.innerHTML=label;b.onclick=fn;b.classList.toggle('sel',sel);$(parent).append(b);return b
}
const drawings={
 grind:'<path d="M103 68L149 13Q160 2 167 14L126 87Z" fill="#cab287"/><path d="M24 62Q30 123 100 121T176 62Z"/><ellipse cx="100" cy="62" rx="76" ry="19" fill="#16271f"/>',
 press:'<path d="M46 114V19H154V114M27 114H173M100 7V70M68 4H132" stroke-width="7"/><path d="M52 71H148L132 101H68Z"/><path d="M60 53H140V66H60Z" fill="#b89358"/>',
 pot:'<path d="M30 52C-25 40 14 90 36 82M170 52C225 40 186 90 164 82" fill="none"/><path d="M36 45C-19 151 219 151 164 45Z"/><ellipse cx="100" cy="45" rx="65" ry="17" fill="#112820"/><path d="M100 72L105 85 118 89 105 93 100 106 95 93 82 89 95 85Z" fill="#ffda94"/>',
 filter:'<path d="M34 15H166L107 70V81H93V70Z" fill="#b0a687"/><path d="M51 85H149L137 121H63Z"/>',
 pan:'<path d="M12 65Q100 161 188 65Z"/><ellipse cx="100" cy="65" rx="88" ry="18" fill="#26372b"/><path d="M83 37Q70 26 82 12M117 37Q130 26 118 12" fill="none"/>'
}
const vessel={round:'M82 12H118V41A42 42 0 1 1 82 41Z',long:'M87 5H113V49L128 61V127H72V61L87 49Z',flat:'M82 26H118V52L170 67V110H30V67L82 52Z',elbow:'M53 9H86V77H151V121H53Z',big:'M81 7H119V34L165 75V119H35V75L81 34Z'}
function art(id,color='#43564b',level=0){
  const y={grind:62,pot:45,pan:65,press:82,filter:92}[id]
  const body=drawings[id]||'<path d="'+vessel[id]+'" fill="'+color+'"/>'
  const top=y&&level?'<ellipse cx="100" cy="'+y+'" rx="'+(id==='press'||id==='filter'?36:58)+'" ry="'+(4+level/12)+'" fill="'+color+'" stroke="none"/>':''
  return '<svg aria-hidden="true" viewBox="0 0 200 140" fill="#415950" stroke="#debf87" stroke-width="3" stroke-linejoin="round"><g>'+body+top+'</g></svg>'
}
function hold(el,tick,delay=130){
  let timer
  function stop(){clearInterval(timer)}
  el.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault();el.setPointerCapture(e.pointerId);stop()
    if(tick())timer=setInterval(()=>{if(!tick())stop()},delay)
  }
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=stop
  el.onclick=e=>{if(!e.detail)tick()}
  window.addEventListener('blur',stop)
}
for(const [id,name] of Object.entries(tools)){
  const el=button('tabs',art(id)+name,()=>{tool=id;render()})
  el.id='tab-'+id
}
for(const [id,name] of Object.entries(liquids)){
  const b=button('liquids','',null);b.id=id
  hold(b,()=>{tool='pot';return apply(d=>{R.step(d,{liquid:id,ml:5})})})
}
function process(level){
  const t=tool
  if(!s[t]||s[t].level>=100)return false
  return apply(d=>{d[t].level=Math.min(100,d[t].level+level)})
}
let angle
function polar(e){
  const box=$('art').getBoundingClientRect()
  return Math.atan2(e.clientY-box.top-box.height/2,e.clientX-box.left-box.width/2)
}
hold($('art'),()=>tool==='press'&&process(8))
$('art').addEventListener('pointerdown',e=>{angle=polar(e)})
$('art').onpointermove=e=>{
  if(tool!=='grind'||!$('art').hasPointerCapture(e.pointerId))return
  const a=polar(e),delta=Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle)))
  if(delta<1.5)process(delta*8)
  angle=a
}
function render(){
  const {c,pot:p}=s,v=R.volume(p),h=s[tool],processing=['press','grind'].includes(tool)
  for(const k in tools)$('tab-'+k).classList.toggle('sel',tool===k)
  $('guide').textContent='点选放入'+(tool==='press'?'压榨器':'研钵')+'，切换器具会保留材料。'
  $('plants').replaceChildren()
  for(const [id,m] of Object.entries(c.materials)){
    const label='<svg viewBox="0 0 40 44" fill="'+m.color+'"><path d="M18 40Q24 27 3 8Q30 5 22 31Q24 9 38 6Q40 25 18 40"/></svg>'+esc(m.name)+'<small>余 '+s.stock[id]+' 份</small>'
    const el=button('plants',label,()=>{
      if(!processing)tool='grind'
      apply(d=>{
        if(d[tool]||!d.stock[id])throw Error('请先倒空器具或补给')
        d.stock[id]--;d[tool]={id,tool,level:0}
      })
    })
    el.dataset.id=id
  }
  for(const [id,name] of Object.entries(liquids))$(id).innerHTML=art('long',id==='oil'?'#daa856':id==='pure'?'#b7e6d9':'#67afca')+name+'<small> '+s.solvents[id]+'</small>'
  $('tool').textContent=tools[tool]
  $('art').innerHTML=art(tool,processing?h?c.materials[h.id].color:'#888':p.color,processing?h?20+h.level*.8:0:v?20+v/4:0)
  $('hint').textContent=processing?(h?c.materials[h.id].name+' · '+Math.round(h.level)+'% · '+(tool==='press'?'按住下压取汁':'按住绕圈研磨'):'从左侧取一份材料'):v.toFixed(0)+' ml · '+(p.ready?p.ready.name:p.heat>85?'焦味升起':p.heat>=17?'锅边冒出细泡':'液面平静')
  $('actions').replaceChildren()
  const act=(label,fn)=>button('actions',label,()=>apply(fn))
  if(processing){
    if(h){
      act(tool==='press'?'压一下':'磨一圈',d=>{d[tool].level=Math.min(100,d[tool].level+50)})
      act('倒入反应锅',d=>{R.step(d,{...d[tool],paid:true});d[tool]=null;tool='pot';return '已倒入锅中'})
      act('退回材料',d=>{d.stock[h.id]++;d[tool]=null})
    }
  }else if(!p.ready){
    if(tool==='pot'){
      act('收火',d=>{d.pot.heat=Math.max(0,p.heat-15)})
      act('压风箱',d=>{d.pot.heat=Math.min(100,p.heat+15)})
      act('完成炼制',R.brew).id='brew'
    }else act(tool==='filter'?'滤去杂质':'蒸去 10 ml',d=>{R.step(d,tool==='filter'?{filter:true}:{evaporate:true});return '已处理锅中药液'})
  }
  $('mix').textContent=p.log.map(e=>e.id?c.materials[e.id].name:e.liquid?liquids[e.liquid]+e.ml+' ml':e.filter?'过滤':'蒸发').join(' · ')||'锅中还没有材料'
  $('collect').hidden=!p.ready||processing
  $('clear').hidden=!p.log.length
  showAnalysis();showBottles()
}
function showAnalysis(){
  const p=s.pot,c=s.c,box=$('analysis')
  box.hidden=!research
  if(!research)return
  const list=R.rank(c,p),r=list.find(x=>x.id===target)||list[0]
  box.innerHTML='<h3>研究视图 <small>选择标准配方对照</small></h3>'
  for(const x of list)button('analysis',esc(x.name)+' '+x.score.toFixed(0)+'%',()=>{target=x.id;showAnalysis()},x.id===r.id)
  const rows=Object.entries(c.components).filter(([k])=>r.actual[k]||r.target[k]).map(([k,m])=>{
    const a=(r.actual[k]||0)*100,t=(r.target[k]||0)*100
    return '<tr><td>'+esc(m.name)+'</td><td style="--pct:'+a+'%">'+a.toFixed(1)+'%</td><td>'+t.toFixed(1)+'%</td></tr>'
  })
  box.insertAdjacentHTML('beforeend','<table><tr><th>成分</th><th>当前</th><th>标准</th></tr>'+rows.join('')+'</table>')
  const note=document.createElement('p')
  note.textContent='火候 '+p.heat+' · 浓度 '+r.concentration.toFixed(2)+' / 最低 '+r.min+' · 单瓶至少 '+r.dose+' 单位。'+(p.ready?'已制成 '+p.ready.name:r.reason||'比例与浓度符合，仍受火候影响')+'。'
  box.append(note)
}
function showBottles(){
  for(const id of ['pack','vials','shelves'])$(id).replaceChildren()
  const occupied=new Map()
  s.bottles.forEach((b,i)=>{
    const [name,cap]=R.shapes[b.shape]
    const pick=()=>{held=i;showBottles()}
    if(b.stage!=null){
      button('shelves',name+'<br>'+(b.stage===0?'静置中':b.stage===1?'已分层':'空瓶'),()=>apply(d=>{
        const x=d.bottles[i]
        if(x.stage===1&&!x.taken){d.stock.ash++;x.taken=true}
        delete x.stage;held=i;return '已取回仓库'
      }))
    }else if(b.p==null){
      const el=button('vials',art(b.shape,b.drink?.color)+name+'<br>'+Math.round(b.ml)+'/'+cap+' ml',pick,i===held)
      el.dataset.bottle=i
    }else for(const cell of R.footprint(b))occupied.set(cell+b.p,i)
  })
  for(let p=0;p<25;p++){
    const i=occupied.get(p),b=s.bottles[i]
    const el=button('pack',b?R.shapes[b.shape][0]:'',()=>b?(held=i,showBottles()):apply((d,x)=>R.place(d,x,p)),held===i)
    el.dataset.cell=p;el.ariaLabel=b?R.shapes[b.shape][0]:'空位 '+(p+1)
    if(b)el.style.color=b.drink?.color||'#e0d8ac'
  }
  const b=s.bottles[held],d=b.drink
  $('details').textContent=R.shapes[b.shape][0]+' · '+R.footprint(b).length+' 格 · '+(b.stage!=null?'架上':d?d.name+' '+b.ml.toFixed(0)+' ml · 浓度 '+d.concentration.toFixed(2)+' · 剂量 '+R.testDose(b).dose.toFixed(1):'空瓶')
  $('report').textContent=s.report||'把药放进背包，试试单瓶药效。'
  $('shelves').insertAdjacentHTML('beforeend','<small>第 '+s.trip+' 程</small>')
}
$('actions').insertAdjacentHTML('afterend','<button id="collect" class="primary">按住接药</button> <button id="clear">清锅</button>')
hold($('collect'),()=>s.pot.ready&&apply((d,b)=>{R.fill(d,b);return '已接取 '+b.ml.toFixed(0)+' ml'}))
$('clear').onclick=()=>{if(confirm('倒掉这锅材料和剩余药液？'))apply(d=>{d.pot=R.empty()})}
$('rotate').onclick=()=>apply((d,b)=>{R.place(d,b,b.p,(b.rot+1)%4);return '已旋转'})
$('store').onclick=()=>apply((d,b)=>R.place(d,b,null))
$('try').onclick=()=>apply((d,b)=>{
  if(b.p==null)throw Error('请先放入药水包')
  const r=R.testDose(b)
  d.report=b.drink.name+' · '+r.text
  if(r.ok){b.ml=0;delete b.drink;delete b.taken}
  return d.report
})
$('rest').onclick=()=>apply((d,b)=>{
  if(!b.ml||b.stage!=null||d.bottles.filter(x=>x.stage!=null).length>=3)throw Error('需要装好的药和空架位')
  b.stage=b.drink.aged?1:0;b.p=null
})
$('trip').onclick=()=>apply(R.travel)
$('refill').onclick=()=>apply(d=>{for(const k in d.stock)if(k!=='ash')d.stock[k]+=10;for(const k in liquids)d.solvents[k]+=500;return '已补给'})
$('research').onclick=()=>{research=!research;showAnalysis()}
$('book').onclick=()=>{
  $('entries').textContent=s.book.length?'':'成功炼制后自动记录。'
  s.book.forEach(e=>button('entries',esc(e.name)+' · 复做<br>'+esc(e.log.map(x=>x.id?s.c.materials[x.id].name+' '+tools[x.tool]+Math.round(x.level)+'%':x.liquid?liquids[x.liquid]+x.ml:'处理').join(' · '))+' / 火候 '+e.heat,()=>{
    $('notes').close();tool='pot';apply(d=>R.replay(d,e))
  }))
  $('notes').showModal()
}
$('back').onclick=()=>$('notes').close()
editor($,()=>s,apply,read)
render()
