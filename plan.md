# Quorum – Project Plan

**Quorum** is a live study room for small groups (4–5 students). Members join a session, see each other, chat,
share notes and files, and put any note, file or screen on the **main screen** so everyone sees
the same thing at the same time. If the group wants, they can bring in a **Study Agent** (AI)
and ask it questions, including questions about the shared material.

We build it in **phases**. Every phase ends with something you can run and test in the browser.
Each phase builds on the one before it.

---

## 1. Tech Stack (and why)

| Part | Tool | Why this one |
|---|---|---|
| Frontend | **Next.js (App Router) + TypeScript + React + Tailwind CSS** | One framework for pages and routing. Tailwind makes the layout fast to build. |
| Backend API | **NestJS + TypeScript** | Clean modules (auth, groups, notes...). Has built-in WebSocket support. |
| Database | **PostgreSQL** with **Prisma** ORM | Prisma is the easiest way to use Postgres from NestJS: one schema file, auto migrations, typed queries. |
| Realtime | **Socket.IO** (NestJS Gateway + `socket.io-client`) | Chat, presence, "show on main screen", agent streaming. Rooms are built in. |
| Audio / Video / Screen share | **LiveKit** (open-source) | Writing WebRTC by hand is the hardest part of any app like this. LiveKit gives React video tiles and screen sharing almost for free. Runs locally in Docker, no account needed. |
| Note editor | **Tiptap** | Simple rich-text editor for React, saves as JSON. |
| File storage | Local `uploads/` folder (dev) | Easiest. Swap to S3 / MinIO later if you deploy. |
| Study Agent | **Python + FastAPI + LangChain / LangGraph** (**written by you**) | Same setup as your `research_agent`. NestJS talks to it over HTTP. |
| Local services | **Docker Compose** | Starts Postgres and LiveKit with one command. |

What we are **not** using (to keep it easy): no Redux (React state + context is enough), no
microservices besides the agent, no Kubernetes, no GraphQL, no hand-written WebRTC.

---

## 2. How the pieces talk to each other

```
                        ┌───────────────────────────┐
                        │   Next.js  (web)  :3000    │
                        │  pages, room UI, editor    │
                        └──────┬──────────┬──────────┘
                    REST (HTTP)│          │Socket.IO          LiveKit (WebRTC)
                               ▼          ▼                        │
                        ┌───────────────────────────┐              ▼
                        │   NestJS  (api)  :4000     │     ┌──────────────────┐
                        │ auth, groups, notes, files │     │ LiveKit  :7880   │
                        │ room gateway, agent bridge │────▶│ audio/video/screen│
                        └──────┬──────────┬──────────┘ token└──────────────────┘
                     Prisma    │          │ HTTP + SSE stream
                               ▼          ▼
                 ┌────────────────┐   ┌──────────────────────────┐
                 │ PostgreSQL     │   │ Study Agent (Python)     │
                 │ :5432          │   │ FastAPI :8000  (yours)   │
                 └────────────────┘   └──────────────────────────┘
                                      reads files from api/uploads
```

Rules that keep this simple:

1. **The browser never talks to the agent directly.** It always goes through NestJS. NestJS checks
   that the user is in the group, then forwards the question to the agent and sends the answer to
   everyone in the room over Socket.IO.
2. **REST for things that are saved** (login, create group, save note, upload file).
   **Socket.IO for things that are live** (who is online, chat messages, what's on the main screen,
   agent answers as they stream in).
3. **What is on the main screen is kept in memory** in NestJS (a `Map` of groupId → stage). It does
   not need a database table. When someone joins late, the server sends them the current stage.
4. **Agent and API run on the same machine in dev**, so the agent can read uploaded files straight
   from `api/uploads/` by path. No file transfer needed.

---

## 3. Folder Structure

```
D:\Quorum\
├── plan.md
├── docker-compose.yml          # postgres + livekit
├── .gitignore
│
├── web\                        # Next.js frontend
│   ├── .env.local
│   └── src\
│       ├── app\
│       │   ├── page.tsx                    # landing -> redirect to /dashboard or /login
│       │   ├── login\page.tsx
│       │   ├── register\page.tsx
│       │   ├── dashboard\page.tsx          # my groups, create / join group
│       │   ├── groups\[groupId]\page.tsx   # group home: members, notes, files, "Start session"
│       │   └── room\[groupId]\page.tsx     # the LIVE study room (your wireframe)
│       ├── components\
│       │   ├── room\
│       │   │   ├── Toolbar.tsx
│       │   │   ├── CompanionTile.tsx
│       │   │   ├── Stage.tsx               # main screen
│       │   │   ├── AgentBar.tsx            # bottom bar: agent + chat tabs
│       │   │   ├── ChatPanel.tsx
│       │   │   ├── NotesDrawer.tsx
│       │   │   └── MaterialsDrawer.tsx
│       │   └── NoteEditor.tsx
│       └── lib\
│           ├── api.ts                      # fetch wrapper that adds the JWT
│           ├── socket.ts                   # one Socket.IO connection
│           └── auth.tsx                    # AuthContext (current user + token)
│
├── api\                        # NestJS backend
│   ├── .env
│   ├── prisma\schema.prisma
│   ├── uploads\                # uploaded study materials
│   └── src\
│       ├── main.ts
│       ├── app.module.ts
│       ├── prisma\             # PrismaService
│       ├── auth\               # register, login, JWT guard
│       ├── users\
│       ├── groups\             # create, join by code, members
│       ├── sessions\           # start / end live session
│       ├── notes\
│       ├── materials\          # file upload + download
│       ├── chat\               # message history
│       ├── room\               # RoomGateway (Socket.IO) + stage state
│       ├── livekit\            # makes LiveKit join tokens
│       └── agent\              # AgentService: calls the Python agent, relays the stream
│
└── agent\                      # Python Study Agent  (YOU write this)
    ├── .env
    ├── requirements.txt
    ├── main.py                 # FastAPI app
    ├── agent.py                # build_agent(), ask_agent()
    ├── llm.py                  # get_llm(provider)
    ├── tools.py                # @tool functions
    ├── store.py                # load + cache materials (FAISS per material)
    └── schemas.py              # Pydantic models
```

**Ports:** web `3000`, api `4000`, agent `8000`, postgres `5432`, livekit `7880`.

---

## 4. The Live Room Layout (from your wireframe)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ TOOLBAR: group name · timer · 🎤 · 📷 · 🖥 share screen · 📝 notes ·       │
│          📁 files · 🤖 bring agent · 👥 invite · leave                      │
├────────────┬───────────────────────────────────────────┬──────────────────┤
│ Companion  │                                           │ Companion        │
│ tile 1     │          MAIN SCREEN (Stage)              │ tile 3           │
├────────────┤   shared note / file / screen share       ├──────────────────┤
│ Companion  │   + "Shared by Rahim" label + Stop button  │ Companion        │
│ tile 2     │                                           │ tile 4           │
├────────────┴───────────────────────────────────────────┴──────────────────┤
│ BOTTOM BAR:  [ AI Agent ] [ Group Chat ]   tabs                            │
│  agent answers (streaming) / chat messages ...   [ ask or type...   ] Send │
└───────────────────────────────────────────────────────────────────────────┘
```

- 4 companion tiles = the **other 4 members**. You are the 5th; your own small camera preview sits
  in the toolbar. Empty tiles show "Waiting for member...".
- Before video exists (Phases 3–5) a tile shows the member's initials, name and a green "online" dot.
- The wireframe has no spot for group chat, so the bottom bar gets **two tabs**: *AI Agent* and
  *Group Chat*. When the agent is not in the session, the AI tab shows a **"Bring Study Agent"** button.
- Notes and files open in **side drawers** from the toolbar. Each item has a
  **"Show on main screen"** button.
- Grid: `grid-cols-[220px_1fr_220px]` for the middle row, toolbar and bottom bar full width.

---

## 5. Database Schema (Prisma)

Built up across phases. Each phase only adds the tables it needs.

```prisma
model User {
  id           String   @id @default(uuid())
  name         String
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())

  memberships  GroupMember[]
  notes        Note[]
  materials    Material[]
  messages     Message[]
}

model Group {
  id          String   @id @default(uuid())
  name        String
  description String?
  inviteCode  String   @unique          // 6 characters, e.g. "K7P2QX"
  ownerId     String
  createdAt   DateTime @default(now())

  members     GroupMember[]
  sessions    StudySession[]
  notes       Note[]
  materials   Material[]
  messages    Message[]
}

model GroupMember {
  id       String     @id @default(uuid())
  groupId  String
  userId   String
  role     MemberRole @default(MEMBER)
  joinedAt DateTime   @default(now())

  group    Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  user     User  @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([groupId, userId])
}

enum MemberRole {
  OWNER
  MEMBER
}

model StudySession {
  id           String    @id @default(uuid())
  groupId      String
  startedById  String
  agentEnabled Boolean   @default(false)
  startedAt    DateTime  @default(now())
  endedAt      DateTime?

  group        Group     @relation(fields: [groupId], references: [id], onDelete: Cascade)
  messages     Message[]
}

model Message {
  id         String      @id @default(uuid())
  groupId    String
  sessionId  String?
  userId     String?                     // null when the agent or system wrote it
  channel    Channel     @default(CHAT)  // CHAT = group chat, AGENT = agent tab
  role       MessageRole @default(USER)
  content    String
  materialId String?                     // set when a question was about a file
  createdAt  DateTime    @default(now())

  group      Group         @relation(fields: [groupId], references: [id], onDelete: Cascade)
  session    StudySession? @relation(fields: [sessionId], references: [id])
  user       User?         @relation(fields: [userId], references: [id])
}

enum Channel {
  CHAT
  AGENT
}

enum MessageRole {
  USER
  AGENT
  SYSTEM
}

model Note {
  id        String   @id @default(uuid())
  ownerId   String
  groupId   String?                       // null = private note
  title     String
  content   Json                          // Tiptap JSON
  updatedAt DateTime @updatedAt
  createdAt DateTime @default(now())

  owner     User   @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  group     Group? @relation(fields: [groupId], references: [id], onDelete: Cascade)
}

model Material {
  id           String   @id @default(uuid())
  groupId      String
  uploadedById String
  fileName     String                     // original name shown in the UI
  filePath     String                     // path on disk inside api/uploads
  mimeType     String
  size         Int
  createdAt    DateTime @default(now())

  group        Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  uploadedBy   User  @relation(fields: [uploadedById], references: [id])
}
```

One `Message` table for both group chat and agent conversation (split by `channel`) means one
query, one history endpoint and one socket event shape for both tabs.

---

## 6. Socket.IO Events (the live contract)

The client connects once with `auth: { token }`. The gateway checks the JWT on connect.
One Socket.IO room per group: `group:<groupId>`.

**Client → Server**

| Event | Payload | What happens |
|---|---|---|
| `room:join` | `{ groupId }` | Checks membership, joins the room, sends back presence + current stage + agent status |
| `room:leave` | `{ groupId }` | Leaves the room, others get new presence |
| `chat:send` | `{ groupId, content }` | Saves a CHAT message, broadcasts it |
| `stage:show` | `{ groupId, type: "note" \| "material" \| "screen", itemId }` | Sets what is on the main screen |
| `stage:clear` | `{ groupId }` | Clears the main screen (only the person who shared it, or the owner) |
| `note:live` | `{ groupId, noteId, content }` | Presenter typing in the note on stage (throttled to ~300 ms) |
| `material:page` | `{ groupId, page }` | Presenter changed PDF page (Phase 5 extra) |
| `agent:toggle` | `{ groupId, enabled }` | Bring the agent in / send it away |
| `agent:ask` | `{ groupId, question, materialId? }` | Ask the agent. If `materialId` is empty and a file is on stage, use that file. |

**Server → Client**

| Event | Payload |
|---|---|
| `room:presence` | `{ members: [{ userId, name, online }] }` |
| `room:state` | `{ stage, agent: { enabled, busy } }` (sent right after join) |
| `chat:new` | `{ message }` |
| `stage:changed` | `{ stage: { type, itemId, sharedBy: { userId, name } } \| null }` |
| `note:updated` | `{ noteId, content }` |
| `material:page` | `{ page }` |
| `agent:status` | `{ enabled, busy }` |
| `agent:question` | `{ message }` (the question, so everyone sees who asked) |
| `agent:token` | `{ questionId, token }` (streamed piece of the answer) |
| `agent:done` | `{ questionId, message }` (full saved answer) |
| `agent:error` | `{ questionId, error }` |
| `error` | `{ message }` |

The agent answers **one question at a time per group**. While `busy` is true, the Ask button is
disabled and shows "Agent is answering...". This avoids mixed-up streams and rate limits.

---

## 7. Study Agent Contract (your part)

You write the agent. NestJS only needs these two endpoints. Everything inside (prompt, tools,
RAG, provider) is yours.

### `GET /health`
```json
{ "status": "ok" }
```

### `POST /chat/stream`  → Server-Sent Events

Request (sent by NestJS):
```json
{
  "thread_id": "<studySession id>",
  "group_id": "<group id>",
  "user_name": "Rahim",
  "message": "Explain the second law in simple words",
  "provider": "groq",
  "materials": [
    {
      "material_id": "8f3a...",
      "file_name": "thermo_chapter2.pdf",
      "file_path": "D:\\Quorum\\api\\uploads\\8f3a....pdf"
    }
  ]
}
```

Response: `text/event-stream`, one JSON object per `data:` line, using the same `make_event()`
idea as your `research_agent/main.py`. The full event list is in `agent_plan.md` section 5:
```
data: {"type": "start", "thread_id": "..."}
data: {"type": "tool_call", "name": "ask_material", "args": {...}}
data: {"type": "tool_result", "name": "ask_material", "preview": "..."}
data: {"type": "token", "content": "The second law "}
data: {"type": "token", "content": "says that..."}
data: {"type": "final", "answer": "The second law says that...", "tool_steps": ["ask_material"]}
data: {"type": "done"}
```
On failure (always followed by `done`):
```
data: {"type": "error", "message": "The free-tier rate limit was reached. Wait a while or switch provider."}
```

Notes for your side:
- `thread_id` = the study session id, so the agent remembers earlier questions in the same session
  (LangGraph checkpointer, like your `SqliteSaver` in `research_agent`).
- `materials` is empty for normal questions. When it has files, load them by `file_path`, cache the
  FAISS index by `material_id` (same pattern as `store.py` caching papers), and answer from them.
- Several students share one thread, so put the name in front of the message, for example
  `[Rahim]: Explain ...`, so the agent knows who is asking.
- Suggested tools: `ask_material(material_id, question)`, `summarize_material(material_id)`,
  `make_quiz(material_id, count)`, `explain_simply(topic)`.

### Fake agent for early phases
Until your real agent is ready, a tiny stub with the same contract lets the frontend and NestJS
bridge be built and tested. Written in your style so you can grow it into the real one:

```python
import json
import time

import uvicorn
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from dotenv import load_dotenv

# load_dotenv() searches the current folder and then the parent folders,
# so it finds the .env file in D:\Quorum\agent
load_dotenv()

app = FastAPI(title="Study Agent")


# ---------------------------------------------------------------------------
# Step 1: Request shapes
# ---------------------------------------------------------------------------
class MaterialInfo(BaseModel):
    material_id: str
    file_name: str
    file_path: str


class ChatRequest(BaseModel):
    thread_id: str
    group_id: str
    user_name: str
    message: str
    provider: str = "groq"
    materials: list[MaterialInfo] = []


# ---------------------------------------------------------------------------
# Step 2: Routes
# ---------------------------------------------------------------------------
@app.get("/health")
def health():
    return {"status": "ok"}


def make_event(data):
    line = f"data: {json.dumps(data)}\n\n"
    return line


def fake_stream(chat_request):
    answer = f"Hi {chat_request.user_name}, you asked: {chat_request.message}"

    for word in answer.split(" "):
        yield make_event({"type": "token", "content": word + " "})
        time.sleep(0.05)

    yield make_event({"type": "done", "answer": answer, "tool_steps": []})


@app.post("/chat/stream")
def chat_stream(chat_request: ChatRequest):
    stream = fake_stream(chat_request)
    return StreamingResponse(stream, media_type="text/event-stream")


if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
```

---

## 8. Code Style Rules

**Python (agent and any Python I write)** follows your existing code (`yt_rag/rag_pipeline.py`,
`research_agent/`):
- Module docstring with filename, dashes and a `Step N: func() -> what it does` list (where it fits).
- Imports: standard library, then third-party, then `from dotenv import load_dotenv` last.
- `load_dotenv()` with the "searches the current folder and then the parent folders..." comment.
- A custom error class (e.g. `class AgentError(Exception): pass`) and a `check_api_key()` helper
  with a friendly "X is missing. Add it to your .env file." message.
- `# ----` section dividers titled `Step N: ...`.
- Plain public names, no `_private` helpers, no `global`.
- Assign the value, then return it. `except Exception as error:` and `raise ... from error`.
- No extra comments or docstrings, except `@tool` docstrings and Pydantic schema docstrings
  (the LLM reads those).

**TypeScript (NestJS + Next.js)** uses the same spirit so the whole project feels like one codebase:
- Plain, readable names (`createGroup`, `joinGroupByCode`, `getCurrentStage`), no clever abstractions.
- Same "assign, then return" habit, early `throw` with a friendly message
  (`throw new BadRequestException("This group is full (max 5 members).")`).
- `// ---- Step N: ...` dividers in longer files (gateway, room page).
- Few comments. One component / service per job. No extra libraries unless a phase needs them.

---

## 9. The Phases

Each phase has: **Goal**, **Build**, and **Done when** (how to test it). Test realtime phases with
two browser windows (one normal, one incognito) logged in as two different users.

The **agent track runs in parallel**: you can build your Python agent at any time against the
contract in section 7. It plugs in at Phase 7.

---

### Phase 0 — Project Setup
**Goal:** All three apps start, talk to Postgres, and show "hello".

**Build**
1. Inside `D:\Quorum\` create `web/`, `api/`, `agent/`, and run `git init`. Add `.gitignore`
   (`node_modules`, `.env*`, `uploads/`, `myenv/`, `__pycache__`, `.next/`, `dist/`).
2. `docker-compose.yml` with:
   - `postgres:16` (user/pass/db `study`, port 5432, named volume)
   - `livekit/livekit-server` in `--dev` mode (port 7880) — not used until Phase 6, but ready.
3. **api:** `npx @nestjs/cli new api` → install `prisma @prisma/client`, run `npx prisma init`,
   set `DATABASE_URL`, add `PrismaService`, enable CORS for `http://localhost:3000`, add
   `GET /health`.
4. **web:** `npx create-next-app@latest web` (TypeScript, Tailwind, App Router, `src/`).
   Home page calls `GET http://localhost:4000/health` and prints the result.
5. **agent:** create the venv, install `fastapi uvicorn python-dotenv pydantic`, add the fake agent
   from section 7.
6. A `run_commands.txt` at the root (like the one in your `Chatbot` folder) with the commands to
   start everything.

**Done when:** `docker compose up -d`, `npm run start:dev` (api), `npm run dev` (web) and
`python main.py` (agent) all run; the home page shows "api: ok"; `localhost:8000/health` shows ok.

---

### Phase 1 — Accounts (Register / Login)
**Goal:** Users can sign up and log in.

**Build**
- **DB:** `User` model → `npx prisma migrate dev --name users`.
- **api:** `auth` module
  - `POST /auth/register` `{ name, email, password }` → hash with `bcrypt`, return `{ token, user }`
  - `POST /auth/login` `{ email, password }` → `{ token, user }`
  - `GET /auth/me` → current user
  - `JwtAuthGuard` (`@nestjs/jwt` + `@nestjs/passport` + `passport-jwt`), token valid 7 days.
  - Validation with `class-validator` DTOs + global `ValidationPipe`.
- **web:** `/register`, `/login` pages, `AuthContext` keeps `user` + `token` (token in
  `localStorage` — simplest, and Socket.IO can reuse it), `lib/api.ts` adds the
  `Authorization: Bearer` header. Unknown user → redirect to `/login`.

**Done when:** You can register, log out, log in again, refresh the page and stay logged in.
Wrong password shows a friendly error.

---

### Phase 2 — Study Groups
**Goal:** Create a group, invite friends with a code, max 5 members.

**Build**
- **DB:** `Group`, `GroupMember`, `MemberRole`.
- **api:** `groups` module (all routes need login)
  - `POST /groups` `{ name, description }` → creator becomes OWNER, random 6-char `inviteCode`
  - `GET /groups` → my groups
  - `GET /groups/:id` → group + members (only for members)
  - `POST /groups/join` `{ inviteCode }` → join; error if already a member or group has 5 members
  - `DELETE /groups/:id/members/:userId` → owner removes someone, or a member leaves
  - A `checkMember(groupId, userId)` helper used by every later module.
- **web:**
  - `/dashboard`: list of my groups (cards), "Create group" form, "Join with code" form.
  - `/groups/[groupId]`: name, invite code with a Copy button, member list, big
    **"Start / Join live session"** button (goes to `/room/[groupId]`).

**Done when:** User A creates a group, copies the code, user B joins with it, both see each other
in the member list. A 6th user is refused with "This group is full".

---

### Phase 3 — Live Room Skeleton: Presence + Group Chat
**Goal:** The wireframe layout works, members see who is online and can chat live.

**Build**
- **DB:** `StudySession`, `Message` (+ enums).
- **api:**
  - `sessions` module: `POST /groups/:id/sessions/start` (returns the open session or makes one),
    `POST /sessions/:id/end`. One open session per group.
  - `RoomGateway` (`@nestjs/websockets` + `@nestjs/platform-socket.io`):
    - verify JWT on connect, store `userId` + `name` on the socket
    - `room:join` / `room:leave` → keep `Map<groupId, Map<userId, socketCount>>` for presence
      (counting sockets handles the same user in two tabs), emit `room:presence`
    - `chat:send` → save `Message` (channel CHAT), emit `chat:new`
    - on disconnect → update presence
  - `GET /groups/:id/messages?channel=CHAT&limit=50` → history.
- **web:** `/room/[groupId]`
  - Build the full layout from section 4 with Tailwind (toolbar, 4 tiles, stage placeholder
    "Nothing on the main screen yet", bottom bar with two tabs).
  - `CompanionTile` shows initials, name, online dot.
  - `ChatPanel`: loads history, listens to `chat:new`, auto-scrolls, Enter to send.
  - `lib/socket.ts`: one shared socket connection, created after login.

**Done when:** Two users open the room, each sees the other's tile go "online", messages appear
on both screens instantly, closing one tab shows that user as offline, refreshing keeps the
chat history.

---

### Phase 4 — Notes + Show Note on Main Screen
**Goal:** Write notes, share them with the group, and put a note on the main screen. Everyone sees
it, and sees the presenter's edits live.

**Build**
- **DB:** `Note`.
- **api:** `notes` module
  - `POST /notes`, `GET /notes/mine`, `GET /groups/:id/notes` (shared ones),
    `GET /notes/:id`, `PATCH /notes/:id` (title/content/`groupId` to share or unshare),
    `DELETE /notes/:id`. Only the owner can edit or delete.
  - Gateway: `stage:show` / `stage:clear` → keep `Map<groupId, Stage>`, emit `stage:changed`;
    include the stage in `room:state` on join.
  - Gateway: `note:live` → only accepted from the person who put the note on stage → emit
    `note:updated` to the others (not saved here; the editor's autosave saves it).
- **web:**
  - `NoteEditor` (Tiptap: headings, bold, lists, code) with autosave (PATCH 1 s after typing stops).
  - `NotesDrawer` in the room: tabs "My notes" / "Group notes", "New note", "Share with group",
    **"Show on main screen"**.
  - `Stage`:
    - type `note` → presenter sees the editable editor, everyone else sees it read-only
    - label "Shared by Rahim", "Stop sharing" button for the presenter
    - on `note:updated` → update the read-only view.

**Done when:** User A writes a note and clicks "Show on main screen"; user B sees it appear in the
center and sees A's typing within a second; A clicks Stop and B's stage goes empty; B joining late
still sees what's on stage.

> Keep it "one presenter edits, others watch" for now. Real multi-person editing (Yjs) is in
> the optional extras at the end — it's much more work and not needed for the core idea.

---

### Phase 5 — Study Materials (Files) + Show File on Main Screen
**Goal:** Upload PDFs / images / docs to the group, view them together on the main screen.

**Build**
- **DB:** `Material`.
- **api:** `materials` module
  - `POST /groups/:id/materials` (multipart, `FileInterceptor` + multer disk storage into
    `uploads/`, file name = `<materialId>.<ext>`). Allowed: pdf, png, jpg, txt, md, docx, pptx.
    Max 20 MB.
  - `GET /groups/:id/materials` → list
  - `GET /materials/:id/file` → stream the file (members only; the web app fetches it with the token)
  - `DELETE /materials/:id` → uploader or owner
  - Gateway: `stage:show` now also accepts type `material`; add `material:page`.
- **web:**
  - `MaterialsDrawer`: drag-and-drop upload with progress, list with icon/size/uploader,
    "Show on main screen", Download, Delete.
  - `Stage` type `material`:
    - PDF → `react-pdf` viewer; the presenter's page changes are sent with `material:page` so
      everyone stays on the same page
    - image → `<img>` fit to the stage
    - txt / md → rendered text
    - docx / pptx → "Download to view" card (preview later if needed).

**Done when:** A uploads a PDF, B sees it in the list right away, A shows it on the main screen,
both see the same page, and when A goes to page 5, B goes to page 5.

---

### Phase 6 — Audio, Video and Screen Sharing (LiveKit)
**Goal:** The companion tiles show live camera video; members can talk; screen share appears on
the main screen.

**Build**
- **api:** `livekit` module — `POST /groups/:id/livekit-token` → member check → token made with
  `livekit-server-sdk` (room name = groupId, identity = userId, name = user name).
  `.env`: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (dev keys from the container).
- **web:** `@livekit/components-react` + `livekit-client`
  - Wrap the room page in `<LiveKitRoom>`.
  - `CompanionTile` shows that member's camera track (falls back to initials when the camera is off).
  - Toolbar mic / camera buttons toggle tracks; muted icon on tiles.
  - "Share screen" → publish a screen track and send `stage:show { type: "screen" }`; `Stage` then
    renders that screen track for everyone. Stopping the share clears the stage.
  - Speaking indicator: highlight the tile border of whoever is talking.

**Done when:** Two users see and hear each other in the tiles, mute works, and a screen share from
one user fills the main screen for the other.

> Why this is Phase 6 and not Phase 3: everything before it works without video, so you get a
> useful app earlier and the hardest dependency comes in last, when the rest is stable.

---

### Phase 7 — Study Agent Integration
**Goal:** The group can bring in the Study Agent, ask it questions, and ask about shared files.
Everyone sees the questions and the streaming answers.

**Build**
- **Your agent:** replace the fake stub with your real LangGraph agent behind the same
  `/chat/stream` contract (section 7).
- **api:** `agent` module
  - `AgentService.askStream(...)`: `fetch(AGENT_URL + "/chat/stream")`, read the SSE body line by
    line, call back for every `token` / `done` / `error`. Timeout of 120 s.
  - Gateway:
    - `agent:toggle` → save `agentEnabled` on the session, emit `agent:status`, add a SYSTEM
      message "Rahim brought the Study Agent".
    - `agent:ask` → refuse if the agent is off or busy → save the question (channel AGENT, role
      USER) → emit `agent:question` → set busy → stream `agent:token` events → save the answer
      (role AGENT) → emit `agent:done` → busy = false. Errors emit `agent:error` and reset busy.
    - Material choice: `materialId` from the request, or else the material on stage, or none.
      NestJS fills in `file_path` from the `Material` row.
  - `GET /groups/:id/messages?channel=AGENT` → agent history for the session.
- **web:** `AgentBar` (AI Agent tab)
  - Agent off → "Bring Study Agent" button.
  - Agent on → message list (questions show who asked; answers render as Markdown with
    `react-markdown`), live-typing answer from `agent:token`, input box.
  - A small "About: thermo_chapter2.pdf ✕" chip when a file is on stage (click ✕ to ask without it),
    and an "Ask about a file" dropdown listing the group's materials.
  - Quick buttons: **Summarize this**, **Quiz us (5 questions)**, **Explain simpler**.
  - "Send agent away" button in the toolbar.

**Done when:** A brings the agent, B asks a general question and both see the answer stream in;
A puts a PDF on stage, asks "summarize this", and the answer is about that PDF; while one answer
is streaming, the Ask box is disabled for everyone; stopping the Python agent shows a friendly
error instead of a crash.

---

### Phase 8 — Polish and Deploy
**Goal:** Make it pleasant and safe enough to share with real friends.

**Build**
- Session timer in the toolbar, "End session" for the owner, session history page on the group
  page (date, length, who joined, agent Q&A).
- Unread badge on the Chat tab, toast when someone joins or leaves.
- Rate limit agent questions per group (e.g. 20 per 10 minutes) and chat spam (`@nestjs/throttler`).
- Loading and empty states everywhere, friendly error toasts, reconnect handling for the socket.
- Owner tools: remove member, regenerate invite code, rename group.
- Responsive layout: on small screens, tiles move into a horizontal strip above the stage.
- **Deploy:** web → Vercel; api + agent → one small VPS or Render (Docker); Postgres → Neon /
  Supabase / Render; files → S3-compatible storage (then the agent gets a download URL instead of a
  disk path); LiveKit → LiveKit Cloud free tier.

**Done when:** You and 3–4 friends can run a full study session on the deployed site.

---

### Optional Extras (after the core is done)
- **Real co-editing of notes** — Tiptap Collaboration + Yjs + a Hocuspocus server; everyone types
  in the same note with live cursors.
- **Whiteboard** on the stage (`tldraw`).
- **Pomodoro timer** shared by the group (start/stop synced over Socket.IO).
- **Private agent question** — answer only goes to the person who asked.
- **Agent session summary** — at the end of a session the agent writes a recap note from the chat
  and agent history and saves it as a group note.
- **Highlights / annotations** on shared PDFs.

---

## 10. Phase Checklist

| # | Phase | Main new pieces | Who |
|---|---|---|---|
| 0 | Setup | docker-compose, NestJS, Next.js, Prisma, fake agent | me |
| 1 | Accounts | User, JWT auth, login/register pages | me |
| 2 | Groups | Group, GroupMember, invite code, dashboard | me |
| 3 | Live room + chat | Layout, Socket.IO gateway, presence, Message | me |
| 4 | Notes on main screen | Note, Tiptap, stage state, live note view | me |
| 5 | Files on main screen | Material, upload, PDF viewer, page sync | me |
| 6 | Audio / video / screen | LiveKit tokens + tiles + screen share | me |
| 7 | Study Agent | Your Python agent + NestJS bridge + AgentBar | **you** (agent) + me (bridge/UI) |
| 8 | Polish + deploy | Timer, history, limits, deploy | me |

---

## 11. Environment Variables

**api/.env**
```
DATABASE_URL=postgresql://study:study@localhost:5432/study
JWT_SECRET=change-me
WEB_URL=http://localhost:3000
UPLOADS_DIR=./uploads
AGENT_URL=http://127.0.0.1:8000
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
```

**web/.env.local**
```
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_LIVEKIT_URL=ws://localhost:7880
```

**agent/.env** (yours)
```
GROQ_API_KEY=...
GOOGLE_API_KEY=...
OPENROUTER_API_KEY=...
```

---

## 12. How We Work Each Phase

1. I build the phase in small steps (backend first, then frontend).
2. I give you the commands to run and the "Done when" test to try.
3. You test it in two browser windows; we fix anything that's off.
4. Commit at the end of each phase: `feat: phase N - <name>`.
5. Then move to the next phase.
