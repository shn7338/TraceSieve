const filled=v=>v!=null && (typeof v==='string'?!!v.trim():Array.isArray(v)?v.length>0:typeof v==='object'?Object.keys(v).length>0:true)
const str=v=>typeof v==='string' && !!v.trim()
const list=v=>Array.isArray(v)?v:[]
const clean=v=>v.normalize('NFKC').replace(/\s+/gu,' ').trim()
const utf8=new TextEncoder()
const patterns=[
 [/\b[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]+\.[a-z]{2,}\b/i,'EMAIL'],
 [/(?:^|[^\d])1[3-9]\d{9}(?!\d)/,'PHONE'],
 [/(?:bearer\s+[a-z0-9._~-]{10,}|(?:sk-|ghp_|github_pat_)[A-Za-z0-9_-]{12,}|-----BEGIN [^\n]*PRIVATE KEY-----|"(?:password|access_token|api_key|secret|authorization)"\s*:\s*"[^"]{4,}")/i,'SECRET']
]
export const issue={
 INVALID:'JSON 损坏或不是对象',EMPTY:'空文件',ID:'缺少任务编号',DUP_ID:'同批次编号重复',TASK:'缺少任务描述或配置',
 TURN:'有效对话轮数不足',DOC:'去重后材料偏少',SITE:'独立来源偏少',SIZE:'去重正文体积偏小',COPY:'同批其他任务含相同正文',
 DUP:'单任务内有重复材料',STATUS:'任务状态缺失或未知',REASON:'缺少失败或部分成功原因',FINAL:'缺少最终结果',
 CALL:'工具名称、输入或状态缺失',OUTPUT:'成功调用无输出',LINK:'引用未指向成功读取的材料',SOURCE:'成功材料缺来源或正文',
 FAIL:'记录了未成功的调用',EMAIL:'疑似邮箱',PHONE:'疑似手机号',SECRET:'疑似凭据字段',PAIR:'对话顺序异常或内容不完整',
 CYCLE:'父级引用形成循环',LINEAGE:'父子记录引用缺失或冲突',STEPS:'步骤数量或编号不一致',ACTION:'动作缺失、编号重复或引用异常',CHILD:'前台委派没有子轨迹引用，需核实',META:'不支持的格式或缺少 ATIF 元数据',
 UNCERTAIN:'任务未正常完成',MISSING:'清单声明的记录缺失',NO_CALL:'没有工具记录',DOCID:'材料编号重复或缺失',UNKNOWN:'未识别的记录类型'
}
function item(line){
 return {line,block:[],review:[],turns:0,docs:0,sources:0,bytes:0,failed:0,calls:0}
}
function mark(r,code,bad=true){
 const a=bad?r.block:r.review
 if(!a.includes(code))a.push(code)
}
function privacy(r,o){
 const raw=JSON.stringify(o)
 for(const [re,k] of patterns) if(re.test(raw))mark(r,k)
}
function unique(map,key,row,flag,bad=true){
 if(map.has(key)){
  mark(row,flag,bad)
  mark(map.get(key),flag,bad)
 }else map.set(key,row)
}
const states=['success','partial','failed']
function checkTask(o,r,ids,docs,limits){
 if(!str(o.id))mark(r,'ID')
 else unique(ids,o.id.trim(),r,'DUP_ID')
 if(!str(o.task)||!filled(o.agent)||typeof o.agent!=='object'||Array.isArray(o.agent))mark(r,'TASK')
 let waiting=false
 for(const m of list(o.messages)){
  if(!str(m?.content)){mark(r,'PAIR');continue}
  if(m.role==='user'){
   if(waiting)mark(r,'PAIR')
   waiting=true
  }else if(m.role==='assistant'){
   if(waiting){r.turns++;waiting=false}
   else mark(r,'PAIR')
  }else if(!['tool','system'].includes(m.role))mark(r,'PAIR')
 }
 if(waiting)mark(r,'PAIR')
 if(r.turns<limits.turns)mark(r,'TURN')
 const sources=new Set(),seen=new Set(),refs=new Set(),docids=new Set()
 if(!states.includes(o.status))mark(r,'STATUS')
 if(['partial','failed'].includes(o.status)){
  mark(r,'UNCERTAIN',false)
  if(!str(o.reason))mark(r,'REASON')
 }
 if(o.status!=='failed'&&!str(o.final))mark(r,'FINAL')
 if(!list(o.calls).length)mark(r,'NO_CALL')
 for(const c of list(o.calls)){
  r.calls++
  if(!str(c?.tool)||c.input==null||!states.includes(c.status))mark(r,'CALL')
  if(c?.status==='failed'||c?.status==='partial'){
   r.failed++
   if(!str(c.reason))mark(r,'REASON')
   mark(r,'FAIL',false)
   continue
  }
  if(c?.status!=='success')continue
  if(!filled(c.output))mark(r,'OUTPUT')
  if(!c.document && !/^(read|fetch|read_file|browse|get_page)$/i.test(c.tool||''))continue
  if(!str(c.doc_id)||docids.has(c.doc_id.trim()))mark(r,'DOCID')
  else docids.add(c.doc_id.trim())
  if(!str(c.source)||!str(c.output)){mark(r,'SOURCE');continue}
  const body=clean(c.output)
  if(!body){mark(r,'SOURCE');continue}
  if(str(c.doc_id))refs.add(c.doc_id.trim())
  if(seen.has(body)){mark(r,'DUP',false);continue}
  seen.add(body)
  let site=c.source.trim().toLowerCase()
  if(site.includes('://')){
   try{site=new URL(site).hostname.replace(/^www\./,'')}catch{site=''}
  }
  if(site)sources.add(site)
  else mark(r,'SOURCE')
  r.bytes+=utf8.encode(body).length
  unique(docs,body,r,'COPY',false)
 }
 if(o.refs!=null&&(!Array.isArray(o.refs)||o.refs.some(id=>!str(id)||!refs.has(id.trim()))))mark(r,'LINK')
 r.docs=seen.size;r.sources=sources.size
 if(r.sources<limits.sites)mark(r,'SITE')
 if(r.docs<limits.docs)mark(r,'DOC',false)
 if(r.bytes<limits.kb*1000)mark(r,'SIZE',false)
}
function atif(records,rows){
 const groups=new Map(), manifest=new Set()
 const id=(s,t)=>JSON.stringify([s,t])
 const group=(s,t,n)=>{
  const k=id(s,t)
  if(!groups.has(k)){
   const row=item(n)
   rows.push(row)
   groups.set(k,{row,s,t,actions:new Map(),steps:new Set(),children:new Set()})
  }
  return groups.get(k)
 }
 let meta=false
 for(const [n,o] of records){
  if(o.type==='meta'&&!meta&&o.meta?.schema_version==='ATIF-v2.0'&&o.meta.document_type==='trajectories'){
   meta=true
   for(const t of list(o.meta.manifest?.trajectories))manifest.add(id(t?.session_id,t?.trajectory_id))
   const r=item(n);privacy(r,o);if(r.block.length)rows.push(r)
   continue
  }
  if(['session','extension'].includes(o.type)){
   const r=item(n);privacy(r,o);if(r.block.length)rows.push(r)
   continue
  }
  if(!['trajectory','step'].includes(o.type)||(o.session_id!==undefined&&!str(o.session_id))||!str(o.trajectory_id)){
   const r=item(n);mark(r,'UNKNOWN');rows.push(r);continue
  }
  const g=group(o.session_id,o.trajectory_id,n),r=g.row
  privacy(r,o)
  if(o.type==='trajectory'){
   if(g.info)mark(r,'DUP_ID')
   g.info=o.trajectory
   for(const t of list(g.info?.child_trajectory_ids))g.children.add(t)
   if(g.info?.status!=null&&g.info.status!=='completed')mark(r,'UNCERTAIN',false)
   continue
  }
  const st=o.step
  if(!Number.isSafeInteger(st?.step_id)||g.steps.has(st.step_id)){mark(r,'STEPS');continue}
  g.steps.add(st.step_id)
  if(st.source==='user')r.turns++
  const local=new Set()
  for(const a of list(st.actions)){
   r.calls++
   if(!str(a?.action_id)||g.actions.has(a.action_id)){mark(r,'ACTION');continue}
   local.add(a.action_id);g.actions.set(a.action_id,a)
   for(const t of list(a.child_trajectory_ids))g.children.add(t)
   if(a.error){r.failed++;mark(r,'FAIL',false)}
   else if(a.type==='tool'&&!filled(a.output)&&!list(a.child_trajectory_ids).length)mark(r,'OUTPUT',false)
   if(a.name==='spawn_subagent'&&a.arguments?.background!==true&&!list(a.child_trajectory_ids).length)mark(r,'CHILD',false)
  }
  for(const part of list(st.content))if(part?.type==='action'&&!local.has(part.action_id))mark(r,'ACTION')
 }
 if(!meta||!groups.size||[...manifest].some(k=>!groups.has(k))){
  const r=item(records[0]?.[0]||1);mark(r,!meta?'META':'MISSING');rows.unshift(r)
 }
 // Walk every component, including those disconnected from a valid root.
 const settled=new Set()
 for(const start of groups.values()){
  const path=new Map()
  let cur=start
  while(cur&&!settled.has(cur)&&!path.has(cur)){
   path.set(cur,path.size)
   const parent=cur.info?.parent_trajectory_id
   cur=str(parent)?groups.get(id(cur.s,parent)):null
  }
  if(cur&&path.has(cur)){
   const from=path.get(cur)
   for(const [node,idx] of path)if(idx>=from)mark(node.row,'CYCLE')
  }
  for(const node of path.keys())settled.add(node)
 }
 for(const {row:r,info:t,steps,s,t:tid,children} of groups.values()){
  if(!t){mark(r,'MISSING');continue}
  if((t.step_count!=null&&t.step_count!==steps.size)||(t.first_step_id!=null&&[...steps].some(n=>n<t.first_step_id||n>=t.first_step_id+steps.size)))mark(r,'STEPS')
  if(t.parent_trajectory_id!=null){
   const p=groups.get(id(s,t.parent_trajectory_id))
   if(!p?.info||tid===t.parent_trajectory_id||t.parent_step_id!=null&&!p.steps.has(t.parent_step_id))mark(r,'LINEAGE')
   if(t.parent_action_id!=null){
    const a=p?.actions.get(t.parent_action_id)
    if(!a||list(a.child_trajectory_ids).length&&!a.child_trajectory_ids.includes(tid))mark(r,'LINEAGE')
   }
  }
  for(const c of children)if(c===tid||groups.get(id(s,c))?.info?.parent_trajectory_id!==tid)mark(r,'LINEAGE')
 }
}
export function audit(raw,preset='basic'){
 const records=[],rows=[]
 const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/)
 for(const [i,x] of lines.entries()){
  if(!x.trim())continue
  try{
   const o=JSON.parse(x)
   if(!o||typeof o!=='object'||Array.isArray(o))throw Error()
   records.push([i+1,o])
  }catch{const r=item(i+1);mark(r,'INVALID');rows.push(r)}
 }
 const format=records.some(([,o])=>o.type==='meta'||o.trajectory_id!=null&&['step','trajectory'].includes(o.type))?'atif':'fetch'
 if(format==='atif')atif(records,rows)
 else{
  const ids=new Map(),docs=new Map()
  const limits=typeof preset==='object'?preset:preset==='plus'?{turns:10,docs:30,sites:3,kb:60}:{turns:3,docs:10,sites:1,kb:20}
  for(const [n,o] of records){
   const r=item(n)
   privacy(r,o);checkTask(o,r,ids,docs,limits)
   rows.push(r)
  }
 }
 if(!rows.length){const r=item(1);mark(r,'EMPTY');rows.push(r)}
 rows.sort((a,b)=>a.line-b.line)
 for(const r of rows)r.grade=r.block.length?'hold':r.review.length?'check':'ok'
 return {format,rows}
}
export function sample(){
 const task=(id,count)=>({id,task:'核对模拟仓库的存量与预留',agent:{name:'demo',version:1},messages:['汇总可用数','分开显示预留','给出复核依据'].flatMap((s,i)=>[{role:'user',content:s},{role:'assistant',content:'已完成第'+(i+1)+'项模拟核对'}]),
 calls:Array.from({length:count},(_,i)=>({tool:'fetch',input:{doc:i},source:'https://depot'+(i%3)+'.example.org/log/'+i,doc_id:'d'+i,output:Array.from({length:70},(_,j)=>id+'-库'+i+'-位'+j+' / 在库 '+(i+j+2)+' / 预留 '+i).join('\n'),status:'success'})),status:'success',final:'汇总见合成库位记录',refs:['d0']})
 const a=task('A',10),b=task('B',4),c=task('C',10),d=task('D',2),e=task('E',10)
 b.calls.push({...b.calls[0],doc_id:'d4'})
 c.calls.push({tool:'read',input:'inventory',status:'failed',reason:'timeout'})
 d.refs=['missing'];d.messages.length=4;d.calls[0].output='demo@example.org'
 e.calls[0].output=''
 return [a,b,c,d,e].map(t=>JSON.stringify(t)).join('\n')
}
