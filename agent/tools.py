import json
import logging
import random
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
from schemas import MaterialSummary, Quiz

logger = logging.getLogger(__name__)

PROMPTS_DIR = store.BASE_DIR / "prompts"

SUPPORTED_TYPES = [".pdf", ".txt", ".md"]
MAX_FILE_MB = 20
MIN_TEXT_CHARS = 20
PREVIEW_CHARS = 1500

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150
RETRIEVER_K = 4

EMBED_BATCH_SIZE = 30
EMBED_WAIT_SECONDS = 62

GEMINI_MAX_CHARS = 150_000
GROQ_START_CHARS = 12_000
GROQ_END_CHARS = 4_000

MAX_QUIZ_QUESTIONS = 10
QUIZ_LETTERS = ["A", "B", "C", "D"]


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
# Step 5: Summaries
# ---------------------------------------------------------------------------
def cut_text_for_provider(text, provider):
    if provider == "groq":
        if len(text) <= GROQ_START_CHARS + GROQ_END_CHARS:
            return text
        start = text[:GROQ_START_CHARS]
        end = text[-GROQ_END_CHARS:]
        return start + "\n\n[... middle of the material omitted to fit the model's limits ...]\n\n" + end

    return text[:GEMINI_MAX_CHARS]


def load_prompt(file_name):
    file_path = PROMPTS_DIR / file_name
    data = json.loads(file_path.read_text(encoding="utf-8"))

    prompt = PromptTemplate(
        template=data["template"],
        input_variables=data["input_variables"],
    )
    return prompt


def summarize(material_id, provider, length="Medium"):
    entry = load_material_text(material_id)
    if length in entry["summaries"]:
        return entry["summaries"][length]

    llm = get_llm(provider).with_structured_output(MaterialSummary)
    chain = load_prompt("material_summary.json") | llm

    summary = chain.invoke(
        {
            "file_name": entry["meta"]["file_name"],
            "length": length,
            "material_text": cut_text_for_provider(entry["text"], provider),
        }
    )
    if summary is None:
        raise ValueError("The model did not return a valid summary. Try again or switch provider.")

    entry["summaries"][length] = summary
    return summary


def make_bullets(items):
    lines = []
    for item in items:
        lines.append(f"- {item}")
    return "\n".join(lines)


def summary_to_markdown(material_id, summary):
    entry = store.get(material_id)
    file_name = entry["meta"]["file_name"]

    markdown = f"### {summary.title}\n"
    markdown += f"**File:** {file_name} · {entry['pages']} pages\n\n"
    markdown += f"**Main topic:** {summary.main_topic}\n\n"
    markdown += f"**Key points:**\n{make_bullets(summary.key_points)}\n\n"
    if summary.key_terms:
        markdown += f"**Key terms:**\n{make_bullets(summary.key_terms)}\n\n"
    if summary.formulas:
        markdown += f"**Formulas:**\n{make_bullets(summary.formulas)}\n\n"
    markdown += f"**Takeaway:** {summary.one_line_takeaway}\n"
    return markdown


# ---------------------------------------------------------------------------
# Step 6: Quizzes (a new quiz every time, so they are not cached)
# ---------------------------------------------------------------------------
def create_quiz(material_id, provider, count=5, difficulty="medium"):
    count = max(1, min(int(count), MAX_QUIZ_QUESTIONS))
    if difficulty not in ["easy", "medium", "hard"]:
        difficulty = "medium"

    entry = load_material_text(material_id)

    llm = get_llm(provider, temperature=0.5).with_structured_output(Quiz)
    chain = load_prompt("quiz.json") | llm

    quiz = chain.invoke(
        {
            "count": count,
            "difficulty": difficulty,
            "file_name": entry["meta"]["file_name"],
            "material_text": cut_text_for_provider(entry["text"], provider),
        }
    )
    if quiz is None or not quiz.questions:
        raise ValueError("The model did not return a valid quiz. Try again or switch provider.")

    for question in quiz.questions:
        random.shuffle(question.options)

    return quiz


def answer_letter(question):
    for letter, option in zip(QUIZ_LETTERS, question.options):
        if option.strip().lower() == question.answer.strip().lower():
            return f"{letter}) {option}"
    return question.answer


def quiz_to_markdown(quiz):
    markdown = f"### Quiz: {quiz.topic}\n\n"

    for number, question in enumerate(quiz.questions, 1):
        markdown += f"**{number}. {question.question}**\n"
        for letter, option in zip(QUIZ_LETTERS, question.options):
            markdown += f"- {letter}) {option}\n"
        markdown += "\n"

    markdown += "---\n**Answers**\n\n"
    for number, question in enumerate(quiz.questions, 1):
        markdown += f"{number}. **{answer_letter(question)}**: {question.explanation}\n"

    return markdown


# ---------------------------------------------------------------------------
# Step 7: The tools the agent can use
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

    @tool
    def summarize_material(material_id: str, length: str = "Medium") -> str:
        """Write a structured summary (main topic, key points, key terms, formulas, takeaway)
        of one shared study material, using only the material's own text.

        Args:
            material_id: the material id from the [Shared materials: ...] line or from list_materials.
            length: "Short" (only the essentials) or "Medium" (everything needed for revision).
        """
        error_text = check_group(material_id)
        if error_text:
            return error_text

        if length not in ["Short", "Medium"]:
            length = "Medium"

        try:
            summary = summarize(material_id, provider, length)
        except Exception as error:
            return friendly_error(f"summarizing material {material_id}", error)

        return summary_to_markdown(material_id, summary)

    @tool
    def make_quiz(material_id: str, count: int = 5, difficulty: str = "medium") -> str:
        """Make a multiple-choice practice quiz from one shared study material.
        The answers and explanations come at the end.

        Args:
            material_id: the material id from the [Shared materials: ...] line or from list_materials.
            count: how many questions (1-10).
            difficulty: "easy", "medium" or "hard".
        """
        error_text = check_group(material_id)
        if error_text:
            return error_text

        try:
            quiz = create_quiz(material_id, provider, count, difficulty)
        except Exception as error:
            return friendly_error(f"making a quiz from material {material_id}", error)

        return quiz_to_markdown(quiz)

    tools = [list_materials, read_material, ask_material, summarize_material, make_quiz]
    return tools
