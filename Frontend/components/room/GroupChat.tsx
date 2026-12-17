import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { apiRequest } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { makeInitials } from '@/lib/names'
import { formatTime } from '@/lib/time'
import type { ServerMessage } from '@/lib/types'
import ChatBubble, { type ChatMessage } from './ChatBubble'

type GroupChatProps = {
  groupId: string
  myUserId: string
  onNewMessage: () => void // tells the panel "someone else wrote a message" (for the "new" count)
}

// Turns a message from the backend into the shape ChatBubble shows.
function toChatMessage(message: ServerMessage, myUserId: string): ChatMessage {
  const senderName = message.user ? message.user.name : 'Someone'
  const isMine = message.user !== null && message.user.id === myUserId

  return {
    id: message.id,
    sender: senderName,
    initials: makeInitials(senderName),
    role: isMine ? 'me' : 'student',
    time: formatTime(message.createdAt),
    note: '',
    text: message.content,
  }
}

// The "Group chat" tab: messages between the members of the room.
//  1. When it opens, it loads the old messages.
//  2. Sending a message goes to the backend ("chat:send").
//  3. The backend sends every new message to everyone in the room ("chat:new"),
//     including the person who wrote it. So we only add messages when they come back.
function GroupChat({ groupId, myUserId, onNewMessage }: GroupChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [statusText, setStatusText] = useState('Loading messages…')

  // An empty div at the bottom of the chat. We scroll to it so the newest message is visible.
  const chatBottomRef = useRef<HTMLDivElement>(null)

  // Runs when the chat opens (we need to know who "me" is first).
  useEffect(() => {
    if (!myUserId) {
      return
    }

    loadOldMessages()

    const socket = getSocket()

    // A new message from anyone in the room.
    function handleNewMessage(data: { message: ServerMessage }) {
      const newMessage = toChatMessage(data.message, myUserId)
      setMessages((current) => [...current, newMessage])

      if (newMessage.role !== 'me') {
        onNewMessage()
      }
    }

    socket.on('chat:new', handleNewMessage)

    // Runs when you leave the room: stop listening.
    return () => {
      socket.off('chat:new', handleNewMessage)
    }
  }, [groupId, myUserId])

  // Runs every time a new message is added.
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  async function loadOldMessages() {
    try {
      const oldMessages: ServerMessage[] = await apiRequest(`/groups/${groupId}/messages?channel=CHAT`)
      setMessages(oldMessages.map((message) => toChatMessage(message, myUserId)))
      setStatusText('')
    } catch (error) {
      if (error instanceof Error) {
        setStatusText(error.message)
      }
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    setInput(event.target.value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    if (!input.trim()) {
      return
    }

    getSocket().emit('chat:send', { groupId: groupId, content: input.trim() })
    setInput('')
  }

  return (
    <>
      <div className="chat-messages">
        {statusText && <p className="chat-empty">{statusText}</p>}
        {!statusText && messages.length === 0 && (
          <p className="chat-empty">No messages yet. Say hi to your group!</p>
        )}
        {messages.map((message) => (
          <ChatBubble key={message.id} message={message} />
        ))}
        <div ref={chatBottomRef} />
      </div>

      <div className="ask-row">
        <form className="ask-box" onSubmit={handleSubmit}>
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Message the group…"
            aria-label="Message the group"
            maxLength={2000}
          />
          <button type="submit" className="ask-button">Send</button>
        </form>
      </div>
    </>
  )
}

export default GroupChat
