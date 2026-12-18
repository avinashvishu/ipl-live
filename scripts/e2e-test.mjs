/**
 * End-to-end check of every core requirement against a running stack.
 * Usage: npm run test:e2e   (backend must be running: npm run dev)
 */
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import mongoose from 'mongoose';

const API = process.env.API_URL || 'http://localhost:4000';
const WS = API.replace(/^http/, 'ws');
const MONGO = process.env.MONGO_URI || 'mongodb://localhost:27017/?replicaSet=rs0&directConnection=true';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (msg) => { passed += 1; console.log(`  ✓ ${msg}`); };

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} -> ${res.status} ${text}`), { status: res.status });
  return data;
}

function openSocket(path) {
  const ws = new WebSocket(WS + path);
  const messages = [];
  ws.on('message', (m) => messages.push(JSON.parse(m)));
  return new Promise((resolve, reject) => {
    ws.on('open', () => resolve({ ws, messages }));
    ws.on('error', reject);
  });
}

const user = `fan_${Date.now().toString(36)}`;
console.log('1. Users – register & login');
const reg = await api('/api/auth/register', { method: 'POST', body: { username: user, password: 'secret123' } });
assert.ok(reg.token);
const { token } = await api('/api/auth/login', { method: 'POST', body: { username: user, password: 'secret123' } });
ok('register + login return a JWT');
await assert.rejects(api('/api/auth/login', { method: 'POST', body: { username: user, password: 'nope' } }));
ok('wrong password rejected');
const admin = (await api('/api/auth/login', { method: 'POST', body: { username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin123' } })).token;
await api('/api/teams/admin/reset', { token: admin, method: 'POST' }); // start from the seed values
await sleep(500);

console.log('2. Teams');
const { teams } = await api('/api/teams');
assert.equal(teams.length, 10);
for (const f of ['name', 'short', 'captain', 'headCoach', 'homeGround', 'titles', 'wins', 'losses', 'points']) assert.ok(f in teams[0], f);
ok('10 teams with all required fields');
const rcb = teams.find((t) => t.short === 'RCB');
const csk = teams.find((t) => t.short === 'CSK');
await assert.rejects(api(`/api/teams/${rcb.id}`, { token, method: 'PATCH', body: { wins: 1 } }), (e) => e.status === 403);
ok('non-admin cannot update teams');

console.log('3. Subscriptions');
await api('/api/subscriptions', { token, method: 'POST', body: { teamId: rcb.id } });
await api('/api/subscriptions', { token, method: 'POST', body: { teamId: csk.id, fields: ['captain'] } });
const subs = (await api('/api/subscriptions', { token })).subscriptions;
assert.equal(subs.length, 2);
ok('follow RCB (everything) and CSK (captain only)');

console.log('4/8. Real-time grouped notification');
const { ws, messages } = await openSocket(`/ws/notifications?token=${token}`);
await sleep(300);
assert.equal(messages[0]?.type, 'hello');
await api(`/api/teams/${rcb.id}`, { token: admin, method: 'PATCH', body: { wins: rcb.wins + 1, losses: rcb.losses + 1, points: rcb.points + 2 } });
await sleep(1500);
const live = messages.filter((m) => m.type === 'notification');
assert.equal(live.length, 1, 'exactly one grouped notification');
assert.equal(live[0].notification.changes.length, 3);
assert.equal(live[0].notification.title, '3 fields updated');
ok('one PATCH with 3 fields -> ONE notification listing 3 changes, pushed over WebSocket');

console.log('10. Field-level subscriptions');
await api(`/api/teams/${csk.id}`, { token: admin, method: 'PATCH', body: { wins: csk.wins + 1 } });
await sleep(1200);
assert.equal(messages.filter((m) => m.type === 'notification').length, 1);
ok('CSK wins change does NOT notify a captain-only follower');
await api(`/api/teams/${csk.id}`, { token: admin, method: 'PATCH', body: { captain: `Captain ${user}`, losses: csk.losses + 1 } });
await sleep(1200);
const cskN = messages.filter((m) => m.type === 'notification').at(-1).notification;
assert.equal(cskN.teamShort, 'CSK');
assert.deepEqual(cskN.changes.map((c) => c.field), ['captain']);
ok('CSK captain+losses change notifies with ONLY the captain field');

console.log('7. Direct database change (mongosh / script)');
const conn = await mongoose.createConnection(MONGO).asPromise();
await conn.client.db(process.env.TEAMS_DB || 'ipl_teams').collection('teams')
  .updateOne({ short: 'RCB' }, { $set: { headCoach: 'Direct DB Coach', homeGround: 'Direct DB Ground' } });
await sleep(1500);
const direct = messages.filter((m) => m.type === 'notification').at(-1).notification;
assert.equal(direct.teamShort, 'RCB');
assert.equal(direct.changes.length, 2);
ok('updateOne straight in MongoDB -> one grouped notification');

console.log('5. Offline notifications are stored');
ws.close();
await sleep(300);
await conn.client.db(process.env.TEAMS_DB || 'ipl_teams').collection('teams').updateOne({ short: 'RCB' }, { $set: { titles: rcb.titles + 1 } });
await sleep(1500);
await api('/api/auth/login', { method: 'POST', body: { username: user, password: 'secret123' } });
const list = await api('/api/notifications', { token });
assert.equal(list.total, 4);
assert.equal(list.notifications[0].changes[0].field, 'titles');
ok('change made while logged out is returned on next login');

console.log('6. Read state');
assert.equal(list.unreadCount, 4);
await api('/api/notifications/read-all', { token, method: 'POST' });
assert.equal((await api('/api/notifications/unread-count', { token })).unreadCount, 0);
ok('unread by default; read-all marks everything read');

console.log('9. Live score WebSocket');
const liveWs = await openSocket('/ws/live');
await sleep(2500);
const score = liveWs.messages.filter((m) => m.type === 'score').at(-1)?.match;
assert.ok(score);
for (const k of ['battingTeam', 'bowlingTeam', 'runs', 'wickets', 'overs', 'totalOvers', 'batters', 'bowler', 'thisOver']) assert.ok(k in score, k);
assert.ok(score.batters.some((b) => b.onStrike));
assert.ok(['overs', 'runs', 'wickets'].every((k) => k in score.bowler));
ok(`score message has every required field (${score.battingTeam.short} ${score.runs}/${score.wickets} in ${score.overs})`);
liveWs.ws.close();

// Restore modified teams.
await api('/api/teams/admin/reset', { token: admin, method: 'POST' });
await api(`/api/subscriptions/${rcb.id}`, { token, method: 'DELETE' });
await conn.close();
console.log(`\nAll ${passed} checks passed.`);
process.exit(0);
