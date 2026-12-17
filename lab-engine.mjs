export const effects = {heal:'恢复体力',regen:'持续恢复',revive:'复活',freeze:'冻结',energy:'恢复精力'}
export const shapes = {
  round:['圆瓶',60,[0]], long:['长瓶',140,[0,5]], flat:['扁瓶',100,[0,1]],
  elbow:['曲颈瓶',170,[0,5,6]], big:['宽腹瓶',240,[0,1,5,6]]
}
export const groups = ['components','materials','recipes']
export const sum = a=>Object.values(a).reduce((x,y)=>x+y,0)
export const map = (a,f)=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,f(v,k)]))
export const norm = a=>map(a,v=>v/(sum(a)||1))
const validId = k=>/^[a-z][a-z0-9_]{0,35}$/.test(k)&&!(k in Object.prototype)
const dict = a=>a&&Object.getPrototypeOf(a)===Object.prototype
function require(ok,msg){ if(!ok) throw Error(msg) }
export function validate(c){
  require(dict(c)&&c.version===1,'数据包版本不兼容')
  for(const group of groups){
    const rows=c[group]
    require(dict(rows)&&Object.keys(rows).length<=100&&Object.keys(rows).length,'每类需有 1 至 100 条记录')
    for(const [id,x] of Object.entries(rows)){
      require(validId(id)&&dict(x)&&typeof x.name==='string'&&x.name.trim()&&x.name.length<=24,'请检查编号和名称 '+id)
      const num=(v,max=100)=>Number.isFinite(v)&&v>=0&&v<=max
      if(group==='components'){
        require([x.press,x.oil,x.loss].every(v=>num(v)),x.name+' 的性质需在 0～100 之间')
        continue
      }
      require(dict(x.parts)&&sum(x.parts)>0&&Object.entries(x.parts).every(([k,n])=>Object.hasOwn(c.components,k)&&num(n,1000)&&n>0),x.name+' 的成分引用或含量无效')
      if(group==='materials') require(/^#[\da-f]{6}$/i.test(x.color)&&num(x.grind)&&num(x.press),x.name+' 的颜色或提取率无效')
      else require(Object.hasOwn(effects,x.effect)&&num(x.match)&&x.match>0&&num(x.min,1)&&num(x.dose,300)&&num(x.power,1000),x.name+' 的药效、门槛或浓度无效')
    }
  }
  require(Object.hasOwn(c.materials,'ash'),'需要保留残渣材料 ash')
  return c
}
export function merge(c,pack){
  require(pack.version===1,'数据包版本不兼容')
  const next={version:1}
  for(const k of groups){
    require(dict(pack[k]),'缺少 '+k)
    next[k]={...c[k],...pack[k]}
  }
  return validate(next)
}
export const empty=()=>({parts:{},water:0,oil:0,pure:0,heat:0,color:'#84c79f',log:[],ready:null})
export const volume=p=>p.ready?.ml??(p.water+p.oil+p.pure)
export function fresh(c){
  return {version:1,c:validate(c),stock:map(c.materials,(_,k)=>k==='ash'?0:10),solvents:{water:800,pure:800,oil:800},
    grind:null,press:null,pot:empty(),book:[],bottles:['round','round','long','flat','elbow','big'].map(shape=>({shape,rot:0,p:null,ml:0})),trip:0}
}
export function extract(c,{id,tool,level}){
  const m=c.materials[id], t=level/100
  return map(m.parts,(n,k)=>n*(tool==='press'?t*m.press*c.components[k].press/10000:(.45+.55*t)*m.grind/100))
}
export function add(p,parts,color){
  for(const [k,n] of Object.entries(parts)) p.parts[k]=(p.parts[k]||0)+n
  p.color=color
}
export function dissolve(c,p){
  const v=p.water+p.pure+p.oil||1
  return map(p.parts,(n,k)=>n*(p.water+p.pure+p.oil*c.components[k].oil/100)/v)
}
// Overlap of two normalized distributions. Extra components also lower the score.
function similarity(a,b){
  return Math.min(100,100*sum(map(b,(n,k)=>Math.min(n,a[k]||0))))
}
export function rank(c,p){
  const parts=dissolve(c,p), actual=norm(parts)
  return Object.entries(c.recipes).map(([id,r])=>{
    const target=norm(r.parts), score=similarity(actual,target)
    const active=sum(map(target,(_,k)=>parts[k]||0))
    const concentration=Math.min(1,active/(p.water+p.pure+p.oil||1))
    const missing=Object.keys(target).filter(k=>!actual[k])
    const reason=missing.length?'缺少'+missing.map(k=>c.components[k].name).join('、'):
      score+1e-8<r.match?'比例偏离':concentration<r.min?'浓度不足':''
    return {id,...r,score,actual,target,concentration,reason}
  }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||b.score-a.score||(a.id<b.id?-1:1))
}
export function conflicts(c){
  const list=Object.values(c.recipes), warnings=[]
  list.forEach((a,i)=>list.slice(i+1).forEach(b=>{
    const overlap=similarity(norm(a.parts),norm(b.parts))
    if(overlap+1e-8>=a.match+b.match-100) warnings.push(a.name+' / '+b.name+' 的匹配范围可能重叠')
  }))
  return warnings
}
// Bounded search, not a proof of impossibility.
export function search(c,id){
  let best
  const items=Object.keys(c.materials).filter(k=>k!=='ash').slice(0,24)
  for(const [i,a] of items.entries())for(const b of items.slice(i))for(const tool of ['grind','press']){
    const p=empty()
    for(const k of [a,b])add(p,extract(c,{id:k,tool,level:100}),c.materials[k].color)
    for(const water of [60,120,180,240,300]){
      p.water=water
      const r=rank(c,p)[0]
      if(r.id===id&&!r.reason&&r.concentration*Math.min(water,240)>=r.dose&&(!best||r.score>best.score))
        best={a,b,tool,water,score:r.score}
      if(best?.score>=99.999)return best
    }
  }
  return best
}
export function brew(s){
  const p=s.pot
  require(!p.ready&&sum(p.parts)&&volume(p),'请准备药材和溶剂')
  const r=rank(s.c,p)[0]
  if(r.reason||p.heat<17||p.heat>85){
    s.stock.ash++;s.pot=empty()
    return '只留下青灰残渣，已放回药材架'
  }
  const delta=k=>(r.actual[k]||0)-(r.target[k]||0)
  const factor=Math.max(.2,1+delta('life')*.8+delta('spark')*.3)
  p.ready={name:r.name,effect:r.effect,power:r.power*factor,min:r.min,dose:r.dose,
    concentration:r.concentration,ml:volume(p),color:p.color,decay:Math.max(0,.12+delta('spark')-delta('steady'))}
  const entry={name:r.name,log:p.log,heat:p.heat}
  if(!s.book.some(x=>JSON.stringify(x)===JSON.stringify(entry))) s.book.push(entry)
  return r.name+' 已备好，拿瓶接药'
}
export function step(s,event){
  const p=s.pot
  require(!p.ready,'先装完这锅药')
  if(event.tool){
    const m=s.c.materials[event.id]
    if(!event.paid){require(s.stock[event.id]>0,'缺少 '+m.name);s.stock[event.id]--}
    const parts=extract(s.c,event)
    require(sum(parts)>0,'还没有提取出成分')
    add(p,parts,m.color)
  }else if(event.liquid){
    const k=event.liquid,n=event.ml
    require(s.solvents[k]>=n&&volume(p)+n<=300,'溶剂不足或锅满了')
    s.solvents[k]-=n;p[k]+=n
    const last=p.log.at(-1)
    if(last?.liquid===k){last.ml+=n;return}
  }else if(event.filter){
    require(p.parts.dust>0&&volume(p)>0,'没有可过滤的杂质')
    delete p.parts.dust;s.stock.ash++
  }else if(event.evaporate){
    require(volume(p)>10,'余量过少')
    const ratio=(volume(p)-10)/volume(p)
    for(const k of ['water','oil','pure'])p[k]*=ratio
    p.parts=map(p.parts,(v,k)=>v*(1-s.c.components[k].loss/100*(1-ratio)))
  }else throw Error('未知操作')
  const copy={...event};delete copy.paid;p.log.push(copy)
}
export function replay(s,entry){
  require(!volume(s.pot)&&!s.pot.log.length,'请先清空锅')
  for(const e of entry.log)step(s,e)
  s.pot.heat=entry.heat
  const result=brew(s)
  require(s.pot.ready?.name===entry.name,'配方规则已改变，复做已取消')
  return result
}
export function footprint(b){
  let pts=shapes[b.shape][2].map(i=>[i%5,Math.floor(i/5)])
  for(let j=0;j<b.rot;j++)pts=pts.map(([x,y])=>[-y,x])
  const left=Math.min(...pts.map(v=>v[0])),top=Math.min(...pts.map(v=>v[1]))
  return pts.map(([x,y])=>x-left+(y-top)*5)
}
export function place(s,b,p,rot=b.rot){
  require(b.stage==null,'请先从架上取回')
  const occupied=new Set(s.bottles.filter(x=>x!==b&&x.p!=null).flatMap(x=>footprint(x).map(i=>i+x.p)))
  if(p!=null)require(Number.isInteger(p)&&p>=0&&footprint({...b,rot}).every(i=>i+p<25&&i%5+p%5<5&&!occupied.has(i+p)),'这里放不下，换个位置或旋转试试')
  b.p=p;b.rot=rot
}
export function fill(s,b){
  const p=s.pot,r=p.ready
  require(r&&b.stage==null,'请先完成炼制并拿起瓶子')
  const {ml,...drink}=r
  require(!b.ml||JSON.stringify(drink)===JSON.stringify(b.drink),'药性不同，无法混装')
  const n=Math.min(5,ml,shapes[b.shape][1]-b.ml)
  require(n>0,'瓶子满了')
  if(!b.ml)delete b.taken
  b.ml+=n;b.drink=drink;r.ml-=n
  if(r.ml<1e-7)s.pot=empty()
}
export function testDose(b){
  const d=b.drink
  require(b.ml&&d,'瓶子是空的')
  const dose=b.ml*d.concentration
  const ok=dose+1e-8>=d.dose&&d.concentration>=d.min
  const amount=Math.round(d.power*(d.effect==='revive'?1:dose/50))
  return {ok,dose,text:ok?effects[d.effect]+' '+amount+(d.effect==='freeze'?' 秒':' 点'):'未生效，需浓度 ≥ '+d.min+'，单瓶剂量 ≥ '+d.dose}
}
export function travel(s){
  s.trip++
  for(const b of s.bottles.filter(b=>b.stage!=null&&b.ml)){
    b.stage++
    if(b.stage===1){
      b.drink.concentration*=Math.max(0,1-b.drink.decay*(b.shape==='elbow'?.25:1))
      b.drink.aged=true
    }else{
      s.stock.ash++;b.ml=0;delete b.drink
    }
  }
}
