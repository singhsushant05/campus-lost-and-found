const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDbPath = path.join(os.tmpdir(), `clf-test-${Date.now()}.db`);
process.env.SQLITE_PATH = tempDbPath;

const { createApp } = require('../server');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
});

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
});

test('Full user & item lifecycle: register, login, report with image, search, status update, delete', async () => {
  // 1. Register user A
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Sarthak Negi',
      email: 'snegi1_be24@thapar.edu',
      rollNo: '1024240123',
      phone: '8360066839',
      password: 'password123',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  assert.equal(regData.user.email, 'snegi1_be24@thapar.edu');

  // 2. Duplicate registration returns 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Duplicate',
      email: 'snegi1_be24@thapar.edu',
      password: 'password123',
    }),
  });
  assert.equal(dupRes.status, 409);

  // 3. Login
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'snegi1_be24@thapar.edu',
      password: 'password123',
    }),
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();

  // 4. Create item with multipart image upload
  const form = new FormData();
  form.append('type', 'lost');
  form.append('category', 'Electronics');
  form.append('title', 'Black Dell Charger');
  form.append('location', 'CSED L430');
  form.append('itemDate', '2026-11-27');
  form.append('description', '65W USB-C charger left near row 3');
  form.append('contactInfo', 'Call after 4 PM');
  const fakePng = new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
  form.append('image', fakePng, 'charger.png');

  const createRes = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(createRes.status, 201);
  const { item } = await createRes.json();
  assert.equal(item.title, 'Black Dell Charger');
  assert.equal(item.status, 'open');
  assert.ok(item.image_url.startsWith('/uploads/'));

  // 5. Search & filter items
  const searchRes = await fetch(`${baseUrl}/api/items?q=Dell&type=lost`);
  assert.equal(searchRes.status, 200);
  const searchData = await searchRes.json();
  assert.equal(searchData.items.length, 1);
  assert.equal(searchData.items[0].id, item.id);

  // 6. Update status to recovered
  const patchRes = await fetch(`${baseUrl}/api/items/${item.id}/status`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status: 'recovered' }),
  });
  assert.equal(patchRes.status, 200);
  const patchData = await patchRes.json();
  assert.equal(patchData.item.status, 'recovered');

  // 7. Register user B and verify they cannot delete user A's item
  const regBRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Other Student',
      email: 'other@thapar.edu',
      password: 'password123',
    }),
  });
  const { token: tokenB } = await regBRes.json();

  const forbiddenRes = await fetch(`${baseUrl}/api/items/${item.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(forbiddenRes.status, 403);

  // 8. Owner deletes item
  const delRes = await fetch(`${baseUrl}/api/items/${item.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delRes.status, 200);

  const afterDelRes = await fetch(`${baseUrl}/api/items/${item.id}`);
  assert.equal(afterDelRes.status, 404);
});

