// Runs the workflow logic on sample data with mocked Claude answers. Run: node test.js
const assert = require('assert');
const L = require('./logic');

const answer = (data, stop = 'end_turn') => ({ type: 'message', stop_reason: stop,
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(data) }] });
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ' + name); };

test('readClaude handles errors, refusals and schema failures', () => {
  assert.equal(L.readClaude({ type: 'error', error: { message: 'overloaded' } }).ok, false);
  assert.equal(L.readClaude(answer({}, 'refusal')).problem, 'Claude declined this request');
  assert.equal(L.readClaude(answer({}, 'schema_enforcement_failed')).ok, false);
  assert.equal(L.readClaude(answer({}, 'max_tokens')).problem, 'Answer was cut off');
  assert.deepEqual(L.readClaude(answer({ a: 1 })).data, { a: 1 });
});
test('claudeBody adds a PDF document block and structured output format', () => {
  const b = L.claudeBody({ model: 'claude-opus-5-6', system: 's', user: 'u', schema: { type: 'object' }, pdfBase64: 'QUJD' });
  assert.equal(b.messages[0].content[0].type, 'document');
  assert.equal(b.output_config.format.type, 'json_schema');
  assert.equal(b.fallbacks, 'default');
});

const LS = { MAX_WEIGHT_LBS: 45000, REVIEW_ABOVE: 10000 };
const rc = { is_rate_confirmation: true, broker: { name: 'Summit Logistics', mc_number: 'MC 123456' }, carrier: { name: 'Blue Road Inc', mc_number: '765432' },
  load_number: 'SL-88213', reference_numbers: ['PO 4471'], equipment: '53ft dry van', commodity: 'Packaged food', weight_lbs: 38000,
  stops: [
    { type: 'pickup', facility: 'Acme DC', address: '1 Main St', city: 'Dallas', state: 'TX', zip: '75201', date: '2027-01-05', time_window: '08:00-12:00' },
    { type: 'delivery', facility: 'Shop 9', address: '9 Oak Ave', city: 'Memphis', state: 'TN', zip: '38103', date: '2027-01-06', time_window: '06:00-10:00' }],
  linehaul_rate: 2100, accessorials: [{ type: 'Detention', amount: 75 }], total_rate: 2175, currency: 'USD', payment_terms: 'Net 30', unclear_fields: [] };

test('clean rate confirmation has no flags and builds a TMS load', () => {
  const r = L.checkLoad(rc, LS);
  assert.deepEqual(r.flags, []);
  assert.equal(r.load.stops[1].sequence, 2);
  assert.equal(r.load.rate.total, 2175);
});
test('totals, dates, MC numbers and weight are checked', () => {
  const bad = Object.assign({}, rc, { total_rate: 2200, weight_lbs: 47000, broker: { name: 'X', mc_number: 'MC 12' },
    stops: [Object.assign({}, rc.stops[0], { date: '2027-01-07' }), rc.stops[1]], unclear_fields: ['Delivery time'] });
  const f = L.checkLoad(bad, LS).flags;
  assert.ok(f.some((x) => /does not equal total/.test(x)));
  assert.ok(f.some((x) => /before the pickup/.test(x)));
  assert.ok(f.some((x) => /MC number looks wrong/.test(x)));
  assert.ok(f.some((x) => /over 45000/.test(x)));
  assert.ok(f.includes('Unclear on document: Delivery time'));
});
test('other documents are flagged', () => {
  assert.deepEqual(L.checkLoad(Object.assign({}, rc, { is_rate_confirmation: false }), LS).flags, ['This does not look like a rate confirmation']);
});

// Every schema must use additionalProperties: false on objects (required by structured outputs).
test('schemas follow structured-output rules', () => {
  const walk = (s, path) => {
    if (s.type === 'object' || (Array.isArray(s.type) && s.type.includes('object'))) {
      assert.equal(s.additionalProperties, false, path);
      assert.deepEqual(Object.keys(s.properties).sort(), s.required.slice().sort(), path);
      Object.entries(s.properties).forEach(([k, v]) => walk(v, path + '.' + k));
    }
    if (s.items) walk(s.items, path + '[]');
    assert.ok(!('nullable' in s), path);
  };
  walk(L.loadSchema(), 'answer');
});

test('the workflow file is wired correctly, switched off and holds no saved credential', () => {
  const wf = require('./workflow.json');
  const names = new Set(wf.nodes.map((n) => n.name));
  assert.equal(names.size, wf.nodes.length, 'step names are unique');
  assert.equal(wf.active, false);
  for (const [from, outputs] of Object.entries(wf.connections)) {
    assert.ok(names.has(from), 'unknown step ' + from);
    for (const target of outputs.main.flat()) assert.ok(names.has(target.node), 'unknown step ' + target.node);
  }
  for (const n of wf.nodes) for (const c of Object.values(n.credentials || {})) assert.equal(c.id, null, n.name + ' carries a saved credential');
});

console.log('\n' + passed + ' tests passed');
