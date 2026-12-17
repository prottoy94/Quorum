'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser } from '@/lib/auth'
import { getSocket } from '@/lib/socket'
import type { RoomMember } from '@/lib/types'
import TopBar from './TopBar'
import MemberTile from './MemberTile'
import MainScreen from './MainScreen'
import AgentPanel from './AgentPanel'
import './room.css'

type LiveRoomProps = {
  groupId: string
}

// A group has at most 5 members: you, and 4 others in the tiles.
const TILE_COUNT = 4

// The whole Live Room screen:
//  - top bar
//  - two member tiles on the left, the main screen in the middle, two tiles on the right
//  - the Study agent / Group chat panel at the bottom
function LiveRoom({ groupId }: LiveRoomProps) {
  const router = useRouter()
  const [myUserId, setMyUserId] = useState('')
  const [userName, setUserName] = useState('')
  const [groupName, setGroupName] = useState('Loading…')
  const [startedAt, setStartedAt] = useState('')
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([])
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

    setMyUserId(user.id)
    setUserName(user.name)
    loadRoom()

    const socket = getSocket()

    // Tells the backend "I am in this group's room now".
    function joinRoom() {
      socket.emit('room:join', { groupId: groupId })
    }

    // The backend sends the member list every time someone joins or leaves the room.
    function handlePresence(data: { members: RoomMember[] }) {
      setRoomMembers(data.members)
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

  // How many members are in the room right now.
  const onlineCount = roomMembers.filter((member) => member.online).length

  // The 4 tiles show the OTHER members (you are not in a tile).
  // If the group has fewer than 5 members, the rest of the tiles are empty seats (null).
  const otherMembers = roomMembers.filter((member) => member.userId !== myUserId)
  const seats: (RoomMember | null)[] = []
  for (let index = 0; index < TILE_COUNT; index++) {
    seats.push(otherMembers[index] || null)
  }
  const leftSeats = seats.slice(0, 2)
  const rightSeats = seats.slice(2, 4)

  return (
    <div className="live-room">
      <TopBar
        groupName={groupName}
        startedAt={startedAt}
        onlineCount={onlineCount}
        memberCount={roomMembers.length}
        isAgentOn={isAgentOn}
        onAgentButtonClick={toggleAgent}
        onLeave={leaveRoom}
      />

      {roomMessage && <p className="room-message">{roomMessage}</p>}

      <div className="room-middle">
        <div className="tile-column">
          {leftSeats.map((member, index) => (
            <MemberTile key={member ? member.userId : `empty-left-${index}`} member={member} />
          ))}
        </div>

        <MainScreen />

        <div className="tile-column">
          {rightSeats.map((member, index) => (
            <MemberTile key={member ? member.userId : `empty-right-${index}`} member={member} />
          ))}
        </div>
      </div>

      <AgentPanel
        groupId={groupId}
        myUserId={myUserId}
        userName={userName}
        isAgentOn={isAgentOn}
        onBringAgent={bringAgent}
        onSendAgentAway={sendAgentAway}
      />
    </div>
  )
}

export default LiveRoom
