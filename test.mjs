import {audit,sample} from './core.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const first=()=>JSON.parse(sample().split('\n')[0])
const check=(f)=>{const o=first();f(o);return audit(JSON.stringify(o)).rows[0]}
const meta={type:'meta',meta:{schema_version:'ATIF-v2.0',document_type:'trajectories'}}
const tr=(id,parent={})=>({type:'trajectory',trajectory_id:id,session_id:'one',trajectory:{status:'completed',step_count:1,...parent}})
const step=(id,actions=[])=>({type:'step',trajectory_id:id,session_id:'one',step:{step_id:1,actions}})
const pack=(...a)=>audit(a.map(x=>JSON.stringify(x)).join('\n')).rows
test('synthetic labels',()=>assert.deepEqual(audit(sample()).rows.map(r=>r.grade),['ok','check','check','hold','hold']))
test('strict preset',()=>assert(audit(sample(),'plus').rows[0].block.includes('TURN')))
test('bad lines keep numbering',()=>assert.deepEqual(audit('\ufeff {}\r\n\n[1]\n{\n').rows.map(r=>r.line),[1,3,4]))
test('duplicates flag both rows',()=>assert(pack(first(),first()).every(r=>r.block.includes('DUP_ID')&&r.review.includes('COPY'))))
test('same body with whitespace counts once',()=>assert.equal(check(t=>t.calls[3].output='\n '+t.calls[0].output).docs,9))
test('errors kept',()=>assert(check(t=>t.calls[1].status='failed').block.includes('REASON')))
test('URL hostname',()=>assert.equal(check(t=>t.calls.forEach(c=>c.source='https://www.example.org/'+c.doc_id)).sources,1))
test('no raw identifiers or content',()=>{const r=check(t=>{t.id='private-id';t.calls[0].input='nobody@example.org';t.final='18000000000';t.agent.password='dummy-fixture'});assert.deepEqual(r.block.sort(),['EMAIL','PHONE','SECRET']);assert.doesNotMatch(JSON.stringify(r),/private-id|example.org|180000|dummy/)})
test('empty task',()=>assert.equal(audit(' ').rows[0].grade,'hold'))
test('linked delegation',()=>assert(pack(meta,tr('a'),step('a',[{action_id:'x',child_trajectory_ids:['b']}]),tr('b',{parent_trajectory_id:'a',parent_action_id:'x'}),step('b')).every(r=>r.grade==='ok')))
test('dangling child',()=>assert(pack(meta,tr('a'),step('a',[{action_id:'x',child_trajectory_ids:['b']}]))[0].block.includes('LINEAGE')))
test('successful message but no child linkage',()=>assert(pack(meta,tr('a'),step('a',[{action_id:'x',name:'spawn_subagent',arguments:{background:false},output:'done'}]))[0].review.includes('CHILD')))
test('orphan child',()=>assert(pack(meta,tr('b',{parent_trajectory_id:'a'}),step('b'))[0].block.includes('LINEAGE')))
test('duplicate step',()=>assert(pack(meta,tr('a'),step('a'),step('a'))[0].block.includes('STEPS')))
test('missing trajectory',()=>assert(pack(meta,step('a'))[0].block.includes('MISSING')))
test('does not treat events as complete',()=>assert(pack({...meta,meta:{...meta.meta,document_type:'events'}},tr('a'),step('a')).some(r=>r.block.includes('META'))))
test('null fields and hostile inputs',()=>assert.equal(check(t=>{t.calls=[null,{}];t.messages=[null];t.id='<a href="oops">'}).grade,'hold'))
