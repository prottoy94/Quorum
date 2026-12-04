// Everything the browser needs to talk to the Study Agent.

// What the page sends to our /api/agent route.
export type AgentRequest = {
  threadId: string
  userName: string
  message: string
  provider: string
  materialIds: string[]
}

// One event from the agent's stream.
// type is "start", "tool_call", "tool_result", "token", "final", "error" or "done".
// Only some fields are filled, depending on the type.
export type AgentEvent = {
  type: string
  name?: string
  content?: string
  answer?: string
  message?: string
}

// Sends a question to the agent and calls onEvent for every event it streams back.
export async function askAgent(request: AgentRequest, onEvent: (event: AgentEvent) => void) {
  const response = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })

  // Errors like "Please type a message." come back as JSON, not as a stream.
  if (!response.ok || !response.body) {
    const data = await response.json()
    throw new Error(data.detail || 'The Study Agent is not answering.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }

    buffer += decoder.decode(value, { stream: true })

    // Each event is one "data: {...}" line, and events are separated by an empty line.
    const parts = buffer.split('\n\n')

    // The last part may be only half received, so keep it for the next round.
    buffer = parts.pop() || ''

    for (const part of parts) {
      if (part.startsWith('data: ')) {
        const event: AgentEvent = JSON.parse(part.slice(6))
        onEvent(event)
      }
    }
  }
}
