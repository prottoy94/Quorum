import { io } from "socket.io-client";

const BASE = "http://localhost:4000";
const run = Math.floor(Math.random() * 1000000);
let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  if (actual === expected) {
    console.log(`PASS  ${name}`);
    passed++;
  } else {
    console.log(`FAIL  ${name}  (expected: ${expected}, got: ${actual})`);
    failed++;
  }
}

async function api(method, path, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}

async function newUser(label) {
  const r = await api("POST", "/auth/register", null, {
    name: label,
    email: `${label}-${run}@test.com`,
    password: "pass1234",
  });
  return { token: r.data.token, id: r.data.user.id };
}

// connects and tells us whether the server accepted or rejected the token
function connect(token) {
  return new Promise((resolve) => {
    const socket = io(BASE, { auth: { token }, transports: ["websocket"], reconnection: false });
    socket.on("connect", () => resolve({ socket, error: null }));
    socket.on("connect_error", (err) => resolve({ socket, error: err.message }));
  });
}

// resolves with the next matching event, or null after `ms` milliseconds.
// IMPORTANT: call it BEFORE emitting, then `await` the result afterwards.
function waitFor(socket, event, predicate = () => true, ms = 3000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);

    function handler(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }

    socket.on(event, handler);
  });
}

const memberOf = (presence, userId) => presence.members.find((m) => m.userId === userId);

async function main() {
  const health = await api("GET", "/health");
  if (health.status !== 200) {
    console.log("API is not running (or the database is down). Start it first.");
    process.exit(1);
  }

  const a = await newUser("userA");
  const b = await newUser("userB");
  const c = await newUser("outsider");

  let r = await api("POST", "/groups", a.token, { name: `Room test ${run}` });
  const groupId = r.data.id;
  await api("POST", "/groups/join", b.token, { inviteCode: r.data.inviteCode });

  // ---------- sessions (REST) ----------
  r = await api("POST", `/groups/${groupId}/sessions/start`, a.token);
  check("A starts a session", r.status, 200);
  const sessionId = r.data?.id;

  r = await api("POST", `/groups/${groupId}/sessions/start`, b.token);
  check("B starting again gets the SAME open session", r.data?.id, sessionId);

  r = await api("POST", `/groups/${groupId}/sessions/start`, c.token);
  check("outsider cannot start a session", r.status, 403);

  // ---------- socket auth ----------
  const bad = await connect("not-a-real-token");
  check("bad token is rejected", bad.error, "Unauthorized");
  bad.socket.close();

  const sa = (await connect(a.token)).socket;
  const sb = (await connect(b.token)).socket;
  const sc = (await connect(c.token)).socket;
  check("valid tokens connect", [sa, sb, sc].every((s) => s.connected), true);

  // ---------- presence ----------
  const stateA = waitFor(sa, "room:state");
  const presenceA = waitFor(sa, "room:presence", (p) => memberOf(p, a.id)?.online === true);
  sa.emit("room:join", { groupId });
  check("A joins the room and sees itself online", (await presenceA) !== null, true);
  check("A receives room:state", (await stateA) !== null, true);

  const seenByA = waitFor(sa, "room:presence", (p) => memberOf(p, b.id)?.online === true);
  sb.emit("room:join", { groupId });
  const p = await seenByA;
  check("A sees B come online", p !== null, true);
  check("presence lists both members", p?.members.length, 2);

  const errJoin = waitFor(sc, "error");
  sc.emit("room:join", { groupId });
  check("outsider cannot join the room", (await errJoin)?.message, "You are not a member of this group");

  // ---------- chat ----------
  const gotA = waitFor(sa, "chat:new");
  const gotB = waitFor(sb, "chat:new");
  sa.emit("chat:send", { groupId, content: "hello from A" });
  const [mA, mB] = await Promise.all([gotA, gotB]);
  check("B receives A's message live", mB?.message.content, "hello from A");
  check("A receives its own message too", mA?.message.content, "hello from A");
  check("message carries the sender's name", mB?.message.user?.name, "userA");

  const errEmpty = waitFor(sa, "error");
  sa.emit("chat:send", { groupId, content: "   " });
  check("empty message is refused", (await errEmpty) !== null, true);

  const errChat = waitFor(sc, "error");
  sc.emit("chat:send", { groupId, content: "let me in" });
  check("outsider cannot chat", (await errChat)?.message, "You are not a member of this group");

  // ---------- two tabs for the same user ----------
  const sb2 = (await connect(b.token)).socket;
  const joined2 = waitFor(sa, "room:presence");
  sb2.emit("room:join", { groupId });
  await joined2;

  const afterTab1 = waitFor(sa, "room:presence");
  sb.disconnect();
  const p1 = await afterTab1;
  check("B closes tab 1: still online (tab 2 is open)", p1 && memberOf(p1, b.id)?.online, true);

  const afterTab2 = waitFor(sa, "room:presence", (x) => memberOf(x, b.id)?.online === false);
  sb2.disconnect();
  check("B closes the last tab: A sees B offline", (await afterTab2) !== null, true);

  // ---------- history ----------
  r = await api("GET", `/groups/${groupId}/messages?channel=CHAT&limit=50`, b.token);
  check("history returns the saved message", r.data?.[0]?.content, "hello from A");
  r = await api("GET", `/groups/${groupId}/messages`, c.token);
  check("outsider cannot read history", r.status, 403);

  // ---------- ending the session ----------
  r = await api("POST", `/sessions/${sessionId}/end`, b.token);
  check("a plain member cannot end A's session", r.status, 403);
  r = await api("POST", `/sessions/${sessionId}/end`, a.token);
  check("A (who started it) ends the session", r.status, 200);
  r = await api("POST", `/groups/${groupId}/sessions/start`, a.token);
  check("starting again makes a NEW session", r.data?.id !== sessionId, true);

  // ---------- cleanup ----------
  sa.disconnect();
  sc.disconnect();
  await api("DELETE", `/groups/${groupId}/members/${b.id}`, b.token);
  await api("DELETE", `/groups/${groupId}/members/${a.id}`, a.token);

  console.log(`\nPassed: ${passed}   Failed: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main();