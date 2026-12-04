import sys
import time

import store
from tools import build_tools, register_material

SAMPLES_DIR = store.BASE_DIR / "samples"


def run_tool(tools, title, tool_name, tool_input, expect_error=False):
    print("\n" + "=" * 60)
    print(f"{title}  ->  {tool_name}")
    print("=" * 60)

    start_time = time.time()
    output = tools[tool_name].invoke(tool_input)
    end_time = time.time()

    print(output)
    print(f"[{end_time - start_time:.1f}s]")

    if output.startswith("ERROR") != expect_error:
        print(f"❌ FAILED at {tool_name}")
        sys.exit(1)

    return output


def main():
    if len(sys.argv) > 1:
        provider = sys.argv[1]
    else:
        provider = "gemini"
    print(f"Provider: {provider}")

    register_material("m1", "newtons_laws.pdf", str(SAMPLES_DIR / "newtons_laws.pdf"), "application/pdf", "group-a")
    register_material("m2", "entropy_notes.md", str(SAMPLES_DIR / "entropy_notes.md"), "text/markdown", "group-a")
    register_material("m3", "missing.pdf", str(SAMPLES_DIR / "missing.pdf"), "application/pdf", "group-a")
    register_material("m4", "other_group.md", str(SAMPLES_DIR / "entropy_notes.md"), "text/markdown", "group-b")

    tools = {}
    for tool in build_tools(provider, "group-a"):
        tools[tool.name] = tool

    run_tool(tools, "Step 1: List the group's materials", "list_materials", {})
    run_tool(tools, "Step 2: Read the PDF", "read_material", {"material_id": "m1"})
    run_tool(tools, "Step 2b: Read the PDF again (cached)", "read_material", {"material_id": "m1"})
    run_tool(tools, "Step 3: Read the markdown notes", "read_material", {"material_id": "m2"})
    run_tool(tools, "Step 4: List again (pages now known)", "list_materials", {})

    run_tool(tools, "Step 5: Missing file", "read_material", {"material_id": "m3"}, expect_error=True)
    run_tool(tools, "Step 6: Another group's file", "read_material", {"material_id": "m4"}, expect_error=True)
    run_tool(tools, "Step 7: Unknown id", "read_material", {"material_id": "m99"}, expect_error=True)

    store.delete_index("m1")
    store.delete_index("m2")

    run_tool(
        tools,
        "Step 8: Ask the PDF (builds the FAISS index)",
        "ask_material",
        {"material_id": "m1", "question": "What force acts on the 2 kg cart in the practice question?"},
    )

    if not store.index_path("m1").exists():
        print("❌ The FAISS index was not saved to disk")
        sys.exit(1)

    store.upsert("m1", retriever=None)
    run_tool(
        tools,
        "Step 9: Ask again (loads the saved index from disk)",
        "ask_material",
        {"material_id": "m1", "question": "What is the unit of force?"},
    )

    run_tool(
        tools,
        "Step 10: Ask the markdown notes",
        "ask_material",
        {"material_id": "m2", "question": "Give the everyday example of entropy."},
    )

    run_tool(
        tools,
        "Step 11: Question the file does not cover",
        "ask_material",
        {"material_id": "m1", "question": "Who won the 2018 football World Cup?"},
    )

    run_tool(
        tools,
        "Step 12: Ask another group's file",
        "ask_material",
        {"material_id": "m4", "question": "What is entropy?"},
        expect_error=True,
    )

    run_tool(
        tools,
        "Step 13: Summarize the PDF",
        "summarize_material",
        {"material_id": "m1", "length": "Medium"},
    )

    run_tool(
        tools,
        "Step 13b: Summarize again (cached)",
        "summarize_material",
        {"material_id": "m1", "length": "Medium"},
    )

    quiz = run_tool(
        tools,
        "Step 14: Make a quiz from the notes",
        "make_quiz",
        {"material_id": "m2", "count": 3, "difficulty": "easy"},
    )

    if quiz.count("- A)") != 3:
        print("❌ Expected 3 quiz questions")
        sys.exit(1)

    run_tool(
        tools,
        "Step 15: Summarize another group's file",
        "summarize_material",
        {"material_id": "m4"},
        expect_error=True,
    )

    print("\n✅ All material tools work")


if __name__ == "__main__":
    main()
