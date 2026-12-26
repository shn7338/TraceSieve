import {audit} from './core.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const records=[{type:'meta',meta:{schema_version:'ATIF-v2.0',document_type:'trajectories'}}]
for(const [key,parent] of [['root',null],['A','B'],['B','A']]){
 const trajectory={agent:{name:'sample'},status:'completed',step_count:1}
 if(parent)Object.assign(trajectory,{parent_trajectory_id:parent,parent_step_id:1})
 const base={session_id:'mock',trajectory_id:key}
 records.push({...base,type:'trajectory',trajectory},{...base,type:'step',step:{step_id:1,source:'user',content:[{type:'text',text:'Synthetic fixture'}]}})
}
const raw=records.map(r=>JSON.stringify(r)).join('\n')+'\n'
assert.deepEqual(audit(raw).rows.filter(r=>r.block.includes('CYCLE')).map(r=>r.line),[4,6])
writeFileSync('cycle.jsonl',raw)
