# Quorum – Work Plan

Who does what for the rest of the project.

- **Frontend + Agent:** the Study Agent (`agent/`, Python) and the Next.js frontend (`Frontend/`).
- **Backend:** the NestJS API (`api/`): auth, groups, sessions, room socket, messages, notes, stage,
  materials, LiveKit and the agent bridge.

Most of the backend already exists, so the backend work from here is mostly finishing, fixing and
supporting the pages the frontend connects.

## How we work in each phase

1. **Backend first:** the route or socket event works, or at least its name and data shape are agreed.
2. **Frontend next:** the page is connected to it and tested in the browser.
3. **Test together** with 2 users in 2 browser windows, then commit and move to the next phase.

The agent's request and response format is already written in `agent/README.md`.

---

## Phase 1 – Log in and enter the room

**Goal:** A real user logs in and joins a real group's Live Room.

| Frontend + Agent | Backend |
|---|---|
| Log in and Register pages, in the Quorum design | Login and register return the token and the user |
| Save the token after login, send it with every API call | CORS allows `http://localhost:3000` |
| One shared socket connection (`Frontend/lib/socket.ts`) | Socket checks the token when a client connects |
| Live Room joins the room when the page opens (`room:join`) | Add a few test users and one test group to the database |

**Done when:** Two test users can log in and both open the same group's Live Room.

---

## Phase 2 – Dashboard and Group Home

**Goal:** A user can find their group and get into the room.

| Frontend + Agent | Backend |
|---|---|
| Dashboard: my groups, Create group, Join with invite code | Check the groups API: create, list, join by code, max 5 members |
| Group Home: members, invite code with Copy, notes list, files list | Group details with members and roles |
| "Join live session" button → starts or joins the session, opens the Live Room | Sessions: start (or reuse the open one), end |
| | Add anything these pages need that is missing (for example, past sessions for a group) |

**Done when:** User A creates a group, user B joins with the code, and both reach the Live Room from Group Home.

---

## Phase 3 – Live Room: presence and group chat

**Goal:** The tiles show who is really online, and the group chat is real.

| Frontend + Agent | Backend |
|---|---|
| Member tiles come from `room:presence` instead of `roomData.ts` | Presence: 2 tabs of the same user count once, leaving updates everyone |
| Group chat loads old messages (`GET /groups/:id/messages`) | Chat messages are saved and returned in order |
| Send with `chat:send`, show others' messages from `chat:new` | Test with 2 users |
| "3 new" count on the Group chat tab is real | |

**Done when:** One user goes online and the other sees the tile change; chat messages appear on both screens and stay after a refresh.

---

## Phase 4 – Live Room: main screen, notes and files

**Goal:** Anyone can put a note or a file on the main screen, and everyone sees the same thing.

| Frontend + Agent | Backend |
|---|---|
| Main screen shows the real stage (`room:state`, `stage:changed`) | Stage rules: only the presenter or the owner can clear it |
| Stop sharing (`stage:clear`) | Notes: create, edit, share with the group, permissions |
| Notes drawer: write a note, "Show on main screen"; live typing with `note:live` / `note:updated` | File upload checks: allowed types, 20 MB limit |
| Files drawer: upload, list, "Show on main screen"; PDF viewer with page sync (`material:page`) | File download only for group members |

**Done when:** User A shows a note, and user B sees it and sees A's typing live. User A shows a PDF and changes the page, and user B follows.

---

## Phase 5 – Study Agent through the backend

**Goal:** The whole room shares one Study Agent conversation.

| Frontend + Agent | Backend |
|---|---|
| Agent tab uses the socket: `agent:toggle`, `agent:ask`, `agent:question`, `agent:token`, `agent:done`, `agent:error`, `agent:status` | Agent bridge sends the real uploaded file paths to the agent |
| The file tag uses the file on the main screen | One question at a time per group (`busy`) |
| Remove the temporary `Frontend/app/api/agent` route | Questions and answers are saved for the session |
| Fix anything the agent needs (prompts, tools, errors) | Agent errors reach the room with a clear message |

**Done when:** User A asks "Summarize this" with a PDF on the main screen, and both users see the answer stream in. While it answers, the Ask button is disabled for everyone.

---

## Phase 6 – Video and finishing

**Goal:** A full study session works from start to end.

| Frontend + Agent | Backend |
|---|---|
| LiveKit: camera tiles, mic on/off, mute badge, speaking border | LiveKit token and room setup |
| Screen share shows on the main screen | Rate limits for chat and agent questions |
| Loading and error states everywhere; mobile layout | Final bug fixes |
| Final look check against the designs | Deploy the API, the agent and the database |

**Done when:** 3 or more friends can run a whole study session on the deployed site: video, chat, notes, files and the Study Agent.

---

## Quick reference

| | Frontend + Agent | Backend |
|---|---|---|
| Folder | `Frontend/`, `agent/` | `api/` |
| Runs on | `localhost:3000`, agent on `127.0.0.1:8000` | `localhost:4000` |
| Main plans | `plan.md`, `agent_plan.md`, `Frontend/README.md`, `agent/README.md` | `plan.md` |
