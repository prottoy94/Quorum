import { useState } from 'react'
import { formatTime } from '@/lib/time'
import {
  MicIcon, MicOffIcon, CameraIcon, CameraOffIcon, ScreenIcon,
  NotesIcon, FolderIcon, BotIcon, InviteIcon, LeaveIcon,
} from '@/components/Icons'

type TopBarProps = {
  groupName: string
  startedAt: string
  onlineCount: number
  memberCount: number
  isAgentOn: boolean
  openDrawer: string // 'notes', 'files' or '' (that button looks pressed)
  onNotesClick: () => void
  onFilesClick: () => void
  onAgentButtonClick: () => void
  onLeave: () => void
}

// The white bar at the top of the Live Room.
// Left: group name and session time. Middle: room controls. Right: you, invite, leave.
function TopBar({
  groupName, startedAt, onlineCount, memberCount, isAgentOn,
  openDrawer, onNotesClick, onFilesClick, onAgentButtonClick, onLeave,
}: TopBarProps) {
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOn, setIsCameraOn] = useState(false)

  function toggleMic() {
    setIsMuted(!isMuted)
  }

  function toggleCamera() {
    setIsCameraOn(!isCameraOn)
  }

  return (
    <header className="room-top-bar">
      <div className="room-title">
        <span className="logo">quorum</span>
        <span className="divider" />
        <div>
          <p className="group-name">{groupName}</p>
          <p className="live-line">
            <span className="live-dot" />
            <span className="live-word">Live</span>
            <span className="live-info">
              {startedAt && ` · started ${formatTime(startedAt)}`} · {onlineCount} of {memberCount} here
            </span>
          </p>
        </div>
      </div>

      <div className="room-controls">
        <button className="icon-button" onClick={toggleMic} aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}>
          {isMuted ? <MicOffIcon /> : <MicIcon />}
        </button>
        <button className="icon-button" onClick={toggleCamera} aria-label={isCameraOn ? 'Turn camera off' : 'Turn camera on'}>
          {isCameraOn ? <CameraIcon /> : <CameraOffIcon />}
        </button>

        <span className="control-divider" />

        <button className="control-button"><ScreenIcon /> Share screen</button>
        <button className={openDrawer === 'notes' ? 'control-button pressed' : 'control-button'} onClick={onNotesClick}>
          <NotesIcon /> Notes
        </button>
        <button className={openDrawer === 'files' ? 'control-button pressed' : 'control-button'} onClick={onFilesClick}>
          <FolderIcon /> Files
        </button>
        <button className={isAgentOn ? 'control-button agent-on' : 'control-button'} onClick={onAgentButtonClick}>
          <BotIcon /> {isAgentOn ? 'Study agent · on' : 'Bring Study agent'}
        </button>
      </div>

      <div className="room-actions">
        <div className="you-box">You</div>
        <button className="invite-button"><InviteIcon /> Invite</button>
        <button className="leave-button" onClick={onLeave}><LeaveIcon /> Leave</button>
      </div>
    </header>
  )
}

export default TopBar
