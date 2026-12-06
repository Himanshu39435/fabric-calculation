// End-to-end API test. Needs an EMPTY throw-away database: TEST_DATABASE_URL=postgres://... npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.TEST_DATABASE_URL;

test('full owner and employee flow', { skip: !url && 'set TEST_DATABASE_URL to run' }, async (t) => {
  process.env.DATABASE_URL = url;
  process.env.SETUP_TOKEN = '';
  process.env.COOKIE_SECURE = 'false';
  const { createApp } = await import('../src/app.js');
  const { migrate } = await import('../scripts/migrate.js');
  const { pool } = await import('../src/db.js');
  await pool.query('DROP TABLE IF EXISTS production_entries, issue_items, fabric_issues, design_sizes, designs, login_history, sessions, users CASCADE');
  await migrate();
  await migrate(); // safe to run twice
  const server = createApp().listen(0);
  t.after(async () => { server.close(); await pool.end(); });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  const client = () => {
    let cookie = '';
    return async (method, path, body, headers = { 'x-requested-with': 'pfc' }) => {
      const res = await fetch(base + path, {
        method, headers: { ...headers, cookie, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      });
      const set = res.headers.getSetCookie()[0];
      if (set) cookie = set.split(';')[0];
      const type = res.headers.get('content-type') || '';
      const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
      return { status: res.status, data, set };
    };
  };
  const owner = client(); const emp = client(); const other = client();
  const ownerBody = { name: 'Owner One', username: 'owner', mobile: '9000000001', password: 'Owner12345' };

  assert.equal((await owner('GET', '/auth/setup')).data.needsSetup, true);
  assert.equal((await owner('POST', '/auth/setup', ownerBody, {})).status, 403, 'CSRF header required');
  const setup = await owner('POST', '/auth/setup', ownerBody);
  assert.equal(setup.status, 201);
  assert.match(setup.set, /HttpOnly/);
  assert.match(setup.set, /SameSite=Strict/);
  assert.equal((await client()('POST', '/auth/setup', { ...ownerBody, username: 'second' })).status, 403);

  const e1 = await owner('POST', '/employees', { name: 'Ravi Kumar', username: 'ravi', mobile: '9000000002', password: 'Ravi12345' });
  assert.equal(e1.status, 201);
  const e2 = await owner('POST', '/employees', { name: 'Sita Devi', username: 'sita', mobile: '', password: 'Sita12345' });
  assert.equal(e2.status, 201);
  assert.equal((await owner('POST', '/employees', { name: 'Dup', username: 'RAVI', password: 'Ravi12345' })).status, 409);

  const designs = (await owner('GET', '/designs')).data;
  assert.equal(designs.length, 2);
  assert.equal((await owner('POST', `/designs/${designs[0].id}/calculate`, { meters: 500 })).data.totalPcs, 250);

  const issue = await owner('POST', '/issues', { employeeId: e1.data.id, designId: designs[0].id, meters: 100 });
  assert.equal(issue.status, 201);
  assert.equal((await emp('POST', '/auth/login', { identifier: '9000000002', password: 'Ravi12345' })).status, 200);
  assert.equal((await other('POST', '/auth/login', { identifier: 'sita', password: 'Sita12345' })).status, 200);

  const availableDesigns = await emp('GET', '/designs');
  assert.equal(availableDesigns.status, 200);
  assert.deepEqual(availableDesigns.data.map((d) => d.id), designs.map((d) => d.id));
  assert.equal((await emp('POST', `/designs/${designs[0].id}/calculate`, { meters: 500 })).data.totalPcs, 250);
  await owner('PUT', `/designs/${designs[0].id}`, { ...designs[0], active: false });
  assert.equal((await emp('GET', '/designs')).data.some((d) => d.id === designs[0].id), false);
  assert.equal((await emp('POST', `/designs/${designs[0].id}/calculate`, { meters: 500 })).status, 404);
  await owner('PUT', `/designs/${designs[0].id}`, designs[0]);

  for (const [m, p] of [['GET', '/employees'], ['POST', '/designs'], ['POST', '/issues'], ['GET', '/reports/excel'],
    ['GET', '/reports/pdf'], ['GET', '/dashboard/login-history'], ['DELETE', '/issues/1']]) {
    assert.equal((await emp(m, p)).status, 403, `${m} ${p}`);
    assert.equal((await client()(m, p)).status, 401, `${m} ${p} anonymous`);
  }
  const mine = (await emp('GET', '/issues')).data;
  assert.equal(mine.total, 1);
  assert.equal(mine.rows[0].target_pcs, 50);
  assert.equal((await other('GET', `/issues?employee=${e1.data.id}`)).data.total, 0, 'no peeking');
  assert.equal((await other('GET', `/dashboard/summary?employee=${e1.data.id}`)).data.totals.target, 0);

  const item = mine.rows[0].items[0];
  const work = { issueId: issue.data.id, entries: [{ itemId: item.id, pcs: 3 }] };
  assert.equal((await other('POST', '/production', work)).status, 404);
  assert.equal((await emp('POST', '/production', work)).status, 201);
  assert.equal((await emp('POST', '/production', work)).status, 409, 'cannot exceed target');
  const parallel = await Promise.all([1, 2, 3, 4].map(() =>
    emp('POST', '/production', { issueId: issue.data.id, entries: [{ itemId: item.id, pcs: 2 }] })));
  assert.equal(parallel.filter((r) => r.status === 201).length, 1, 'parallel entries cannot overshoot');
  let totals = (await owner('GET', '/dashboard/summary')).data.totals;
  assert.deepEqual([totals.meters, totals.target, totals.completed, totals.pending, totals.leftover], [100, 50, 5, 45, 0]);
  assert.equal((await owner('DELETE', `/issues/${issue.data.id}`)).status, 409);

  // Editing a design never changes targets already issued.
  const d = designs[0];
  assert.equal((await owner('PUT', `/designs/${d.id}`, { ...d, sizes: d.sizes.map((s) => ({ ...s, meters_per_pc: 4 })) })).status, 200);
  assert.equal((await emp('GET', '/issues')).data.rows[0].target_pcs, 50);

  const history = (await emp('GET', '/production')).data;
  assert.equal(history.total, 2);
  const removedEntryId = history.rows[0].id;
  assert.equal((await other('DELETE', `/production/${removedEntryId}`)).status, 404, 'employee cannot remove another employee entry');
  assert.equal((await emp('DELETE', `/production/${removedEntryId}`)).status, 200);
  assert.equal((await emp('GET', '/production')).data.total, 1);
  assert.equal((await owner('GET', '/production/recycle')).data.total, 1);
  assert.equal((await owner('POST', `/production/${removedEntryId}/restore`)).status, 200);
  assert.equal((await emp('GET', '/production')).data.total, 2);
  assert.equal((await emp('DELETE', `/production/${removedEntryId}`)).status, 200);
  assert.equal((await owner('DELETE', `/production/${removedEntryId}/permanent`)).status, 200);
  assert.equal((await owner('GET', '/production/recycle')).data.total, 0);
  const remainingEntry = (await emp('GET', '/production')).data.rows[0];
  assert.equal((await owner('DELETE', `/production/${remainingEntry.id}`)).status, 200);
  assert.equal((await owner('GET', '/production/recycle')).data.total, 1, 'Owner delete is recoverable');
  assert.equal((await owner('DELETE', `/production/${remainingEntry.id}/permanent`)).status, 200);
  assert.equal((await owner('GET', '/production/recycle')).data.total, 0);
  totals = (await owner('GET', '/dashboard/summary')).data.totals;
  assert.equal(totals.completed, 0);

  const xlsx = await owner('GET', `/reports/excel?design=${d.id}`);
  assert.equal(xlsx.data.subarray(0, 2).toString(), 'PK');
  const pdf = await owner('GET', '/reports/pdf');
  assert.equal(pdf.data.subarray(0, 4).toString(), '%PDF');
  assert.equal((await owner('GET', '/issues?from=bad')).status, 400);
  assert.equal((await owner('GET', '/issues?from=2999-01-01')).data.total, 0);

  // Lock after 5 failures, then owner reset unlocks.
  const bad = client();
  for (let i = 1; i <= 5; i++) {
    assert.equal((await bad('POST', '/auth/login', { identifier: 'sita', password: 'wrong' })).status, i < 5 ? 401 : 423);
  }
  assert.equal((await bad('POST', '/auth/login', { identifier: 'sita', password: 'Sita12345' })).status, 423);
  assert.equal((await owner('POST', `/employees/${e2.data.id}/reset-password`, { password: 'Newpass123' })).status, 200);
  assert.equal((await other('GET', '/auth/me')).status, 401, 'reset ends sessions');
  assert.equal((await other('POST', '/auth/login', { identifier: 'sita', password: 'Newpass123' })).status, 200);

  assert.equal((await emp('POST', '/auth/change-password', { currentPassword: 'Ravi12345', newPassword: 'Ravi99999' })).status, 200);
  assert.equal((await emp('GET', '/auth/me')).status, 200);
  await pool.query("UPDATE sessions SET last_seen = now() - interval '31 minutes' WHERE user_id = $1", [e1.data.id]);
  assert.equal((await emp('GET', '/auth/me')).status, 401, 'idle logout');

  assert.equal((await owner('PATCH', `/employees/${e2.data.id}`, { name: 'Sita Devi', username: 'sita', active: false })).status, 200);
  assert.equal((await other('GET', '/auth/me')).status, 401);
  assert.equal((await other('POST', '/auth/login', { identifier: 'sita', password: 'Newpass123' })).status, 403);

  // Forgot password: employee request.
  const anon = client();
  assert.equal((await anon('POST', '/auth/forgot', { identifier: 'ravi' })).status, 200);
  assert.equal((await anon('POST', '/auth/forgot', { identifier: 'nobody' })).status, 200);
  let list = (await owner('GET', '/employees')).data.rows;
  assert.equal(list[0].username, 'ravi');
  assert.ok(list[0].reset_requested_at);
  await owner('POST', `/employees/${e1.data.id}/reset-password`, { password: 'Ravi55555' });
  list = (await owner('GET', '/employees')).data.rows;
  assert.ok(list.every((u) => !u.reset_requested_at));

  // Forgot password: owner recovery code works once.
  assert.equal((await owner('POST', '/auth/recovery-code', { currentPassword: 'nope' })).status, 400);
  const { recoveryCode } = (await owner('POST', '/auth/recovery-code', { currentPassword: 'Owner12345' })).data;
  const reset = { identifier: 'owner', recoveryCode: recoveryCode.toLowerCase(), newPassword: 'Owner77777' };
  assert.equal((await anon('POST', '/auth/recover', { ...reset, recoveryCode: 'WRONG' })).status, 400);
  assert.equal((await anon('POST', '/auth/recover', reset)).status, 200);
  assert.equal((await owner('GET', '/auth/me')).status, 401);
  assert.equal((await anon('POST', '/auth/recover', reset)).status, 400, 'single use');
  assert.equal((await owner('POST', '/auth/login', { identifier: 'owner', password: 'Owner77777' })).status, 200);

  assert.ok((await owner('GET', '/dashboard/login-history?limit=5')).data.total >= 10);
  await owner('POST', '/auth/logout');
  assert.equal((await owner('GET', '/auth/me')).status, 401);
});
