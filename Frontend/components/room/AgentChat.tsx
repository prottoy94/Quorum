import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { askAgent, type AgentEvent } from '@/lib/agent'
import { currentTime } from '@/lib/time'
import ChatBubble, { type ChatMessage } from './ChatBubble'
import QuickButtons from './QuickButtons'

// The file that is on the main screen. Questions are about this file until you remove it.
const sharedFile = { id: 'm1', name: 'newtons_laws.pdf' }

// What everyone sees while the agent uses a tool.
const toolStatus: Record<string, string> = {
  list_materials: 'Study agent is checking the shared files…',
  read_material: 'Study agent is reading the file…',
  ask_material: 'Study agent is searching the file…',
  summarize_material: 'Study agent is writing a summary…',
  make_quiz: 'Study agent is making a quiz…',
}

// A new id for every study session, so the agent starts with an empty memory.
function makeThreadId() {
  return crypto.randomUUID()
}

type AgentChatProps = {
  userName: string
}

// The "Study agent" tab: the questions, the agent's answers and the Ask box.
function AgentChat({ userName }: AgentChatProps) {
  const [threadId] = useState(makeThreadId)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isFileAttached, setIsFileAttached] = useState(true)
  const [isAgentBusy, setIsAgentBusy] = useState(false)
  const [statusText, setStatusText] = useState('')

  // An empty div at the bottom of the chat. We scroll to it so the newest message is visible.
  const chatBottomRef = useRef<HTMLDivElement>(null)

  // Runs every time the messages change (a new message, or new words from the agent).
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    setInput(event.target.value)
  }

  function removeFile() {
    setIsFileAttached(false)
  }

  // Replaces the text of the last message (the agent's answer that is being written).
  function setAgentText(text: string) {
    setMessages((current) =>
      current.map((message, index) => (index === current.length - 1 ? { ...message, text: text } : message)),
    )
  }

  // Adds a few new words to the end of the agent's answer.
  function addAgentText(newText: string) {
    setMessages((current) =>
      current.map((message, index) =>
        index === current.length - 1 ? { ...message, text: message.text + newText } : message,
      ),
    )
  }

  // Runs for every event the agent streams back.
  function handleAgentEvent(event: AgentEvent) {
    if (event.type === 'tool_call') {
      setStatusText(toolStatus[event.name || ''] || 'Study agent is working…')
    } else if (event.type === 'token') {
      setStatusText('Study agent is writing…')
      addAgentText(event.content || '')
    } else if (event.type === 'final') {
      setAgentText(event.answer || '')
    } else if (event.type === 'error') {
      setAgentText(event.message || 'Something went wrong.')
    }
  }

  async function sendMessage(text: string) {
    if (!text.trim() || isAgentBusy) {
      return
    }

    let note = ''
    let materialIds: string[] = []
    if (isFileAttached) {
      note = `about ${sharedFile.name}`
      materialIds = [sharedFile.id]
    }

    const myMessage: ChatMessage = {
      id: `me-${Date.now()}`, sender: userName, initials: '', role: 'me', time: currentTime(), note: note, text: text,
    }
    const agentMessage: ChatMessage = {
      id: `agent-${Date.now()}`, sender: 'Study agent', initials: '', role: 'agent', time: currentTime(), note: 'replying to you', text: '',
    }

    setMessages((current) => [...current, myMessage, agentMessage])
    setInput('')
    setIsAgentBusy(true)
    setStatusText('Study agent is thinking…')

    try {
      await askAgent(
        { threadId: threadId, userName: userName, message: text, provider: 'groq', materialIds: materialIds },
        handleAgentEvent,
      )
    } catch (error) {
      if (error instanceof Error) {
        setAgentText(error.message)
      } else {
        setAgentText('Something went wrong.')
      }
    }

    setIsAgentBusy(false)
    setStatusText('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page
    sendMessage(input)
  }

  return (
    <>
      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="chat-empty">Ask the Study agent about the note, the PDF, or anything you are studying.</p>
        )}
        {messages.map((message) => (
          <ChatBubble key={message.id} message={message} />
        ))}
        {statusText && (
          <p className="typing">
            <span className="typing-dots"><span /><span /><span /></span>
            {statusText}
          </p>
        )}
        <div ref={chatBottomRef} />
      </div>

      <div className="ask-row">
        <form className="ask-box" onSubmit={handleSubmit}>
          {isFileAttached && (
            <span className="file-chip">
              {sharedFile.name}
              <button type="button" onClick={removeFile} aria-label="Remove file from question">×</button>
            </span>
          )}
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Ask about the note, the PDF, anything…"
            aria-label="Ask the Study agent"
          />
          <button type="submit" className="ask-button" disabled={isAgentBusy}>Ask</button>
        </form>

        <QuickButtons disabled={isAgentBusy} onPick={sendMessage} />
      </div>
    </>
  )
}

export default AgentChat
