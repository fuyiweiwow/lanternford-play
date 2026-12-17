import * as R from './lab-engine.mjs'
export function editor($,state,apply,read){
  const group=()=>$('group').value, message=t=>$('feedback').textContent=t
  const fields=$('fields')
  function refresh(id){
    const rows=state().c[group()]
    $('row').replaceChildren(...Object.entries(rows).map(([k,x])=>new Option(x.name,k)))
    if(id&&rows[id])$('row').value=id
    form()
    const warnings=R.conflicts(state().c)
    $('warnings').textContent=warnings.slice(0,6).join('。')||'未发现标准比例范围重叠。'
  }
  function install(pack,confirmOverwrite=false){
    const c=R.merge(state().c,pack)
    const replaced=R.groups.flatMap(g=>Object.keys(pack[g]).filter(k=>Object.hasOwn(state().c[g],k)))
    if(confirmOverwrite&&replaced.length&&!confirm('覆盖相同编号的条目？ '+replaced.join(', ')))return
    if(apply(d=>{
      d.c=c
      for(const k in c.materials)d.stock[k]??=10
    })){
      const recipe=Object.keys(pack.recipes)[0]
      if(recipe)$('group').value='recipes'
      refresh(Object.keys(pack[group()])[0])
      message('已保存。工作台立即使用新规则，已装瓶的药保留原药性。')
    }
  }
  function form(){
    message('')
    const c=state().c,g=group(),id=$('row').value,x=c[g][id]||{}
    fields.replaceChildren()
    function field(k,title,value,type='number'){
      const label=document.createElement('label')
      label.textContent=title
      const input=document.createElement(type==='select'?'select':'input')
      if(type==='select')for(const [key,name] of Object.entries(R.effects))input.add(new Option(name,key))
      else input.type=type
      input.name=k;input.value=value;input.required=true
      if(type==='number'){input.min=0;input.step='any'}
      if(k==='id'){input.readOnly=!!id;input.placeholder='英文小写开头，如 bloom'}
      label.append(input);fields.append(label)
    }
    field('id','稳定编号',id,'text');field('name','名称',x.name||'','text')
    if(g==='components'){
      field('press','压榨出汁率 %',x.press??80);field('oil','油溶性 %',x.oil??50);field('loss','蒸发损失系数 %',x.loss??10)
    }else{
      if(g==='materials'){
        field('color','颜色',x.color||'#85c982','color');field('grind','研磨提取率 %',x.grind??100);field('press','材料出汁率 %',x.press??90)
      }else{
        field('effect','效果',x.effect||'heal','select');field('power','基础强度',x.power??50)
        field('match','最低相似度 %',x.match??75);field('min','最低浓度 0～1',x.min??.2);field('dose','单瓶最低剂量',x.dose??0)
      }
      const h=document.createElement('p')
      h.textContent=g==='materials'?'每份材料的成分含量':'标准配比按权重自动折算成百分比。正数代表必需成分。'
      fields.append(h)
      for(const [k,m] of Object.entries(c.components))field('part-'+k,m.name,x.parts?.[k]||0)
    }
    fields.insertAdjacentHTML('beforeend','<button class="primary">保存并应用</button>')
    if(g==='recipes'&&id){
      const b=document.createElement('button');b.type='button';b.textContent='搜索可行做法'
      b.onclick=()=>{
        const hit=R.search(c,id)
        message(hit?'用'+(hit.tool==='grind'?'研钵':'压榨器')+'分别处理至 100% · '+c.materials[hit.a].name+' + '+c.materials[hit.b].name+'，加清水 '+hit.water+' ml，压两次风箱。匹配 '+hit.score.toFixed(1)+'%。':'前 24 种材料的两份同工艺组合中未找到可行做法。')
      }
      fields.append(b)
    }
    fields.onsubmit=e=>{
      e.preventDefault()
      const record={},parts={}
      let key
      for(const el of fields.elements){
        if(!el.name)continue
        const value=el.type==='number'?el.valueAsNumber:el.value.trim()
        if(el.name==='id')key=value
        else if(el.name.startsWith('part-')){if(value)parts[el.name.slice(5)]=value}
        else record[el.name]=value
      }
      if(!id&&Object.hasOwn(c[g],key))return message('编号已存在')
      if(g!=='components')record.parts=parts
      try{install({version:1,components:{},materials:{},recipes:{},[g]:{[key]:record}})}catch(err){message(err.message)}
    }
  }
  $('dev').onclick=()=>{refresh();$('editor').showModal()}
  $('close').onclick=()=>$('editor').close()
  $('group').onchange=()=>refresh()
  $('row').onchange=form
  $('new').onclick=()=>{$('row').selectedIndex=-1;form()}
  $('example').onclick=async()=>{try{install(await read('coffee'),true)}catch(err){message(err.message)}}
  $('import').onclick=()=>$('file').click()
  $('file').onchange=async()=>{
    const f=$('file').files[0]
    if(!f)return
    try{if(f.size>1000000)throw Error('文件超过 1 MB');install(JSON.parse(await f.text()),true)}
    catch(err){message(err.message)}
    $('file').value=''
  }
  $('export').onclick=()=>{
    const a=document.createElement('a')
    a.download='lanternford-rules.json'
    a.href=URL.createObjectURL(new Blob([JSON.stringify(state().c,null,2)],{type:'application/json'}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
}
