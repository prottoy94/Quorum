# Quorum Frontend

The Next.js + React frontend of Quorum. For now it has one page: a test panel for the
Study Agent, styled like the Live Room's agent bar.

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
| `app/page.tsx` | The home page: top bar + Study Agent panel |
| `app/layout.tsx` | Wraps every page, sets the font |
| `app/globals.css` | All the styles |
| `app/api/agent/route.ts` | Sends the question to the Python agent and streams the answer back |
| `components/StudyAgent.tsx` | The chat: settings, files, messages, Ask box |
| `components/ChatMessage.tsx` | One message bubble |
| `components/MaterialPicker.tsx` | Tick which files go with the question |
| `components/QuickButtons.tsx` | Summarize this / Quiz us / Explain simpler |
| `lib/agent.ts` | `askAgent()`: calls `/api/agent` and reads the event stream |
| `lib/materials.ts` | The sample files from `agent/samples` |
