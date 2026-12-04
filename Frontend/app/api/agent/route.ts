import path from 'path'
import type { AgentRequest } from '@/lib/agent'
import { sampleMaterials } from '@/lib/materials'

const AGENT_URL = process.env.AGENT_URL || 'http://127.0.0.1:8000'
const SAMPLES_FOLDER = path.join(process.cwd(), '..', 'agent', 'samples')
const GROUP_ID = 'demo-group'

// The browser never talks to the Python agent directly.
// This route is the middle step: it adds the file paths, sends the question to the agent,
// and passes the agent's answer stream back to the browser.
// Later the NestJS backend will do this same job.
export async function POST(request: Request) {
  const body: AgentRequest = await request.json()

  const chosenMaterials = sampleMaterials.filter((material) => body.materialIds.includes(material.id))

  const materials = chosenMaterials.map((material) => ({
    material_id: material.id,
    file_name: material.fileName,
    file_path: path.join(SAMPLES_FOLDER, material.fileName),
    mime_type: material.mimeType,
  }))

  // The agent expects snake_case names (thread_id, user_name, ...).
  const agentRequest = {
    thread_id: body.threadId,
    group_id: GROUP_ID,
    user_name: body.userName,
    message: body.message,
    provider: body.provider,
    materials: materials,
  }

  try {
    const agentResponse = await fetch(`${AGENT_URL}/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(agentRequest),
    })

    if (!agentResponse.ok) {
      const error = await agentResponse.json()
      return Response.json({ detail: error.detail }, { status: agentResponse.status })
    }

    return new Response(agentResponse.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
    })
  } catch {
    return Response.json(
      { detail: 'Could not reach the Study Agent. Start it with "python main.py" in the agent folder.' },
      { status: 502 },
    )
  }
}
