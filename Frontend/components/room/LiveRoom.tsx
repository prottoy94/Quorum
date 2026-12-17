'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser } from '@/lib/auth'
import { getSocket } from '@/lib/socket'
import type { AgentStatus, RoomMember, Stage } from '@/lib/types'
import TopBar from './TopBar'
import MemberTile from './MemberTile'
import MainScreen from './MainScreen'
import AgentPanel from './AgentPanel'
import NotesDrawer from './NotesDrawer'
import FilesDrawer from './FilesDrawer'
import './room.css'

type LiveRoomProps = {
  groupId: string
}

// A group has at most 5 members: you, and 4 others in the tiles.
const TILE_COUNT = 4

// The whole Live Room screen:
//  - top bar
//  - two member tiles on the left, the main screen in the middle, two tiles on the right
//  - the Notes or Files drawer, when one is open (it covers the right tiles)
//  - the Study agent / Group chat panel at the bottom
function LiveRoom({ groupId }: LiveRoomProps) {
  const router = useRouter()
  const [myUserId, setMyUserId] = useState('')
  const [groupName, setGroupName] = useState('Loading…')
  const [startedAt, setStartedAt] = useState('')
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([])
  const [roomMessage, setRoomMessage] = useState('Joining the room…')
  const [isOwner, setIsOwner] = useState(false)

  // What is on the main screen (null = nothing). The backend tells us when it changes.
  const [stage, setStage] = useState<Stage | null>(null)

  // Which drawer is open: 'notes', 'files', or '' for none.
  const [openDrawer, setOpenDrawer] = useState('')

  // Is the Study agent in the room, and is it answering right now?
  // This is the same for everyone in the room; the backend tells us when it changes.
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({ enabled: false, busy: false })

  // Runs when the page opens, and again if the group changes.
  useEffect(() => {
    const user = getUser()

    // Not logged in? Go to the Log in page.
    if (!user) {
      router.replace('/login')
      return
    }

    setMyUserId(user.id)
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

    // When we join, the backend sends "room:state": what is on the main screen,
    // and whether the Study agent is in the room.
    function handleRoomState(data: { stage: Stage | null; agent: AgentStatus }) {
      setStage(data.stage)
      setAgentStatus(data.agent)
    }

    // After that, it sends "stage:changed" every time someone shows or stops something.
    function handleStageChanged(data: { stage: Stage | null }) {
      setStage(data.stage)
    }

    // And "agent:status" when the agent comes in, leaves, starts or finishes an answer.
    function handleAgentStatus(data: AgentStatus) {
      setAgentStatus({ enabled: data.enabled, busy: data.busy })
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
    socket.on('room:state', handleRoomState)
    socket.on('stage:changed', handleStageChanged)
    socket.on('agent:status', handleAgentStatus)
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
      socket.off('room:state', handleRoomState)
      socket.off('stage:changed', handleStageChanged)
      socket.off('agent:status', handleAgentStatus)
      socket.off('error', handleRoomError)
      socket.off('connect_error', handleConnectError)
    }
  }, [groupId])

  // Gets the group's name and starts the study session (or joins the one already running).
  async function loadRoom() {
    try {
      const group = await apiRequest(`/groups/${groupId}`)
      setGroupName(group.name)
      setIsOwner(group.myRole === 'OWNER')

      const session = await apiRequest(`/groups/${groupId}/sessions/start`, 'POST')
      setStartedAt(session.startedAt)
    } catch (error) {
      if (error instanceof Error) {
        setRoomMessage(error.message)
      }
    }
  }

  // Asks the backend to bring the agent in (true) or send it away (false) for the whole room.
  // We don't change agentStatus here: the backend answers everyone with "agent:status".
  function setAgentInRoom(enabled: boolean) {
    getSocket().emit('agent:toggle', { groupId: groupId, enabled: enabled })
  }

  function toggleAgent() {
    setAgentInRoom(!agentStatus.enabled)
  }

  function bringAgent() {
    setAgentInRoom(true)
  }

  function sendAgentAway() {
    setAgentInRoom(false)
  }

  function toggleNotesDrawer() {
    setOpenDrawer(openDrawer === 'notes' ? '' : 'notes')
  }

  function toggleFilesDrawer() {
    setOpenDrawer(openDrawer === 'files' ? '' : 'files')
  }

  function closeDrawer() {
    setOpenDrawer('')
  }

  // Asks the backend to put a note on the main screen for everyone.
  function showNote(noteId: string) {
    getSocket().emit('stage:show', { groupId: groupId, type: 'note', itemId: noteId })
    closeDrawer()
  }

  // Asks the backend to put a file on the main screen for everyone.
  function showFile(materialId: string) {
    getSocket().emit('stage:show', { groupId: groupId, type: 'material', itemId: materialId })
    closeDrawer()
  }

  function stopSharing() {
    getSocket().emit('stage:clear', { groupId: groupId })
  }

  function closeRoomMessage() {
    setRoomMessage('')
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
        isAgentOn={agentStatus.enabled}
        openDrawer={openDrawer}
        onNotesClick={toggleNotesDrawer}
        onFilesClick={toggleFilesDrawer}
        onAgentButtonClick={toggleAgent}
        onLeave={leaveRoom}
      />

      {roomMessage && (
        <p className="room-message">
          {roomMessage}
          <button className="room-message-close" onClick={closeRoomMessage} aria-label="Close message">×</button>
        </p>
      )}

      <div className="room-middle">
        <div className="tile-column">
          {leftSeats.map((member, index) => (
            <MemberTile key={member ? member.userId : `empty-left-${index}`} member={member} />
          ))}
        </div>

        <MainScreen
          groupId={groupId}
          stage={stage}
          myUserId={myUserId}
          isOwner={isOwner}
          onStopSharing={stopSharing}
        />

        <div className="tile-column">
          {rightSeats.map((member, index) => (
            <MemberTile key={member ? member.userId : `empty-right-${index}`} member={member} />
          ))}
        </div>

        {openDrawer === 'notes' && (
          <NotesDrawer groupId={groupId} myUserId={myUserId} onShowNote={showNote} onClose={closeDrawer} />
        )}

        {openDrawer === 'files' && (
          <FilesDrawer groupId={groupId} onShowFile={showFile} onClose={closeDrawer} />
        )}
      </div>

      <AgentPanel
        groupId={groupId}
        myUserId={myUserId}
        stage={stage}
        isAgentOn={agentStatus.enabled}
        isAgentBusy={agentStatus.busy}
        onBringAgent={bringAgent}
        onSendAgentAway={sendAgentAway}
      />
    </div>
  )
}

export default LiveRoom
