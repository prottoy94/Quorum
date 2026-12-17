'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser } from '@/lib/auth'
import { getSocket } from '@/lib/socket'
import { leftMembers, rightMembers } from '@/lib/roomData'
import TopBar from './TopBar'
import MemberTile from './MemberTile'
import MainScreen from './MainScreen'
import AgentPanel from './AgentPanel'
import './room.css'

type LiveRoomProps = {
  groupId: string
}

// One member in the "room:presence" message from the backend.
type PresenceMember = {
  userId: string
  name: string
  online: boolean
}

// The whole Live Room screen:
//  - top bar
//  - two member tiles on the left, the main screen in the middle, two tiles on the right
//  - the Study agent / Group chat panel at the bottom
function LiveRoom({ groupId }: LiveRoomProps) {
  const router = useRouter()
  const [userName, setUserName] = useState('')
  const [groupName, setGroupName] = useState('Loading…')
  const [startedAt, setStartedAt] = useState('')
  const [memberCount, setMemberCount] = useState(0)
  const [onlineCount, setOnlineCount] = useState(0)
  const [roomMessage, setRoomMessage] = useState('Joining the room…')

  // Is the Study agent in the room? The top bar button and the panel both change it.
  const [isAgentOn, setIsAgentOn] = useState(true)

  // Runs when the page opens, and again if the group changes.
  useEffect(() => {
    const user = getUser()

    // Not logged in? Go to the Log in page.
    if (!user) {
      router.replace('/login')
      return
    }

    setUserName(user.name)
    loadRoom()

    const socket = getSocket()

    // Tells the backend "I am in this group's room now".
    function joinRoom() {
      socket.emit('room:join', { groupId: groupId })
    }

    // The backend sends the member list every time someone joins or leaves.
    function handlePresence(data: { members: PresenceMember[] }) {
      const onlineMembers = data.members.filter((member) => member.online)
      setOnlineCount(onlineMembers.length)
      setMemberCount(data.members.length)
      setRoomMessage('') // we are in the room
    }

    // The backend sends an error, for example "You are not a member of this group".
    function handleRoomError(data: { message: string }) {
      setRoomMessage(data.message)
    }

    function handleConnectError() {
      setRoomMessage('Could not connect to the room. Make sure the backend is running.')
    }

    socket.on('connect', joinRoom) // join again if the connection drops and comes back
    socket.on('room:presence', handlePresence)
    socket.on('error', handleRoomError)
    socket.on('connect_error', handleConnectError)

    if (socket.connected) {
      joinRoom()
    }

    // Runs when you leave the page: leave the room and stop listening.
    return () => {
      socket.emit('room:leave', { groupId: groupId })
      socket.off('connect', joinRoom)
      socket.off('room:presence', handlePresence)
      socket.off('error', handleRoomError)
      socket.off('connect_error', handleConnectError)
    }
  }, [groupId])

  // Gets the group's name and starts the study session (or joins the one already running).
  async function loadRoom() {
    try {
      const group = await apiRequest(`/groups/${groupId}`)
      setGroupName(group.name)
      setMemberCount(group.members.length)

      const session = await apiRequest(`/groups/${groupId}/sessions/start`, 'POST')
      setStartedAt(session.startedAt)
    } catch (error) {
      if (error instanceof Error) {
        setRoomMessage(error.message)
      }
    }
  }

  function toggleAgent() {
    setIsAgentOn(!isAgentOn)
  }

  function bringAgent() {
    setIsAgentOn(true)
  }

  function sendAgentAway() {
    setIsAgentOn(false)
  }

  function leaveRoom() {
    router.push(`/groups/${groupId}`) // back to the group's home page; the cleanup above tells the backend we left
  }

  return (
    <div className="live-room">
      <TopBar
        groupName={groupName}
        startedAt={startedAt}
        onlineCount={onlineCount}
        memberCount={memberCount}
        isAgentOn={isAgentOn}
        onAgentButtonClick={toggleAgent}
        onLeave={leaveRoom}
      />

      {roomMessage && <p className="room-message">{roomMessage}</p>}

      <div className="room-middle">
        <div className="tile-column">
          {leftMembers.map((member) => (
            <MemberTile key={member.name} member={member} />
          ))}
        </div>

        <MainScreen />

        <div className="tile-column">
          {rightMembers.map((member) => (
            <MemberTile key={member.name} member={member} />
          ))}
        </div>
      </div>

      <AgentPanel
        userName={userName}
        isAgentOn={isAgentOn}
        onBringAgent={bringAgent}
        onSendAgentAway={sendAgentAway}
      />
    </div>
  )
}

export default LiveRoom
