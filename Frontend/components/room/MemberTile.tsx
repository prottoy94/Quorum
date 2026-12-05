import type { Member } from '@/lib/roomData'
import { MicIcon, MicOffIcon } from '@/components/Icons'

type MemberTileProps = {
  member: Member
}

// One member's video tile. Until video is added, it shows the member's initials.
// Top right dot: red = camera on, green = camera off.
// Bottom right badge: the microphone (red when muted).
function MemberTile({ member }: MemberTileProps) {
  return (
    <div className={member.isSpeaking ? 'member-tile speaking' : 'member-tile'}>
      <span className="initials">{member.initials}</span>

      <span
        className={member.isCameraOn ? 'camera-dot camera-on' : 'camera-dot camera-off'}
        title={member.isCameraOn ? 'Camera on' : 'Camera off'}
      />

      <span className="member-name">{member.name}</span>

      <span
        className={member.isMuted ? 'mic-badge muted' : 'mic-badge'}
        title={member.isMuted ? 'Muted' : 'Microphone on'}
      >
        {member.isMuted ? <MicOffIcon size={15} /> : <MicIcon size={15} />}
      </span>
    </div>
  )
}

export default MemberTile
