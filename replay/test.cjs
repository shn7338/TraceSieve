const {test}=require('node:test')
const assert=require('node:assert/strict')
const {audit,demoLog,report}=require('./audit.js')
const log=(...states)=>states.map(state=>JSON.stringify({key:'sample',action:'notify',state})).join('\n')
test('six synthetic enrolments',()=>{
  const rows=audit(demoLog())
  assert.equal(rows.length,12)
  assert.equal(rows.filter(r=>r.result==='Clean').length,9)
  assert.deepEqual(rows.filter(r=>r.result!=='Clean').map(r=>[r.key,r.action,r.result]),[
    ['enrol-02','welcome','Mixed'],['enrol-04','sheet','Missing'],['enrol-05','welcome','Duplicate']])
})
for(const [states,expected] of [
  [['expect','ok'],'Clean'],[['expect','fail'],'Failed'],[['expect','fail','ok'],'Mixed'],
  [['ok','expect','fail'],'Mixed'],[['expect','fail','ok','ok'],'Duplicate'],[['expect'],'Missing']
])test(states.join(' '),()=>assert.equal(audit(log(...states))[0].result,expected))
test('separate scopes and retain physical line numbers',()=>{
  const rows=audit(log('expect','ok')+'\r\n\r\n'+log('ok').replace('sample','other'))
  assert.equal(rows[1].result,'Unplanned')
  assert.deepEqual(rows[1].lines,[4])
})
test('reject bad IDs, malformed and ambiguous logs',()=>{
  for(const x of ['',log('expect','expect'),log('ok'),log('bad'),log('expect').replace('sample','=123'),'{','null',' '.repeat(1000001)]) assert.throws(()=>audit(x))
})
test('no extra input fields in report',()=>{
  const csv=report(audit(log('expect','ok').replace('{','{"note":"hidden",')))
  assert.equal(csv.split('\r\n')[1],'sample,notify,1,1,0,Clean,1 2')
})
