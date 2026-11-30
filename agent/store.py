import threading
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent


materials = {}
materials_lock = threading.Lock()


# ---------------------------------------------------------------------------
# Step 1: The in-memory materials dictionary
# ---------------------------------------------------------------------------
def get(material_id):
    return materials.get(material_id)


def upsert(material_id, **fields):
    with materials_lock:
        if material_id not in materials:
            materials[material_id] = {
                "meta": None,
                "text": None,
                "pages": 0,
            }

        entry = materials[material_id]
        entry.update(fields)
        return entry


def remove(material_id):
    with materials_lock:
        if material_id in materials:
            del materials[material_id]


# ---------------------------------------------------------------------------
# Step 2: Group check (one group can never read another group's files)
# ---------------------------------------------------------------------------
def belongs_to_group(material_id, group_id):
    entry = get(material_id)

    if entry is None or entry["meta"] is None:
        return False
    return entry["meta"]["group_id"] == group_id


def list_group_materials(group_id):
    group_materials = []

    for material_id, entry in list(materials.items()):
        if belongs_to_group(material_id, group_id):
            group_materials.append(entry)

    return group_materials
