import json
import logging
import sqlite3
import uuid

import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from langgraph.checkpoint.sqlite import SqliteSaver
from pydantic import BaseModel

import store
from agent import build_agent, make_message
from llm import DEFAULT_PROVIDER, PROVIDERS, LLMError
from tools import is_rate_limit, is_daily_limit, register_material, make_material_line

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

DB_PATH = store.BASE_DIR / "chat_history.db"

MAX_MATERIALS = 3

app = FastAPI(title="Quorum Study Agent")


# ---------------------------------------------------------------------------
# Step 1: Shared SQLite memory (one thread per study session)
# ---------------------------------------------------------------------------
conn = sqlite3.connect(database=str(DB_PATH), check_same_thread=False)
memory = SqliteSaver(conn=conn)


# ---------------------------------------------------------------------------
# Step 2: Request shapes
# ---------------------------------------------------------------------------
class MaterialInfo(BaseModel):
    material_id: str
    file_name: str
    file_path: str
    mime_type: str = ""


class ChatRequest(BaseModel):
    message: str
    thread_id: str | None = None
    group_id: str | None = None
    user_name: str = "Student"
    provider: str = DEFAULT_PROVIDER
    materials: list[MaterialInfo] = []


# ---------------------------------------------------------------------------
# Step 3: Helper functions
# ---------------------------------------------------------------------------
def check_chat_request(chat_request):
    message = chat_request.message.strip()
    provider = chat_request.provider.lower()
    thread_id = chat_request.thread_id
    user_name = chat_request.user_name.strip() or "Student"

    if not message:
        raise HTTPException(status_code=400, detail="Please type a message.")

    if provider not in PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown provider '{provider}'. Use one of: {', '.join(PROVIDERS)}",
        )

    if len(chat_request.materials) > MAX_MATERIALS:
        raise HTTPException(
            status_code=400,
            detail=f"You can ask about at most {MAX_MATERIALS} files at once.",
        )

    if not thread_id:
        thread_id = str(uuid.uuid4())

    materials = register_materials(chat_request.materials, chat_request.group_id)
    message = make_material_line(materials) + make_message(user_name, message)
    return message, provider, thread_id


def register_materials(materials, group_id):
    registered = []

    for material in materials:
        entry = register_material(
            material.material_id,
            material.file_name,
            material.file_path,
            material.mime_type,
            group_id,
        )
        registered.append(entry["meta"])

    return registered


def get_agent(provider, group_id):
    try:
        agent = build_agent(provider, group_id, memory)
    except LLMError as error:
        raise HTTPException(status_code=500, detail=str(error))
    return agent


def friendly_agent_error(error):
    if isinstance(error, LLMError):
        message = str(error)
    elif is_daily_limit(error):
        message = "The free-tier daily limit of this provider is used up. Switch provider (for example groq) or try again tomorrow."
    elif "tool_use_failed" in str(error) or "tool call validation" in str(error).lower():
        message = "The model called a tool the wrong way (free models do this sometimes). Type 'continue' to let it try again."
    elif is_rate_limit(error):
        message = "The free-tier rate limit was reached. Wait a while or switch provider."
    else:
        message = f"Agent error: {str(error)[:300]}"
    return message


def make_event(event_type, data):
    event = {"type": event_type}
    event.update(data)
    return f"data: {json.dumps(event)}\n\n"


# ---------------------------------------------------------------------------
# Step 4: Streaming the agent's steps as server-sent events
# ---------------------------------------------------------------------------
def get_token(chunk):
    message_chunk, metadata = chunk

    if metadata.get("langgraph_node") != "model":
        return ""

    if getattr(message_chunk, "tool_call_chunks", None):
        return ""

    token = message_chunk.text
    return token


def stream_agent_events(agent, message, thread_id):
    config = {"configurable": {"thread_id": thread_id}}
    user_message = {"messages": [{"role": "user", "content": message}]}
    tool_steps = []
    final_answer = ""

    yield make_event("start", {"thread_id": thread_id})

    try:
        for mode, chunk in agent.stream(user_message, config=config, stream_mode=["updates", "messages"]):
            if mode == "messages":
                token = get_token(chunk)
                if token:
                    yield make_event("token", {"content": token})
                continue

            for node_output in chunk.values():
                if not node_output:
                    continue

                for new_message in node_output.get("messages", []):
                    if new_message.type == "ai" and new_message.tool_calls:
                        for tool_call in new_message.tool_calls:
                            tool_steps.append(tool_call["name"])
                            yield make_event(
                                "tool_call",
                                {"name": tool_call["name"], "args": tool_call["args"]},
                            )

                    elif new_message.type == "tool":
                        yield make_event(
                            "tool_result",
                            {"name": new_message.name, "preview": new_message.text[:300]},
                        )

                    elif new_message.type == "ai":
                        final_answer = new_message.text
                        yield make_event(
                            "final",
                            {"answer": new_message.text, "tool_steps": tool_steps},
                        )

    except Exception as error:
        logger.exception("Error while streaming the agent")
        yield make_event("error", {"message": friendly_agent_error(error)})

    yield make_event("done", {"answer": final_answer, "tool_steps": tool_steps})


# ---------------------------------------------------------------------------
# Step 5: Routes
# ---------------------------------------------------------------------------
@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/chat/stream")
def chat_stream(chat_request: ChatRequest):
    message, provider, thread_id = check_chat_request(chat_request)
    agent = get_agent(provider, chat_request.group_id)

    events = stream_agent_events(agent, message, thread_id)
    return StreamingResponse(events, media_type="text/event-stream")


if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
