import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { apiRequest } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { makeInitials } from '@/lib/names'
import { currentTime, formatTime } from '@/lib/time'
import type { Material, ServerMessage, Stage } from '@/lib/types'
import ChatBubble, { type ChatMessage } from './ChatBubble'
import QuickButtons from './QuickButtons'

type AgentChatProps = {
  groupId: string
  myUserId: string
  isAgentBusy: boolean // true while the agent answers someone's question
  stage: Stage | null // what is on the main screen (the agent can read the file shown there)
}

// Turns a saved message from the backend into the shape ChatBubble shows.
function toChatMessage(message: ServerMessage, myUserId: string): ChatMessage {
  const time = formatTime(message.createdAt)

  if (message.role === 'AGENT') {
    return { id: message.id, sender: 'Study agent', initials: '', role: 'agent', time: time, note: '', text: message.content }
  }

  if (message.role === 'SYSTEM') {
    return { id: message.id, sender: '', initials: '', role: 'system', time: time, note: '', text: message.content }
  }

  // A question from a member
  const senderName = message.user ? message.user.name : 'Someone'
  const isMine = message.user !== null && message.user.id === myUserId

  return {
    id: message.id,
    sender: senderName,
    initials: makeInitials(senderName),
    role: isMine ? 'me' : 'student',
    time: time,
    note: '',
    text: message.content,
  }
}

// An empty answer bubble. The agent's words are added to it as they arrive.
// Its id is made from the question's id, so we can find it again.
function makeEmptyAnswer(questionId: string): ChatMessage {
  return { id: `answer-${questionId}`, sender: 'Study agent', initials: '', role: 'agent', time: currentTime(), note: '', text: '' }
}

// The "Study agent" tab. The whole room shares ONE conversation with the agent:
//  1. When it opens, it loads the old questions and answers.
//  2. Asking sends the question to the backend ("agent:ask").
//  3. The backend tells everyone in the room:
//       "agent:question" -> someone asked something
//       "agent:token"    -> a few new words of the answer
//       "agent:done"     -> the full answer (it is saved now)
//       "agent:error"    -> something went wrong
//  4. If a file is on the main screen, the question is about that file (unless you remove the tag).
function AgentChat({ groupId, myUserId, isAgentBusy, stage }: AgentChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loadText, setLoadText] = useState('Loading the conversation…')
  const [fileName, setFileName] = useState('') // the name of the file on the main screen ('' = none)
  const [isFileAttached, setIsFileAttached] = useState(true)

  // An empty div at the bottom of the chat. We scroll to it so the newest message is visible.
  const chatBottomRef = useRef<HTMLDivElement>(null)

  // The id of the file on the main screen, or '' when no file is shown.
  const shownFileId = stage && stage.type === 'material' ? stage.itemId : ''

  // Runs when the tab opens: load the old messages, then listen to the agent.
  useEffect(() => {
    if (!myUserId) {
      return
    }

    loadOldMessages()

    const socket = getSocket()

    // Someone asked a question: show it, plus an empty answer that will fill up.
    function handleQuestion(data: { message: ServerMessage }) {
      const question = toChatMessage(data.message, myUserId)
      const answer = makeEmptyAnswer(data.message.id)
      setMessages((current) => [...current, question, answer])
    }

    // A few new words of the answer: add them to the end of the answer bubble.
    function handleToken(data: { questionId: string; token: string }) {
      const answerId = `answer-${data.questionId}`
      setMessages((current) =>
        current.map((message) => (message.id === answerId ? { ...message, text: message.text + data.token } : message)),
      )
    }

    // The answer is finished: swap the growing bubble for the saved answer.
    function handleDone(data: { questionId: string; message: ServerMessage }) {
      const answerId = `answer-${data.questionId}`
      const answer = toChatMessage(data.message, myUserId)

      setMessages((current) => {
        const hasBubble = current.some((message) => message.id === answerId)

        if (!hasBubble) {
          return [...current, answer] // we joined while the agent was answering
        }
        return current.map((message) => (message.id === answerId ? answer : message))
      })
    }

    // Something went wrong: show the error in the answer bubble (or as a grey line).
    function handleError(data: { questionId: string; error: string }) {
      const answerId = `answer-${data.questionId}`

      if (!data.questionId) {
        const errorLine: ChatMessage = {
          id: `error-${Date.now()}`, sender: '', initials: '', role: 'system', time: currentTime(), note: '', text: data.error,
        }
        setMessages((current) => [...current, errorLine])
        return
      }

      setMessages((current) =>
        current.map((message) => (message.id === answerId ? { ...message, text: data.error } : message)),
      )
    }

    socket.on('agent:question', handleQuestion)
    socket.on('agent:token', handleToken)
    socket.on('agent:done', handleDone)
    socket.on('agent:error', handleError)

    // Runs when the tab closes (or the agent is sent away): stop listening.
    return () => {
      socket.off('agent:question', handleQuestion)
      socket.off('agent:token', handleToken)
      socket.off('agent:done', handleDone)
      socket.off('agent:error', handleError)
    }
  }, [groupId, myUserId])

  // Runs when a different file goes on the main screen: show its name in the file tag.
  useEffect(() => {
    setFileName('')
    setIsFileAttached(true)

    if (shownFileId) {
      loadFileName(shownFileId)
    }
  }, [shownFileId])

  // Runs every time the messages change (a new message, or new words from the agent).
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  async function loadOldMessages() {
    try {
      const oldMessages: ServerMessage[] = await apiRequest(`/groups/${groupId}/messages?channel=AGENT`)
      setMessages(oldMessages.map((message) => toChatMessage(message, myUserId)))
      setLoadText('')
    } catch (error) {
      if (error instanceof Error) {
        setLoadText(error.message)
      }
    }
  }

  // There is no "get one file" request, so we take the name from the group's file list.
  async function loadFileName(fileId: string) {
    try {
      const files: Material[] = await apiRequest(`/groups/${groupId}/materials`)
      const file = files.find((item) => item.id === fileId)
      setFileName(file ? file.fileName : '')
    } catch {
      setFileName('') // no tag; the question can still be asked
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    setInput(event.target.value)
  }

  function removeFile() {
    setIsFileAttached(false)
  }

  function attachFile() {
    setIsFileAttached(true)
  }

  // Sends a question to the backend. The answer comes back through the listeners above.
  function askQuestion(text: string) {
    if (!text.trim() || isAgentBusy) {
      return
    }

    getSocket().emit('agent:ask', {
      groupId: groupId,
      question: text.trim(),
      withoutMaterial: !isFileAttached, // true = don't read the file on the main screen
    })
    setInput('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page
    askQuestion(input)
  }

  return (
    <>
      <div className="chat-messages">
        {loadText && <p className="chat-empty">{loadText}</p>}
        {!loadText && messages.length === 0 && (
          <p className="chat-empty">Ask the Study agent about the file on the main screen, or anything you are studying.</p>
        )}
        {messages.map((message) => (
          <ChatBubble key={message.id} message={message} />
        ))}
        {isAgentBusy && (
          <p className="typing">
            <span className="typing-dots"><span /><span /><span /></span>
            Study agent is answering…
          </p>
        )}
        <div ref={chatBottomRef} />
      </div>

      <div className="ask-row">
        <form className="ask-box" onSubmit={handleSubmit}>
          {fileName && isFileAttached && (
            <span className="file-chip" title="The agent will read this file">
              {fileName}
              <button type="button" onClick={removeFile} aria-label="Ask without this file">×</button>
            </span>
          )}
          {fileName && !isFileAttached && (
            <button type="button" className="file-chip file-chip-off" onClick={attachFile}>+ {fileName}</button>
          )}
          <input
            value={input}
            onChange={handleInputChange}
            placeholder={isAgentBusy ? 'Wait for the answer…' : 'Ask about the file, the topic, anything…'}
            aria-label="Ask the Study agent"
            maxLength={2000}
          />
          <button type="submit" className="ask-button" disabled={isAgentBusy}>Ask</button>
        </form>

        <QuickButtons disabled={isAgentBusy} onPick={askQuestion} />
      </div>
    </>
  )
}

export default AgentChat
