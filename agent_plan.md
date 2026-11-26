# Quorum – Study Agent Plan

The Study Agent is the AI helper a group can bring into a live study session. Anyone in the group
can ask it a question, and everyone sees the answer stream in. It can also answer from the
**study materials** the group shared (PDFs, notes), summarize them, and make quizzes.

This part is yours. It is a **Python FastAPI** service built the same way as your
`research_agent` (`D:\NLP\LangChain_Models\research_agent`): same file layout, same LLM
providers, same `store.py` caching, same FAISS RAG, same `@tool` + `create_agent` setup, same SSE
streaming with `make_event()`.

NestJS (the Quorum backend) is the only thing that talks to the agent. The browser never calls it
directly. So the agent does not need login, groups or a database of its own. It just answers
requests.

We build it in phases. Every phase ends with something you can run and test from the terminal.

---

## 1. What the agent must do

| # | Feature | Example in the room |
|---|---|---|
| 1 | Answer general study questions | "Explain entropy like I'm 15" |
| 2 | Remember the session | "Give another example" (knows what "another" refers to) |
| 3 | Know who is asking | Several students share one session, so the agent can say "Nadia, …" |
| 4 | Answer from a shared file | "What does chapter 2 say about heat engines?" + `thermo.pdf` |
| 5 | Summarize a file | The **Summarize this** quick button |
| 6 | Make a quiz | The **Quiz us** quick button |
| 7 | Explain simpler | The **Explain simpler** quick button (normal chat, no tool needed) |
| 8 | Stream the answer | Words appear live for everyone, like in your research agent |
| 9 | Friendly errors | Rate limit or broken file → a clear message, never a crash |

Not in scope (for now): web search, images, voice, writing to the Quorum database.

---

## 2. Folder structure

The agent lives inside the Quorum project, next to `web/` and `api/`:

```
D:\Quorum\agent\
├── .env                  # API keys (never commit)
├── .gitignore
├── requirements.txt
├── README.md             # how to run + the API contract
├── main.py               # FastAPI app: /health, /chat/stream
├── agent.py              # SYSTEM_PROMPT, build_agent(), ask_agent(), terminal test loop
├── llm.py                # get_llm(provider), get_embeddings()  (copy from research_agent)
├── tools.py              # material loading, RAG, summary, quiz, build_tools()
├── store.py              # in-memory materials dict + cache paths
├── schemas.py            # Pydantic schemas: MaterialSummary, Quiz
├── prompts\              # longer prompt templates (like research_agent/prompts)
├── test_tools.py         # quick checks for each tool, like research_agent/test_tools.py
├── cache\
│   ├── text\             # extracted text per material (<material_id>.txt)
│   └── indexes\          # FAISS index per material (<material_id>/)
└── chat_history.db       # LangGraph SqliteSaver memory (one thread per study session)
```

Same split of jobs as `research_agent`:

| File | Job | research_agent file it copies from |
|---|---|---|
| `llm.py` | Pick the LLM provider, embeddings | `llm.py` (copy almost as is) |
| `store.py` | Remember loaded materials, file paths | `store.py` (papers → materials) |
| `schemas.py` | Structured outputs for the LLM | `schemas.py` |
| `tools.py` | The real work + `build_tools()` | `tools.py` |
| `agent.py` | System prompt + `create_agent` | `agent.py` |
| `main.py` | FastAPI routes + SSE streaming | `main.py` |

---

## 3. How a request flows

```
Student types "Summarize this" in the room
        │
        ▼
NestJS  ── checks the student is in the group, finds the file on the main screen
        │  POST http://127.0.0.1:8000/chat/stream
        ▼
main.py ── check_chat_request()  → clean message, check provider
        │  register_materials()  → store.upsert(material_id, meta=...) for each file
        │  make_message()        → "[Shared materials: m-8f3a - thermo.pdf]\n[Nadia]: Summarize this"
        │  build_agent(provider, group_id, memory)
        ▼
agent.stream(..., thread_id = session id)
        │  model decides → tool call summarize_material("m-8f3a")
        │  tools.py loads text (cache/text) → LLM with MaterialSummary schema → markdown
        ▼
main.py ── yields SSE events: start → tool_call → tool_result → token… → final → done
        │
        ▼
NestJS  ── forwards every token to the room over Socket.IO, saves the final answer
```

---

## 4. Request (what NestJS sends)

`POST /chat/stream`

```json
{
  "thread_id": "5b1d...-study-session-id",
  "group_id": "a91c...-group-id",
  "user_name": "Nadia",
  "message": "Summarize this",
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
| `thread_id` | The study session id. Same id = same memory. A new session starts fresh. |
| `group_id` | Used so a group's tools can only see that group's materials. |
| `user_name` | Who asked. Goes in front of the message: `[Nadia]: ...` |
| `message` | The question, or the quick-button text. |
| `provider` | `gemini`, `groq` or `openrouter` (same `PROVIDERS` list as research_agent). |
| `materials` | Files this question is about. Empty list for a normal question. |

The quick buttons are just messages, so the agent needs no special endpoint for them:

| Button | Message NestJS sends |
|---|---|
| Summarize this | `Summarize this material.` |
| Quiz us | `Make a 5-question quiz on this material.` |
| Explain simpler | `Explain your last answer in simpler words, with an everyday example.` |

---

## 5. Response (SSE events back to NestJS)

`text/event-stream`, one `data: {...}` line per event, made by `make_event(event_type, data)`
exactly like `research_agent/main.py`.

| Event | Data | When |
|---|---|---|
| `start` | `{"thread_id"}` | First thing sent |
| `tool_call` | `{"name", "args"}` | The model calls a tool |
| `tool_result` | `{"name", "preview"}` | A tool finished (first 300 chars) |
| `token` | `{"content"}` | A piece of the final answer (streams live to the room) |
| `final` | `{"answer", "tool_steps"}` | The full answer (NestJS saves this one) |
| `error` | `{"message"}` | Something failed. The message is shown to the students as is. |
| `done` | `{}` | Always the last event, even after an error |

Example:
```
data: {"type": "start", "thread_id": "5b1d..."}
data: {"type": "tool_call", "name": "summarize_material", "args": {"material_id": "8f3a..."}}
data: {"type": "tool_result", "name": "summarize_material", "preview": "## thermo_chapter2.pdf ..."}
data: {"type": "token", "content": "Here is a summary "}
data: {"type": "token", "content": "of chapter 2..."}
data: {"type": "final", "answer": "Here is a summary of chapter 2...", "tool_steps": ["summarize_material"]}
data: {"type": "done"}
```

Plus `GET /health` → `{"status": "ok"}` so NestJS can check the agent is running.

---

## 6. File by file

### `llm.py`
Copy `research_agent/llm.py` almost as is:
- `LLMError`, `PROVIDERS = ["gemini", "groq", "openrouter"]`, `DEFAULT_PROVIDER`
- `check_api_key(key_name)`
- `get_llm(provider, temperature=0, max_tokens=None)`
- `get_embeddings()`

One change worth making: give study answers a little warmth, so pass `temperature=0.3` from
`build_agent()`. Keep `0` for summaries and quizzes, where the answer must stay close to the file.

### `store.py`
Same idea as your papers store, keyed by `material_id`:

```
Step 1: Paths          -> BASE_DIR, CACHE_DIR, TEXT_DIR, INDEX_DIR (mkdir exist_ok)
Step 2: Materials dict -> materials = {}, materials_lock, get(), upsert(), remove()
Step 3: File paths     -> text_path(material_id), index_path(material_id)
Step 4: Group check    -> belongs_to_group(material_id, group_id)
```

Each entry:
```python
{
    "meta": {"material_id", "file_name", "file_path", "mime_type", "group_id"},
    "text": None,        # extracted text, filled the first time a tool needs it
    "pages": 0,
    "retriever": None,   # FAISS retriever, filled the first time ask_material runs
    "summary": None,     # MaterialSummary, so "summarize" twice is free the 2nd time
}
```

`belongs_to_group()` is the safety check: every tool calls it, so one group can never read
another group's file, even if the model invents an id.

### `schemas.py`
Two Pydantic schemas, each with a docstring and `Field(description=...)` (the LLM reads them, like
`PaperSummary`):

```
MaterialSummary   -> title, main_topic, key_points (list), key_terms (list of "term: meaning"),
                     formulas (list, may be empty), one_line_takeaway
QuizQuestion      -> question, options (4), answer (the correct option), explanation
Quiz              -> topic, questions: list[QuizQuestion]
```

### `tools.py`

```
Step 1: Error helpers     -> is_rate_limit(), is_daily_limit(), friendly_error()  (copy)
Step 2: Load material     -> read_pdf_text(), read_plain_text(), load_material_text(material_id)
                             (cache text in cache/text/<id>.txt, like load_paper_text)
Step 3: Cut long text     -> cut_text_for_provider(text, provider)  (copy: groq needs shorter text)
Step 4: Ask (RAG)         -> build_vectorstore(), load_or_build_vectorstore(), get_retriever(),
                             format_docs(), ask(material_id, question, provider)   (copy + rename)
Step 5: Summary           -> summarize(material_id, provider), summary_to_markdown()
Step 6: Quiz              -> make_quiz(material_id, provider, count, difficulty), quiz_to_markdown()
Step 7: The agent's tools -> build_tools(provider, group_id)
```

Supported files in v1: `.pdf` (PyPDFLoader), `.txt` and `.md` (read as text). Anything else
returns: `ERROR: Quorum's agent can't read .docx files yet. Ask the group to share a PDF.`

The agent's tools (made inside `build_tools`, so they know `provider` and `group_id`):

| Tool | Args | Returns |
|---|---|---|
| `list_materials` | – | The files shared with this question: `[id] name (pages)` |
| `read_material` | `material_id` | Page count + the first ~1500 characters, so the model knows what the file is about |
| `ask_material` | `material_id`, `question` | An answer from the file only (RAG), or "I can't find that in the file." |
| `summarize_material` | `material_id`, `length` (`Short`/`Medium`) | A markdown summary |
| `make_quiz` | `material_id`, `count` (1–10), `difficulty` (`easy`/`medium`/`hard`) | A markdown quiz with the answers at the end |

Each tool:
1. checks `store.belongs_to_group(material_id, group_id)` → if not, returns an `ERROR: ...` string
2. runs the work inside `try / except Exception as error`
3. returns `friendly_error("summarizing the material", error)` on failure, never raises

Example tool (same style as `search_arxiv`):
```python
@tool
def ask_material(material_id: str, question: str) -> str:
    """Answer a question using ONLY one shared study material.

    Args:
        material_id: the material id from the [Shared materials: ...] line.
        question: the student's question, rewritten to stand on its own.
    """
```

### `agent.py`

```
SYSTEM_PROMPT   (below)
build_agent(provider, group_id, memory)   -> create_agent(model, tools, system_prompt, checkpointer)
print_tool_steps(messages)                -> copy
ask_agent(agent, message, thread_id)      -> invoke + return the last AI text (for the terminal)
if __name__ == "__main__": a terminal chat loop with a fake material, like research_agent
```

Why build the agent per request (not one per provider like research_agent): the tools need the
`group_id`. `create_agent` makes no network calls, so building it per request costs nothing. The
memory (`SqliteSaver`) is created once in `main.py` and shared.

Draft system prompt:
```
You are the Study Agent in Quorum, a live study room for a small group of students.

Who is talking:
- Several students share this chat. Each message starts with the name, e.g. "[Nadia]: ...".
- Answer the person who asked, by name when it feels natural. Everyone in the room reads your answer.

Shared materials:
- When a message starts with [Shared materials: ...], those files are about the question.
- Use ask_material for a specific question about a file.
- Use summarize_material when they ask for a summary, and make_quiz when they ask for a quiz.
- Use read_material first if you don't know what a file is about.
- Never invent what a file says. Only use what the tools returned.
- If a tool returns an ERROR, tell the students what went wrong in one short sentence.

How to answer:
- Explain like a friendly classmate who is good at the subject: short, clear, with an example.
- Use markdown: short paragraphs, bullet points, formulas in plain text (F = m × a).
- For questions without a file, answer from your own knowledge, and say when you are not sure.
- Keep answers under about 200 words unless they ask for more detail.
```

### `main.py`

```
Step 1: Shared memory      -> conn = sqlite3.connect("chat_history.db"), memory = SqliteSaver(conn)
Step 2: Request shapes     -> MaterialInfo, ChatRequest (Pydantic, like research_agent)
Step 3: Helper functions   -> check_chat_request(), register_materials(), make_material_line(),
                              make_message(), get_tool_steps(), friendly_agent_error(), make_event()
Step 4: Streaming          -> stream_agent_events(agent, message, thread_id)
Step 5: Routes             -> GET /health, POST /chat/stream
```

Streaming change from research_agent: research_agent uses `stream_mode="updates"`, which only gives
the whole answer at the end. For live tokens use both modes:

```python
for mode, chunk in agent.stream(user_message, config=config, stream_mode=["updates", "messages"]):
    if mode == "messages":
        message_chunk, metadata = chunk
        # forward only the main model's text, not tokens from LLM calls inside tools
        if metadata.get("langgraph_node") == "model" and message_chunk.text and not message_chunk.tool_call_chunks:
            yield make_event("token", {"content": message_chunk.text})
    elif mode == "updates":
        # same tool_call / tool_result / final logic as research_agent
```

Gotcha: `summarize_material` and `make_quiz` call the LLM inside the tool, and those calls would
also show up as `messages` tokens. The `langgraph_node == "model"` check keeps them out of the room.
Print `metadata` once while building this to confirm the node name in your LangChain version.

---

## 7. The phases

Each phase has a goal, what to build, and a "Done when" test. Phases 1–3 need nothing from the
rest of Quorum.

### Phase 0 — Setup
**Goal:** The agent folder runs and answers `/health`.

- Create `D:\Quorum\agent\`, then `python -m venv venv`, and activate it.
- `requirements.txt`: `langchain langchain-core langchain-community langchain-text-splitters
  langchain-google-genai langchain-groq langchain-openai langgraph langgraph-checkpoint-sqlite
  python-dotenv pydantic pypdf faiss-cpu fastapi uvicorn`
- `.env` with `GOOGLE_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`.
- `.gitignore`: `venv/ .env cache/ chat_history.db* __pycache__/`
- `main.py` = the fake agent from `plan.md` section 7, so NestJS work can start now.

**Done when:** `python main.py` runs, `http://127.0.0.1:8000/health` shows `{"status": "ok"}`, and
the fake `/chat/stream` streams words back.

### Phase 1 — Chat with memory (no tools yet)
**Goal:** A real LLM answers and remembers the session.

- `llm.py` copied from research_agent.
- `agent.py`: `SYSTEM_PROMPT`, `build_agent()` with `tools=[]` for now, the terminal loop.
- `main.py`: replace the fake stream with `stream_agent_events()` and SqliteSaver memory,
  `make_message()` adds `[user_name]: ` in front.

**Done when (terminal):**
1. `[Nadia]: What is entropy?` → a clear answer.
2. `[Arif]: Give another example` → it gives another example of entropy (memory works).
3. A new `thread_id` → it doesn't remember (sessions are separate).
4. Wrong provider name → a friendly 400 error, not a crash.

### Phase 2 — Load shared materials
**Goal:** The agent can see and read the files sent with a question.

- `store.py` (all 4 steps).
- `tools.py` Steps 1–3 + tools `list_materials`, `read_material`.
- `main.py`: `register_materials()` and the `[Shared materials: ...]` line.
- `test_tools.py`: load a sample PDF, print page count and the first 300 characters.

**Done when:** with a PDF attached, "What is this file about?" → the agent calls `read_material`
and describes it correctly. A material id from another `group_id` → `ERROR`, not its content.

### Phase 3 — Ask questions about a file (RAG)
**Goal:** Specific questions get answered from the file, not from memory.

- `tools.py` Step 4 (copy the FAISS code: batches, rate-limit waits, index saved in
  `cache/indexes/<material_id>`).
- Tool `ask_material`.

**Done when:** "What does the file say about X?" uses `ask_material` and quotes facts from the PDF.
A question the file doesn't cover → "I can't find that in the file." Asking again after restarting
the server loads the saved index (watch the log: "Loading saved FAISS index").

### Phase 4 — Summaries and quizzes
**Goal:** The quick buttons work.

- `schemas.py`: `MaterialSummary`, `QuizQuestion`, `Quiz`.
- `prompts/material_summary.txt`, `prompts/quiz.txt`.
- `tools.py` Steps 5–6 with `llm.with_structured_output(Schema)` + `..._to_markdown()`.
- Tools `summarize_material`, `make_quiz`. Cache the summary in the store.

**Done when:** "Summarize this material." → a tidy markdown summary (title, key points, key terms,
takeaway). "Make a 5-question quiz on this material." → 5 questions with 4 options each, answers
and explanations at the end. "Explain your last answer in simpler words" → simpler text, no tool.

### Phase 5 — Live streaming and error polish
**Goal:** The answer streams word by word, and nothing ever crashes the stream.

- `stream_mode=["updates", "messages"]` with the `langgraph_node` filter (section 6).
- `final` includes `tool_steps` (copy `get_tool_steps()`).
- `friendly_agent_error()` covers: daily limit, rate limit, bad tool call ("type 'continue'"),
  missing API key, file not found, unsupported file type.
- Limits: max 20 MB file, max 10 quiz questions, max 3 materials per question.

**Done when:** `curl -N` on `/chat/stream` shows `token` events arriving one by one. Unplugging the
internet or using a wrong key gives an `error` event followed by `done`. Two questions sent at the
same time to two different sessions both work.

### Phase 6 — Plug into Quorum
**Goal:** Students use the agent from the live room. This is Quorum's main Phase 7.

- Start the agent on `127.0.0.1:8000`. NestJS uses `AGENT_URL=http://127.0.0.1:8000`.
- NestJS sends `file_path` values from `api/uploads`, which the agent can read directly because
  both run on the same machine.
- `README.md`: how to run the agent, the request/response contract (sections 4–5), the providers.

**Done when:** in the room, one student brings in the agent, another asks a question, and both see
the answer stream in. With a PDF on the main screen, **Summarize this** and **Quiz us** work.

### Optional — later
- `.docx` and `.pptx` support (`python-docx`, `python-pptx`).
- Images and scanned PDFs through Gemini's vision input.
- `make_flashcards` tool.
- `POST /sessions/recap`: at the end of a session, turn the chat history into a recap note the
  group can save.
- Web search tool for questions outside the materials.
- Swap `SqliteSaver` for `langgraph-checkpoint-postgres` so memory lives in Quorum's PostgreSQL.

---

## 8. Testing without the Quorum app

You don't need NestJS or the frontend to build Phases 0–5:

1. **Terminal loop**: `python agent.py`. Type messages as `[Nadia]: ...`, see tool steps printed
   (like research_agent).
2. **test_tools.py**: call each tool function directly with a sample PDF in a `samples/` folder.
3. **curl** against the running server:

```powershell
curl.exe -N -X POST http://127.0.0.1:8000/chat/stream -H "Content-Type: application/json" -d '{\"thread_id\":\"test-1\",\"group_id\":\"g1\",\"user_name\":\"Nadia\",\"message\":\"Summarize this material.\",\"provider\":\"groq\",\"materials\":[{\"material_id\":\"m1\",\"file_name\":\"sample.pdf\",\"file_path\":\"D:\\\\Quorum\\\\agent\\\\samples\\\\sample.pdf\",\"mime_type\":\"application/pdf\"}]}'
```

---

## 9. Code style (same as your projects)

From `yt_rag/rag_pipeline.py` and `research_agent/`:
- Imports: standard library, then third-party, then local modules. `from dotenv import load_dotenv`
  goes last among the third-party imports.
- `load_dotenv()` at the top of `llm.py`.
- A custom error class per module that needs one (`LLMError`), and `check_api_key()` with the
  friendly "X is missing. Add it to your .env file." message.
- `# ----` section dividers titled `Step N: ...`.
- Plain public names, no `_private` helpers, no `global`.
- Assign the value, then return it. `except Exception as error:` and `raise ... from error`.
- Tools return error **strings** (`ERROR while ...`) instead of raising, so the model can explain
  the problem.
- No extra comments or docstrings, except `@tool` docstrings and Pydantic schema docstrings
  (the LLM reads those).
- `logging.getLogger(__name__)` for server logs, `print` only in the terminal test loop.

---

## 10. Checklist

| Phase | Builds | Test |
|---|---|---|
| 0 | Folder, venv, fake `main.py` | `/health` ok, fake stream works |
| 1 | `llm.py`, `agent.py`, real stream, memory | Remembers within a session, forgets across sessions |
| 2 | `store.py`, loading, `list_materials`, `read_material` | Describes a PDF, blocks other groups' files |
| 3 | FAISS RAG, `ask_material` | Answers from the PDF, saved index reloads |
| 4 | `schemas.py`, `summarize_material`, `make_quiz` | Quick buttons give clean markdown |
| 5 | Token streaming, error polish, limits | `curl -N` shows live tokens, errors end with `done` |
| 6 | Hook into NestJS, README | Works in the live room |
