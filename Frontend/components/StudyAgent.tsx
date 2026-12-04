'use client'

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { askAgent, type AgentEvent } from '@/lib/agent'
import ChatMessage from './ChatMessage'
import MaterialPicker from './MaterialPicker'
import QuickButtons from './QuickButtons'

// One message in the chat list.
type Message = {
  id: number
  sender: string
  text: string
  isAgent: boolean
}

const students = ['Nadia', 'Rahim', 'Arif', 'Sara', 'Tanvir']
const providers = ['groq', 'gemini', 'openrouter']

// What the student sees while the agent uses a tool.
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

function StudyAgent() {
  const [threadId, setThreadId] = useState(makeThreadId)
  const [userName, setUserName] = useState('Nadia')
  const [provider, setProvider] = useState('groq')
  const [selectedIds, setSelectedIds] = useState<string[]>(['m1'])
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isAgentBusy, setIsAgentBusy] = useState(false)
  const [statusText, setStatusText] = useState('')

  // An empty div at the bottom of the chat. We scroll to it so the newest message is visible.
  const chatBottomRef = useRef<HTMLDivElement>(null)

  // Runs every time the messages change (a new message, or new words from the agent).
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  function handleUserNameChange(event: ChangeEvent<HTMLSelectElement>) {
    setUserName(event.target.value)
  }

  function handleProviderChange(event: ChangeEvent<HTMLSelectElement>) {
    setProvider(event.target.value)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    setInput(event.target.value)
  }

  // Ticks a file if it is not ticked, and unticks it if it is.
  function toggleMaterial(id: string) {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((selectedId) => selectedId !== id))
    } else {
      setSelectedIds([...selectedIds, id])
    }
  }

  function startNewSession() {
    setThreadId(makeThreadId())
    setMessages([])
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

    const studentMessage = { id: Date.now(), sender: userName, text: text, isAgent: false }
    const agentMessage = { id: Date.now() + 1, sender: 'Study agent', text: '', isAgent: true }

    setMessages((current) => [...current, studentMessage, agentMessage])
    setInput('')
    setIsAgentBusy(true)
    setStatusText('Study agent is thinking…')

    try {
      await askAgent(
        { threadId: threadId, userName: userName, message: text, provider: provider, materialIds: selectedIds },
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
    <section className="study-agent">
      <div className="settings">
        <label>
          Asking as
          <select value={userName} onChange={handleUserNameChange}>
            {students.map((student) => (
              <option key={student} value={student}>{student}</option>
            ))}
          </select>
        </label>

        <label>
          Model
          <select value={provider} onChange={handleProviderChange}>
            {providers.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>

        <button type="button" className="soft-button" onClick={startNewSession}>
          New session
        </button>
      </div>

      <MaterialPicker selectedIds={selectedIds} onToggle={toggleMaterial} />

      <div className="chat">
        <p className="section-title">Study agent</p>

        <div className="messages">
          {messages.length === 0 && (
            <p className="empty">Ask the Study agent anything, or tick a file and press "Summarize this".</p>
          )}
          {messages.map((message) => (
            <ChatMessage key={message.id} sender={message.sender} text={message.text} isAgent={message.isAgent} />
          ))}
          <div ref={chatBottomRef} />
        </div>

        {statusText && <p className="status">{statusText}</p>}

        <form className="ask-form" onSubmit={handleSubmit}>
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Ask about the note, the PDF, anything…"
            aria-label="Ask the Study agent"
          />
          <button type="submit" className="ink-button" disabled={isAgentBusy}>
            Ask
          </button>
        </form>

        <QuickButtons disabled={isAgentBusy} onPick={sendMessage} />
      </div>
    </section>
  )
}

export default StudyAgent
