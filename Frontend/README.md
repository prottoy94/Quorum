# Quorum Frontend

The Next.js + React frontend of Quorum.

| Page | Address | What it does |
|---|---|---|
| Log in | `/login` | Log in with email and password |
| Register | `/register` | Create an account (you are logged in straight away) |
| Dashboard | `/` | Your groups, Join with an invite code, New group |
| Group Home | `/groups/<groupId>` | Join live session, notes, files, invite code, members (remove / leave) |
| Live Room | `/room/<groupId>` | The study room of one group |

What is real so far (Phases 1 to 5):

- Log in, Register and Log out talk to the NestJS backend (`api/`).
- Dashboard: create a group, join one with its code, see all your groups.
- Group Home: the invite code with Copy, the members (the owner can remove members, everyone
  can leave), and the group's shared notes and files.
- The Live Room joins the group's room through Socket.IO, starts the study session, and shows
  the real group name, start time and "X of Y here". Leave goes back to the Group Home.
- The **Study agent** tab is shared by the whole room and goes through the backend socket: anyone
  can bring the agent in or send it away, everyone sees every question and the answer as it is
  written, and only one question is answered at a time (Ask is disabled for everyone meanwhile).
  If a file is on the main screen, the question is about that file, unless you remove its tag.
- The member tiles show the other members of the group: bright when they are in the room,
  faded with "away" when they are not, and "Empty seat" when the group has fewer than 5 members.
- The **Group chat** tab loads the old messages, sends new ones through the socket, and shows
  everyone's messages live. While you are on the Study agent tab it counts "N new".
- **Notes** (top bar): create a note for the group and put it on the main screen. The presenter
  types on the main screen and everyone sees the text live; it saves itself 1 second after typing stops.
- **Files** (top bar): upload a file (pdf, png, jpg, txt, md, docx, pptx, up to 20 MB) and put it on the
  main screen. PDFs show one page at a time: the presenter turns the pages and everyone follows.
- **Stop sharing**: the presenter or the group owner can clear the main screen.

## Run it

1. Start the database (Docker) and the backend:

```powershell
cd D:\Quorum
docker compose up -d postgres
cd api
npm install
npm run start:dev
```

2. Start the Study Agent (in another terminal). The backend talks to it, not the frontend:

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

The backend address can be changed in `Frontend\.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Files

| File | Job |
|---|---|
| `app/page.tsx` | Home page: shows the Dashboard |
| `app/groups/[groupId]/page.tsx` | One group's Group Home |
| `app/login/page.tsx` | Log in page |
| `app/register/page.tsx` | Register page |
| `app/room/[groupId]/page.tsx` | One group's Live Room |
| `app/layout.tsx` | Wraps every page, sets the font |
| `app/globals.css` | The colors and basic styles |
| `components/auth/AuthLayout.tsx` | The frame of the Log in and Register pages |
| `components/auth/LoginForm.tsx` | The Log in form |
| `components/auth/RegisterForm.tsx` | The Register form |
| `components/auth/auth.css` | Styles for Log in and Register |
| `components/AppTopBar.tsx` | The top bar of the Dashboard and Group Home: logo, My groups, your name, Log out |
| `components/app-page.css` | Styles shared by the Dashboard and Group Home (top bar, buttons, boxes, form fields) |
| `components/dashboard/Dashboard.tsx` | The Dashboard page |
| `components/dashboard/GroupCard.tsx` | One group card |
| `components/dashboard/JoinGroupForm.tsx` | Join a group with a 6-letter invite code |
| `components/dashboard/CreateGroupForm.tsx` | Make a new group |
| `components/dashboard/dashboard.css` | Dashboard styles |
| `components/group/GroupHome.tsx` | The Group Home page: loads the group, notes and files; remove and leave |
| `components/group/InviteCard.tsx` | The invite code with a Copy button |
| `components/group/MemberList.tsx` | The members, with Remove (owner only) and Leave group |
| `components/group/NotesList.tsx` | The group's shared notes |
| `components/group/FilesList.tsx` | The group's files |
| `components/group/group.css` | Group Home styles |
| `components/room/LiveRoom.tsx` | Puts the whole room together, joins the room through the socket |
| `components/room/TopBar.tsx` | Group name, start time, mic/camera, Share screen, Notes, Files, Study agent, Invite, Leave |
| `components/room/MemberTile.tsx` | One member's tile: in the room, away, or an empty seat |
| `components/room/MainScreen.tsx` | The screen in the middle: decides to show a note, a file or nothing |
| `components/room/ScreenHeader.tsx` | The main screen's top line: what is shown, who shows it, Stop sharing |
| `components/room/NoteScreen.tsx` | A note on the main screen: the presenter types, everyone sees it live |
| `components/room/FileScreen.tsx` | A file on the main screen: PDF pages, image, text, or a Download link |
| `components/room/PdfViewer.tsx` | One page of a PDF (react-pdf) |
| `components/room/Drawer.tsx` | The panel that opens on the right for Notes and Files |
| `components/room/NotesDrawer.tsx` | The group's notes: create one, show one on the main screen |
| `components/room/FilesDrawer.tsx` | The group's files: upload one, show one on the main screen |
| `components/room/AgentPanel.tsx` | The bottom panel with the two tabs and the "N new" count |
| `components/room/AgentChat.tsx` | The Study agent tab: the shared conversation, `agent:ask` and the live answer |
| `components/room/GroupChat.tsx` | The Group chat tab: old messages, `chat:send` and `chat:new` |
| `components/room/ChatBubble.tsx` | One chat message (a member, you, the agent, or a grey system line) |
| `components/room/QuickButtons.tsx` | Summarize this / Quiz us / Explain simpler |
| `components/room/room.css` | All the Live Room styles |
| `components/Icons.tsx` | The small line icons |
| `lib/api.ts` | `apiRequest()`, `uploadFile()`, `downloadFile()`: talk to the backend with the login token |
| `lib/auth.ts` | `saveLogin()`, `getToken()`, `getUser()`, `logout()` |
| `lib/socket.ts` | `getSocket()`: the one live connection to the backend |
| `lib/notes.ts` | `textToDocument()`, `documentToText()`: a note's text <-> how the backend stores it |
| `lib/files.ts` | Allowed file types, the 20 MB limit, `formatFileSize()`, `fileType()`, `fileKind()` |
| `lib/names.ts` | `makeInitials()`: "Nadia Islam" -> "NI" |
| `lib/time.ts` | `currentTime()`, `formatTime()` and `formatDate()` |
| `lib/types.ts` | The shapes of the data the backend sends (groups, members, room members, chat messages, notes, files, the main screen) |
