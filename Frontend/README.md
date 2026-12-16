# Quorum Frontend

The Next.js + React frontend of Quorum.

| Page | Address | What it does |
|---|---|---|
| Log in | `/login` | Log in with email and password |
| Register | `/register` | Create an account (you are logged in straight away) |
| Home | `/` | Your groups, each with a link to its Live Room (the full Dashboard comes in Phase 2) |
| Live Room | `/room/<groupId>` | The study room of one group |

What is real so far (Phase 1):

- Log in, Register and Log out talk to the NestJS backend (`api/`).
- The Live Room joins the group's room through Socket.IO, starts the study session, and shows
  the real group name, start time and "X of Y here".
- The **Study agent** tab talks to the Python agent in `agent/` (through the temporary
  `/api/agent` route, until Phase 5).
- The member tiles, the note on the main screen and the group chat still show example data
  (Phases 3 and 4).

## Run it

1. Start the database (Docker) and the backend:

```powershell
cd D:\Quorum
docker compose up -d postgres
cd api
npm install
npm run start:dev
```

2. Start the Study Agent (in another terminal):

```powershell
cd D:\Quorum\agent
.\venv\Scripts\Activate.ps1
python main.py
```

3. Start the frontend (in another terminal):

```powershell
cd D:\Quorum\Frontend
npm install
npm run dev
```

4. Open http://localhost:3000

The addresses can be changed in `Frontend\.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:4000
AGENT_URL=http://127.0.0.1:8000
```

## Files

| File | Job |
|---|---|
| `app/page.tsx` | Home page: shows `MyGroups` |
| `app/login/page.tsx` | Log in page |
| `app/register/page.tsx` | Register page |
| `app/room/[groupId]/page.tsx` | One group's Live Room |
| `app/layout.tsx` | Wraps every page, sets the font |
| `app/globals.css` | The colors and basic styles |
| `app/api/agent/route.ts` | Temporary: sends a question to the Python agent and streams the answer back |
| `components/auth/AuthLayout.tsx` | The frame of the Log in and Register pages |
| `components/auth/LoginForm.tsx` | The Log in form |
| `components/auth/RegisterForm.tsx` | The Register form |
| `components/auth/auth.css` | Styles for Log in, Register and Home |
| `components/home/MyGroups.tsx` | Home: your groups and Log out |
| `components/room/LiveRoom.tsx` | Puts the whole room together, joins the room through the socket |
| `components/room/TopBar.tsx` | Group name, start time, mic/camera, Share screen, Notes, Files, Study agent, Invite, Leave |
| `components/room/MemberTile.tsx` | One member's tile: initials, camera dot, name, mic badge |
| `components/room/MainScreen.tsx` | The shared note in the middle, with Stop sharing |
| `components/room/AgentPanel.tsx` | The bottom panel with the two tabs |
| `components/room/AgentChat.tsx` | The Study agent tab |
| `components/room/GroupChat.tsx` | The Group chat tab |
| `components/room/ChatBubble.tsx` | One chat message |
| `components/room/QuickButtons.tsx` | Summarize this / Quiz us / Explain simpler |
| `components/room/room.css` | All the Live Room styles |
| `components/Icons.tsx` | The small line icons |
| `lib/api.ts` | `apiRequest()`: calls the backend and adds the login token |
| `lib/auth.ts` | `saveLogin()`, `getToken()`, `getUser()`, `logout()` |
| `lib/socket.ts` | `getSocket()`: the one live connection to the backend |
| `lib/agent.ts` | `askAgent()`: calls `/api/agent` and reads the event stream |
| `lib/roomData.ts` | Example members for the tiles (until Phase 3) |
| `lib/materials.ts` | The sample files from `agent/samples` |
| `lib/time.ts` | `currentTime()` and `formatTime()` for times |
