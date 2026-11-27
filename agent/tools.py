import logging

logger = logging.getLogger(__name__)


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


# ---------------------------------------------------------------------------
# Step 2: The tools the agent can use (added in the next phases)
# ---------------------------------------------------------------------------
def build_tools(provider="gemini", group_id=None):
    tools = []
    return tools
