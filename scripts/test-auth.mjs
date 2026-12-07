/**
 * Integration test for auth routes.
 * Starts the Express app with an in-memory DB, then tests:
 *   - register
 *   - duplicate register
 *   - login (correct + wrong password)
 *   - /me endpoint
 *   - logout
 *   - session invalidated after logout
 */
import { createDatabase } from '../server/db.ts';
import { createApp } from '../server/app.ts';

const PORT = 3099; // test port, away from main app
const BASE = `http://127.0.0.1:${PORT}/api`;

let pass = 0, fail = 0;

function check(label, cond) {
  if (cond) { console.log(`  ✅ ${label}`); pass++; }
  else       { console.error(`  ❌ ${label}`); fail++; }
}

async function req(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}

// Start server
const db = createDatabase(':memory:');
const app = createApp({ db, serveStatic: false });
const server = app.listen(PORT, '127.0.0.1', async () => {
  console.log(`\nTest server started on port ${PORT}\n`);

  try {
    // 1. Register
    const reg = await req('POST', '/auth/register', {
      name: 'Ravi Kumar',
      email: 'ravi@kirana.com',
      password: 'kirana123',
      shopName: 'Ravi Kirana Store',
    });
    console.log('Register response:', reg.status, JSON.stringify(reg.body).slice(0, 150));
    check('register returns 201', reg.status === 201);
    check('register returns token', typeof reg.body.token === 'string' && reg.body.token.length === 64);
    check('register returns user.name', reg.body.user?.name === 'Ravi Kumar');
    check('register returns shop.shopName', reg.body.shop?.shopName === 'Ravi Kirana Store');
    check('register no password_hash in response', !JSON.stringify(reg.body).includes('password_hash'));
    const token1 = reg.body.token;

    // 2. Duplicate register
    const dup = await req('POST', '/auth/register', {
      name: 'Ravi 2',
      email: 'ravi@kirana.com',
      password: 'kirana123',
      shopName: 'Duplicate',
    });
    check('duplicate email returns 409', dup.status === 409);

    // 3. Register with bad data
    const badReg = await req('POST', '/auth/register', { email: 'x', password: '123' });
    check('missing name returns 400', badReg.status === 400);

    // 4. Login correct
    const login = await req('POST', '/auth/login', { email: 'ravi@kirana.com', password: 'kirana123' });
    console.log('\nLogin response:', login.status, JSON.stringify(login.body).slice(0, 150));
    check('login returns 200', login.status === 200);
    check('login returns token', typeof login.body.token === 'string' && login.body.token.length === 64);
    check('login no password_hash', !JSON.stringify(login.body).includes('password_hash'));
    const token2 = login.body.token;

    // 5. Login wrong password
    const badLogin = await req('POST', '/auth/login', { email: 'ravi@kirana.com', password: 'wrongpass' });
    check('wrong password returns 401', badLogin.status === 401);

    // 6. Login non-existent user
    const noUser = await req('POST', '/auth/login', { email: 'nobody@x.com', password: 'pass123' });
    check('nonexistent user returns 401', noUser.status === 401);

    // 7. GET /me with valid token
    const me = await req('GET', '/auth/me', null, token2);
    console.log('\n/me response:', me.status, JSON.stringify(me.body).slice(0, 150));
    check('/me returns 200', me.status === 200);
    check('/me returns user.email', me.body.user?.email === 'ravi@kirana.com');
    check('/me returns shop.shopName', me.body.shop?.shopName === 'Ravi Kirana Store');

    // 8. GET /me without token
    const noAuth = await req('GET', '/auth/me', null, null);
    check('/me without token returns 401', noAuth.status === 401);

    // 9. GET /me with fake token
    const fakeAuth = await req('GET', '/auth/me', null, 'a'.repeat(64));
    check('/me with fake token returns 401', fakeAuth.status === 401);

    // 10. Logout
    const logout = await req('POST', '/auth/logout', null, token2);
    console.log('\nLogout response:', logout.status, JSON.stringify(logout.body));
    check('logout returns 200', logout.status === 200);

    // 11. /me after logout should fail
    const meAfterLogout = await req('GET', '/auth/me', null, token2);
    check('/me after logout returns 401', meAfterLogout.status === 401);

    // 12. Health endpoint still works
    const health = await req('GET', '/health', null, null);
    check('health endpoint returns 200', health.status === 200);
    check('health shows tables', Array.isArray(health.body.tables));

  } catch (err) {
    console.error('\n❌ Test threw exception:', err);
    fail++;
  } finally {
    server.close();
    console.log(`\n${'─'.repeat(45)}`);
    console.log(`Results: ${pass} passed, ${fail} failed`);
    if (fail > 0) { console.error('❌ Some tests FAILED'); process.exit(1); }
    else { console.log('✅ All auth integration tests PASSED'); }
  }
});
