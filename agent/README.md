# Quorum Study Agent

The AI helper students can bring into a live study session. It answers questions, reads the
files the group shared (PDF, TXT, MD), summarizes them, makes quizzes, and streams the answer
word by word.

It is a small FastAPI service. Only the backend (NestJS, or the Next.js route in `Frontend/`)
talks to it. The browser never calls it directly.

## Run it

```powershell
cd D:\Quorum\agent
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `agent\.env`:

```
GOOGLE_API_KEY=...
GROQ_API_KEY=...
OPENROUTER_API_KEY=...
```

Start the server (http://127.0.0.1:8000):

```powershell
python main.py
```

Other ways to test:

```powershell
python agent.py groq samples\newtons_laws.pdf   # chat in the terminal with a file attached
python test_tools.py groq                         # check every tool
```

## Files

| File | Job |
|---|---|
| `main.py` | FastAPI routes and the event stream |
| `agent.py` | System prompt, `build_agent()`, terminal chat |
| `tools.py` | Reading files, RAG, summaries, quizzes and the agent's tools |
| `store.py` | Loaded files in memory, group check, FAISS index folders |
| `schemas.py` | `MaterialSummary` and `Quiz` for structured output |
| `llm.py` | `get_llm(provider)` and `get_embeddings()` |
| `prompts/` | Summary and quiz prompt templates |
| `samples/` | Two small files to test with |

## API

### `GET /health`

```json
{ "status": "ok" }
```

### `POST /chat/stream`

Request:

```json
{
  "thread_id": "the study session id",
  "group_id": "the group id",
  "user_name": "Nadia",
  "message": "Summarize this material.",
  "provider": "groq",
  "materials": [
    {
      "material_id": "8f3a...",
      "file_name": "thermo_chapter2.pdf",
      "file_path": "D:\\Quorum\\api\\uploads\\8f3a....pdf",
      "mime_type": "application/pdf"
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `thread_id` | Same id = same memory. Use one id per study session. |
| `group_id` | A group can only read its own files. |
| `user_name` | Who is asking. |
| `message` | The question or the quick-button text. |
| `provider` | `gemini`, `groq` or `openrouter`. |
| `materials` | The files this question is about (at most 3). Empty list for a normal question. The agent reads them from `file_path`, so the file must be on the same machine. |

Quick-button messages:

| Button | Message |
|---|---|
| Summarize this | `Summarize this material.` |
| Quiz us | `Make a 5-question quiz on this material.` |
| Explain simpler | `Explain your last answer in simpler words, with an everyday example.` |

Response: `text/event-stream`, one `data: {...}` line per event.

| Event | Data | When |
|---|---|---|
| `start` | `thread_id` | First event |
| `tool_call` | `name`, `args` | The agent uses a tool (show "Study agent is writing…") |
| `tool_result` | `name`, `preview` | The tool finished |
| `token` | `content` | A piece of the answer. Send it to the room right away. |
| `final` | `answer`, `tool_steps` | The full answer. Save this one. |
| `error` | `message` | Something failed. Show the message as it is. |
| `done` | `answer`, `tool_steps` | Always the last event. Has the same answer as `final` (empty after an error). |

Example:

```
data: {"type": "start", "thread_id": "s1"}
data: {"type": "tool_call", "name": "make_quiz", "args": {"material_id": "m2", "count": 5}}
data: {"type": "tool_result", "name": "make_quiz", "preview": "### Quiz: Entropy basics ..."}
data: {"type": "token", "content": "Here is "}
data: {"type": "token", "content": "a quiz..."}
data: {"type": "final", "answer": "Here is a quiz...", "tool_steps": ["make_quiz"]}
data: {"type": "done", "answer": "Here is a quiz...", "tool_steps": ["make_quiz"]}
```

Errors before the stream starts come back as HTTP 400 or 500 with `{"detail": "..."}`
(empty message, unknown provider, more than 3 files, missing API key).

## Tools the agent can use

| Tool | What it does |
|---|---|
| `list_materials` | Lists the group's shared files |
| `read_material` | Reads a file and shows how it starts |
| `ask_material` | Answers a question from one file only (FAISS RAG) |
| `summarize_material` | Structured summary of a file |
| `make_quiz` | Multiple-choice quiz, answers at the end |
