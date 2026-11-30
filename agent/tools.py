import logging
from pathlib import Path

from langchain_community.document_loaders import PyPDFLoader
from langchain_core.tools import tool

import store

logger = logging.getLogger(__name__)

SUPPORTED_TYPES = [".pdf", ".txt", ".md"]
MAX_FILE_MB = 20
MIN_TEXT_CHARS = 20
PREVIEW_CHARS = 1500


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
# Step 4: The tools the agent can use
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

    tools = [list_materials, read_material]
    return tools
