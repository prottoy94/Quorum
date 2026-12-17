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

function connect(token) {
  return new Promise((resolve) => {
    const socket = io(BASE, { auth: { token }, transports: ["websocket"], reconnection: false });
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", () => resolve(socket));
  });
}

// IMPORTANT: call waitFor BEFORE emitting, then `await` the result afterwards.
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

// a tiny Tiptap-style document
const doc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const textOf = (content) => content?.content?.[0]?.content?.[0]?.text;

// join a room and wait for the first room:state
async function joinRoom(socket, groupId) {
  const state = waitFor(socket, "room:state");
  socket.emit("room:join", { groupId });
  return await state;
}

// `sender` puts a note on stage; resolves when `watcher` sees it
async function present(sender, watcher, groupId, itemId) {
  const seen = waitFor(watcher, "stage:changed", (p) => p.stage?.itemId === itemId);
  sender.emit("stage:show", { groupId, type: "note", itemId });
  return await seen;
}

const stageCleared = (watcher) => waitFor(watcher, "stage:changed", (p) => p.stage === null);

async function main() {
  const health = await api("GET", "/health");
  if (health.status !== 200) {
    console.log("API is not running (or the database is down). Start it first.");
    process.exit(1);
  }

  const a = await newUser("userA"); // group owner
  const b = await newUser("userB");
  const d = await newUser("userD");
  const c = await newUser("outsider");

  let r = await api("POST", "/groups", a.token, { name: `Notes test ${run}` });
  const groupId = r.data.id;
  const code = r.data.inviteCode;
  await api("POST", "/groups/join", b.token, { inviteCode: code });
  await api("POST", "/groups/join", d.token, { inviteCode: code });

  r = await api("POST", "/groups", c.token, { name: `Other group ${run}` });
  const otherGroupId = r.data.id;

  // ======================= NOTES (REST) =======================
  r = await api("POST", "/notes", a.token, { title: "Binary trees", content: doc("Trees have roots") });
  check("A creates a private note", r.status, 201);
  const noteId = r.data?.id;
  check("a new note is private", r.data?.groupId, null);

  r = await api("GET", `/notes/${noteId}`, b.token);
  check("B cannot read A's private note", r.status, 403);

  r = await api("GET", "/notes/mine", a.token);
  check("A sees the note in 'my notes'", r.data?.some((n) => n.id === noteId), true);
  check("lists are summaries (no content)", r.data?.[0]?.content, undefined);

  r = await api("POST", "/notes", a.token, { title: "x".repeat(200) });
  check("a 200-character title is refused", r.status, 400);

  r = await api("PATCH", `/notes/${noteId}`, a.token, { groupId: otherGroupId });
  check("A cannot share a note into a group A is not in", r.status, 403);

  r = await api("PATCH", `/notes/${noteId}`, a.token, { groupId });
  check("A shares the note with the group", r.data?.groupId, groupId);

  r = await api("GET", `/notes/${noteId}`, b.token);
  check("B can now read the shared note", textOf(r.data?.content), "Trees have roots");

  r = await api("GET", `/groups/${groupId}/notes`, b.token);
  check("the group's shared list contains it", r.data?.some((n) => n.id === noteId), true);
  r = await api("GET", `/groups/${groupId}/notes`, c.token);
  check("outsider cannot list the group's notes", r.status, 403);

  r = await api("PATCH", `/notes/${noteId}`, b.token, { title: "hacked" });
  check("B cannot edit A's note", r.status, 403);
  r = await api("DELETE", `/notes/${noteId}`, b.token);
  check("B cannot delete A's note", r.status, 403);

  r = await api("PATCH", `/notes/${noteId}`, a.token, { content: doc("Trees have roots and leaves") });
  check("A edits the content", r.status, 200);
  r = await api("GET", `/notes/${noteId}`, a.token);
  check("the edit was saved", textOf(r.data?.content), "Trees have roots and leaves");

  // ======================= MAIN SCREEN (sockets) =======================
  const sa = await connect(a.token);
  const sb = await connect(b.token);
  const sd = await connect(d.token);

  let state = await joinRoom(sb, groupId);
  check("stage is empty when nobody presents", state?.stage, null);
  await joinRoom(sa, groupId);

  let ch = await present(sa, sb, groupId, noteId);
  check("B sees A's note appear on the main screen", ch?.stage?.itemId, noteId);
  check("the stage says who is presenting", ch?.stage?.sharedBy?.name, "userA");

  let err = waitFor(sb, "error");
  sb.emit("stage:show", { groupId, type: "note", itemId: noteId });
  check("B cannot put A's note on stage", (await err)?.message, "You can only show your own notes");

  err = waitFor(sa, "error");
  sa.emit("stage:show", { groupId, type: "material", itemId: noteId });
  check("files on stage are not supported yet (Day 5)", (await err) !== null, true);

  // live typing
  const upB = waitFor(sb, "note:updated");
  const upA = waitFor(sa, "note:updated", () => true, 600);
  sa.emit("note:live", { groupId, noteId, content: doc("live typing") });
  check("B sees A's typing live", textOf((await upB)?.content), "live typing");
  check("A does not get its own typing echoed back", await upA, null);

  err = waitFor(sb, "error");
  sb.emit("note:live", { groupId, noteId, content: doc("sneaky") });
  check("only the presenter can send live edits", (await err)?.message, "Only the presenter can edit the note on the main screen");

  // late joiner
  state = await joinRoom(sd, groupId);
  check("late joiner D sees what is on stage", state?.stage?.itemId, noteId);

  err = waitFor(sd, "error");
  sd.emit("stage:clear", { groupId });
  check("a regular member cannot stop someone else's presentation", (await err)?.message, "Only the presenter or the group owner can stop sharing");

  let cleared = stageCleared(sb);
  sa.emit("stage:clear", { groupId });
  check("A stops sharing: B's stage becomes empty", (await cleared) !== null, true);

  // owner can stop someone else's presentation
  r = await api("POST", "/notes", b.token, { title: "Graphs", groupId, content: doc("B explains graphs") });
  const bNote = r.data?.id;
  ch = await present(sb, sa, groupId, bNote);
  check("B presents their own note", ch?.stage?.sharedBy?.name, "userB");
  cleared = stageCleared(sb);
  sa.emit("stage:clear", { groupId });
  check("the group owner can stop B's presentation", (await cleared) !== null, true);

  // un-sharing a note that is on stage takes it off the screen
  await present(sb, sa, groupId, bNote);
  cleared = stageCleared(sa);
  await api("PATCH", `/notes/${bNote}`, b.token, { groupId: null });
  check("un-sharing a note removes it from the main screen", (await cleared) !== null, true);

  // ending the session clears the screen
  await api("PATCH", `/notes/${bNote}`, b.token, { groupId });
  r = await api("POST", `/groups/${groupId}/sessions/start`, a.token);
  const sessionId = r.data?.id;
  await present(sb, sa, groupId, bNote);
  cleared = stageCleared(sb);
  await api("POST", `/sessions/${sessionId}/end`, a.token);
  check("ending the session clears the main screen", (await cleared) !== null, true);

  // deleting a note that is on stage takes it off the screen
  await present(sa, sb, groupId, noteId);
  cleared = stageCleared(sb);
  r = await api("DELETE", `/notes/${noteId}`, a.token);
  check("A deletes the note", r.status, 200);
  check("deleting a note removes it from the main screen", (await cleared) !== null, true);
  r = await api("GET", `/notes/${noteId}`, a.token);
  check("the deleted note is gone", r.status, 404);

  // ======================= cleanup =======================
  sa.disconnect();
  sb.disconnect();
  sd.disconnect();
  await api("DELETE", `/groups/${groupId}/members/${b.id}`, b.token);
  await api("DELETE", `/groups/${groupId}/members/${d.id}`, d.token);
  await api("DELETE", `/groups/${groupId}/members/${a.id}`, a.token);
  await api("DELETE", `/groups/${otherGroupId}/members/${c.id}`, c.token);

  console.log(`\nPassed: ${passed}   Failed: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main();