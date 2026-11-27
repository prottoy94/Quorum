import sys
import uuid

from langchain.agents import create_agent
from langgraph.checkpoint.memory import InMemorySaver

from llm import get_llm, DEFAULT_PROVIDER, PROVIDERS
from tools import build_tools, is_rate_limit


SYSTEM_PROMPT = """You are the Study Agent in Quorum, a live study room for a small group of students.

Who is talking:
- Several students share this chat. Each message starts with the name, e.g. "[Nadia]: ...".
- Answer the person who asked, by name when it feels natural. Everyone in the room reads your answer.
- Never start your answer with a name tag like "[Nadia]:". Just answer.
- Remember what was said earlier in the session, so "another example" or "explain that again" makes sense.

How to answer:
- Explain like a friendly classmate who is good at the subject: short, clear, with an example.
- Use markdown: short paragraphs, bullet points, formulas in plain text (F = m × a).
- Answer from your own knowledge, and say so when you are not sure.
- Keep answers under about 200 words unless they ask for more detail.
"""


def build_agent(provider=DEFAULT_PROVIDER, group_id=None, memory=None):
    if memory is None:
        memory = InMemorySaver()

    llm = get_llm(provider, temperature=0.3)
    tools = build_tools(provider, group_id)

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=SYSTEM_PROMPT,
        checkpointer=memory,
    )
    return agent


def make_message(user_name, message):
    text = f"[{user_name}]: {message}"
    return text


def print_tool_steps(messages):
    for message in messages:
        if message.type == "ai" and message.tool_calls:
            for tool_call in message.tool_calls:
                args_text = str(tool_call["args"])
                if len(args_text) > 100:
                    args_text = args_text[:100] + "..."
                print(f"  [tool] {tool_call['name']} {args_text}")


def ask_agent(agent, user_input, thread_id):
    config = {"configurable": {"thread_id": thread_id}}

    response = agent.invoke(
        {"messages": [{"role": "user", "content": user_input}]},
        config=config,
    )
    messages = response["messages"]
    return messages


def main():
    if len(sys.argv) > 1:
        provider = sys.argv[1]
    else:
        provider = DEFAULT_PROVIDER

    if provider not in PROVIDERS:
        print(f"Unknown provider '{provider}'. Use one of: {', '.join(PROVIDERS)}")
        sys.exit(1)

    agent = build_agent(provider)
    thread_id = str(uuid.uuid4())
    seen_messages = 0

    print(f"Quorum Study Agent ({provider})")
    print("Type 'exit' or 'quit' to stop.\n")

    user_name = input("Your name: ").strip() or "Student"

    while True:
        user_input = input(f"{user_name}: ")

        if user_input.lower() in ["exit", "quit"]:
            print("Exiting agent. Goodbye!")
            break

        if not user_input.strip():
            continue

        message = make_message(user_name, user_input)

        try:
            messages = ask_agent(agent, message, thread_id)
        except Exception as error:
            if is_rate_limit(error):
                print("Agent error: the free-tier rate limit was reached. Wait a while or switch provider.\n")
            else:
                print(f"Agent error: {str(error)[:300]}\n")
            continue

        new_messages = messages[seen_messages:]
        seen_messages = len(messages)

        print_tool_steps(new_messages)

        answer = messages[-1].text
        print(f"\nAgent: {answer}\n")


if __name__ == "__main__":
    main()
