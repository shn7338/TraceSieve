// Evaluate an offline test log. "ok" is a distinct confirmed effect, not an HTTP response.
function audit(input) {
  if (typeof input !== 'string' || input.length > 1000000) throw Error('Use a JSONL log under 1 MB.')
  const groups = new Map()
  const validKey = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,59}$/.test(x)
  input.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const fail = message => { throw Error('Line ' + (i + 1) + ' · ' + message) }
    let r
    try { r = JSON.parse(line) } catch { fail('Invalid JSON') }
    if (!r || !validKey(r.key) || !validKey(r.action)) fail('Use short anonymous key and action IDs')
    if (!['expect','ok','fail'].includes(r.state)) fail('State must be expect, ok or fail')
    const id = r.key + '/' + r.action
    if (!groups.has(id)) groups.set(id,{key:r.key,action:r.action,expect:0,ok:0,fail:0,lines:[]})
    const g = groups.get(id)
    if (++g[r.state] > 1 && r.state === 'expect') fail('Duplicate expectation for this key and action')
    g.lines.push(i + 1)
  })
  if (!groups.size) throw Error('Add at least one expectation and run the check.')
  if (![...groups.values()].some(g=>g.expect)) throw Error('Missing expectations. Add a row with state "expect".')
  return [...groups.values()].map(g=>({...g, result:!g.expect ? 'Unplanned' : g.ok>1 ? 'Duplicate' : !g.ok ? g.fail ? 'Failed' : 'Missing' : g.fail ? 'Mixed' : 'Clean'}))
}

function demoLog() {
  const lines = []
  for (let i=1; i<=6; i++) {
    const key='enrol-0'+i
    for (const action of ['sheet','welcome']) {
      const add = state=>lines.push(JSON.stringify({key,action,state}))
      add('expect')
      if(i===4 && action==='sheet') continue
      if(i===2 && action==='welcome') add('fail')
      add('ok')
      if(i===5 && action==='welcome') add('ok')
    }
  }
  return lines.join('\n')
}

function report(rows) {
  return ['case,action,expected,confirmed,failures,result,source_lines',
          ...rows.map(r=>[r.key,r.action,r.expect,r.ok,r.fail,r.result,r.lines.join(' ')].join(','))].join('\r\n')
}
if(typeof module !== 'undefined') module.exports={audit,demoLog,report}
