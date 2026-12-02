import logging
import time
from pathlib import Path

from langchain_community.document_loaders import PyPDFLoader
from langchain_community.vectorstores import FAISS
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import (
    RunnableParallel,
    RunnableLambda,
    RunnablePassthrough,
)
from langchain_core.output_parsers import StrOutputParser
from langchain_core.tools import tool

import store
from llm import get_llm, get_embeddings

logger = logging.getLogger(__name__)

SUPPORTED_TYPES = [".pdf", ".txt", ".md"]
MAX_FILE_MB = 20
MIN_TEXT_CHARS = 20
PREVIEW_CHARS = 1500

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150
RETRIEVER_K = 4

EMBED_BATCH_SIZE = 30
EMBED_WAIT_SECONDS = 62


# ---------------------------------------------------------------------------
# Step 1: Error helpers
# ---------------------------------------------------------------------------
def is_rate_limit(error):
    text = str(error).lower()
    if "429" in text or "resource_exhausted" in text or "rate limit" in text:
        return True
    return False


def is_daily_limit(error):
    text = str(error).lower()
    if "per day" in text or "perday" in text:
        return True
    return False


def friendly_error(action, error):
    logger.warning("Tool failed while %s: %s", action, str(error)[:300])

    if is_daily_limit(error):
        return (
            f"ERROR while {action}: the provider's free-tier DAILY limit is used up. "
            "Switch to another provider (for example groq) or try again tomorrow."
        )

    if is_rate_limit(error):
        return (
            f"ERROR while {action}: the LLM provider's free-tier rate limit was reached. "
            "Wait about a minute and try again, or switch provider."
        )

    message = " ".join(str(error).split())
    return f"ERROR while {action}: {message[:300]}"


# ---------------------------------------------------------------------------
# Step 2: Shared materials (the files NestJS sends with a question)
# ---------------------------------------------------------------------------
def register_material(material_id, file_name, file_path, mime_type="", group_id=None):
    meta = {
        "material_id": material_id,
        "file_name": file_name,
        "file_path": file_path,
        "mime_type": mime_type,
        "group_id": group_id,
    }

    entry = store.get(material_id)
    if entry and entry["meta"] and entry["meta"]["file_path"] != file_path:
        store.remove(material_id)
        store.delete_index(material_id)

    entry = store.upsert(material_id, meta=meta)
    return entry


def make_material_line(materials):
    if not materials:
        return ""

    parts = []
    for meta in materials:
        parts.append(f"{meta['material_id']} - {meta['file_name']}")

    line = f"[Shared materials: {'; '.join(parts)}]\n"
    return line


# ---------------------------------------------------------------------------
# Step 3: Load the material's text (PDF, TXT or MD)
# ---------------------------------------------------------------------------
def check_file(path, file_name):
    if not path.is_file():
        raise ValueError(f"The file '{file_name}' was not found. Ask the group to share it again.")

    if path.suffix.lower() not in SUPPORTED_TYPES:
        raise ValueError(
            f"Quorum's agent can't read {path.suffix} files yet. Ask the group to share a PDF."
        )

    size_mb = path.stat().st_size / (1024 * 1024)
    if size_mb > MAX_FILE_MB:
        raise ValueError(f"'{file_name}' is {size_mb:.1f} MB. The limit is {MAX_FILE_MB} MB.")


def read_pdf_text(path, file_name):
    try:
        loader = PyPDFLoader(str(path))
        pages = loader.load()
    except Exception as error:
        raise ValueError(f"Could not read '{file_name}'. The file may be broken. ({error})")

    text = "\n".join([page.page_content for page in pages]).strip()
    return text, len(pages)


def read_plain_text(path):
    text = path.read_text(encoding="utf-8", errors="ignore").strip()
    return text, 1


def load_material_text(material_id):
    entry = store.get(material_id)

    if entry is None or entry["meta"] is None:
        raise ValueError(
            f"No shared material with id {material_id}. Use list_materials to see the shared files."
        )

    if entry["text"]:
        return entry

    meta = entry["meta"]
    path = Path(meta["file_path"])
    check_file(path, meta["file_name"])

    if path.suffix.lower() == ".pdf":
        text, page_count = read_pdf_text(path, meta["file_name"])
    else:
        text, page_count = read_plain_text(path)

    if len(text) < MIN_TEXT_CHARS:
        raise ValueError(
            f"Could not read text from '{meta['file_name']}' (it may be a scanned PDF with images only)."
        )

    entry = store.upsert(material_id, text=text, pages=page_count)
    logger.info("Loaded %s: %s pages, %s characters", meta["file_name"], page_count, len(text))
    return entry


# ---------------------------------------------------------------------------
# Step 4: Questions about one material (RAG, the FAISS index is saved to disk)
# ---------------------------------------------------------------------------
def build_vectorstore(chunks):
    vectorstore = None

    for start in range(0, len(chunks), EMBED_BATCH_SIZE):
        batch = chunks[start : start + EMBED_BATCH_SIZE]

        if start > 0:
            time.sleep(EMBED_WAIT_SECONDS)

        for attempt in range(3):
            try:
                if vectorstore is None:
                    vectorstore = FAISS.from_documents(batch, embedding=get_embeddings())
                else:
                    vectorstore.add_documents(batch)
                break
            except Exception as error:
                if attempt == 2:
                    raise

                if is_rate_limit(error):
                    wait_seconds = EMBED_WAIT_SECONDS
                else:
                    wait_seconds = 5

                logger.warning("Embedding failed (%s), waiting %ss", error, wait_seconds)
                time.sleep(wait_seconds)

    return vectorstore


def load_or_build_vectorstore(material_id, text):
    folder = store.index_path(material_id)

    if folder.exists():
        logger.info("Loading saved FAISS index for %s", material_id)
        vectorstore = FAISS.load_local(
            str(folder), get_embeddings(), allow_dangerous_deserialization=True
        )
        return vectorstore

    splitter = RecursiveCharacterTextSplitter(chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP)
    chunks = splitter.create_documents([text])

    logger.info("Building FAISS index for %s from %s chunks", material_id, len(chunks))
    vectorstore = build_vectorstore(chunks)
    vectorstore.save_local(str(folder))
    return vectorstore


def get_retriever(material_id):
    entry = load_material_text(material_id)
    if entry["retriever"] is not None:
        return entry["retriever"]

    vectorstore = load_or_build_vectorstore(material_id, entry["text"])
    retriever = vectorstore.as_retriever(
        search_type="similarity", search_kwargs={"k": RETRIEVER_K}
    )

    store.upsert(material_id, retriever=retriever)
    return retriever


def format_docs(docs):
    context_text = "\n\n".join([doc.page_content for doc in docs])
    return context_text


parser = StrOutputParser()

ask_prompt = PromptTemplate.from_template("""
You are a helpful study assistant that answers questions about ONE study material shared by a group of students.
Answer ONLY from the excerpts below. Do NOT use outside knowledge.
If the excerpts do not contain the answer, reply exactly:
"I can't find that in the file."

Excerpts from {file_name}:
{context}

Question: {question}
""")


def ask(material_id, question, provider):
    retriever = get_retriever(material_id)
    file_name = store.get(material_id)["meta"]["file_name"]

    parallel_chain = RunnableParallel(
        {
            "context": retriever | RunnableLambda(format_docs),
            "question": RunnablePassthrough(),
        }
    )

    prompt = ask_prompt.partial(file_name=file_name)
    main_chain = parallel_chain | prompt | get_llm(provider) | parser

    try:
        answer = main_chain.invoke(question)
    except Exception as error:
        if not is_rate_limit(error):
            raise
        logger.warning("Rate limit hit while asking, waiting %ss", EMBED_WAIT_SECONDS)
        time.sleep(EMBED_WAIT_SECONDS)
        answer = main_chain.invoke(question)

    return answer


# ---------------------------------------------------------------------------
# Step 5: The tools the agent can use
# ---------------------------------------------------------------------------
def build_tools(provider="gemini", group_id=None):
    def check_group(material_id):
        if not store.belongs_to_group(material_id, group_id):
            return (
                f"ERROR: no shared material with id {material_id} in this group. "
                "Use list_materials to see the shared files."
            )
        return None

    @tool
    def list_materials() -> str:
        """List the study materials (files) shared with this group.
        Use it when the students talk about "the file", "the PDF" or "the notes" without giving an id."""
        group_materials = store.list_group_materials(group_id)

        if not group_materials:
            return "The group has not shared any materials with the agent yet."

        lines = []
        for number, entry in enumerate(group_materials, 1):
            meta = entry["meta"]
            if entry["text"]:
                status = f"{entry['pages']} pages"
            else:
                status = "not read yet"
            lines.append(f"{number}. [{meta['material_id']}] {meta['file_name']} ({status})")
        return "\n".join(lines)

    @tool
    def read_material(material_id: str) -> str:
        """Read one shared study material and see how it starts, so you know what the file is about.

        Args:
            material_id: the material id from the [Shared materials: ...] line or from list_materials.
        """
        error_text = check_group(material_id)
        if error_text:
            return error_text

        try:
            entry = load_material_text(material_id)
        except Exception as error:
            return friendly_error(f"reading material {material_id}", error)

        meta = entry["meta"]
        preview = entry["text"][:PREVIEW_CHARS]
        return (
            f"Read [{meta['material_id']}] '{meta['file_name']}': {entry['pages']} pages, "
            f"{len(entry['text']):,} characters of text.\n\nStart of the text:\n{preview}"
        )

    @tool
    def ask_material(material_id: str, question: str) -> str:
        """Answer a question using ONLY one shared study material.
        It finds the right part of the file by itself, so use it for any specific question about a file.

        Args:
            material_id: the material id from the [Shared materials: ...] line or from list_materials.
            question: the student's question, rewritten so it makes sense on its own.
        """
        error_text = check_group(material_id)
        if error_text:
            return error_text

        try:
            answer = ask(material_id, question, provider)
        except Exception as error:
            return friendly_error(f"answering from material {material_id}", error)

        return answer

    tools = [list_materials, read_material, ask_material]
    return tools
