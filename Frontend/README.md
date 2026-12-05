# Quorum Frontend

The Next.js + React frontend of Quorum. For now it has one page: the **Live Room**.

- The **Study agent** tab works for real: it talks to the Python agent in `agent/`.
- The video tiles, the note on the main screen and the group chat show example data
  until the backend is ready.

## Run it

1. Start the Study Agent (in another terminal):

```powershell
cd D:\Quorum\agent
.\venv\Scripts\Activate.ps1
python main.py
```

2. Start the frontend:

```powershell
cd D:\Quorum\Frontend
npm install
npm run dev
```

3. Open http://localhost:3000

The agent's address can be changed in `Frontend\.env.local`:

```
AGENT_URL=http://127.0.0.1:8000
```

## Files

| File | Job |
|---|---|
| `app/page.tsx` | The home page, shows the Live Room |
| `app/layout.tsx` | Wraps every page, sets the font |
| `app/globals.css` | The colors and basic styles |
| `app/api/agent/route.ts` | Sends a question to the Python agent and streams the answer back |
| `components/room/LiveRoom.tsx` | Puts the whole room together |
| `components/room/TopBar.tsx` | Group name, live time, mic/camera, Share screen, Notes, Files, Study agent, Invite, Leave |
| `components/room/MemberTile.tsx` | One member's tile: initials, camera dot, name, mic badge |
| `components/room/MainScreen.tsx` | The shared note in the middle, with Stop sharing |
| `components/room/AgentPanel.tsx` | The bottom panel with the two tabs |
| `components/room/AgentChat.tsx` | The Study agent tab: asks the agent and shows the answer as it streams in |
| `components/room/GroupChat.tsx` | The Group chat tab |
| `components/room/ChatBubble.tsx` | One chat message |
| `components/room/QuickButtons.tsx` | Summarize this / Quiz us / Explain simpler |
| `components/room/room.css` | All the Live Room styles |
| `components/Icons.tsx` | The small line icons |
| `lib/agent.ts` | `askAgent()`: calls `/api/agent` and reads the event stream |
| `lib/roomData.ts` | Example data: the group and its members |
| `lib/materials.ts` | The sample files from `agent/samples` |
| `lib/time.ts` | `currentTime()` for message times |
