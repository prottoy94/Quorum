import ReactMarkdown from 'react-markdown'
import { BotIcon } from '@/components/Icons'

// One chat message.
// role "student" = another member (left), "me" = you (right), "agent" = the Study agent (left),
// "system" = a small grey line in the middle, like "Nadia brought the Study Agent into the room".
export type ChatMessage = {
  id: string
  sender: string
  initials: string
  role: 'student' | 'me' | 'agent' | 'system'
  time: string
  note: string
  text: string
}

type ChatBubbleProps = {
  message: ChatMessage
}

function ChatBubble({ message }: ChatBubbleProps) {
  if (message.role === 'system') {
    return <p className="system-line">{message.text} · {message.time}</p>
  }

  if (message.role === 'me') {
    return (
      <div className="chat-row my-row">
        <div className="chat-content">
          <p className="chat-meta">{message.note && `${message.note} · `}{message.time} · <strong>You</strong></p>
          <div className="chat-bubble my-bubble">{message.text}</div>
        </div>
      </div>
    )
  }

  if (message.role === 'agent') {
    return (
      <div className="chat-row">
        <span className="avatar agent-avatar"><BotIcon size={15} /></span>
        <div className="chat-content">
          <p className="chat-meta"><strong>Study agent</strong> · {message.time}{message.note && ` · ${message.note}`}</p>
          <div className="chat-bubble agent-bubble">
            {message.text ? <ReactMarkdown>{message.text}</ReactMarkdown> : <p className="waiting">…</p>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="chat-row">
      <span className="avatar">{message.initials}</span>
      <div className="chat-content">
        <p className="chat-meta"><strong>{message.sender}</strong> · {message.time}{message.note && ` · ${message.note}`}</p>
        <div className="chat-bubble student-bubble">{message.text}</div>
      </div>
    </div>
  )
}

export default ChatBubble
