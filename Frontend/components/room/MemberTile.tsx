import type { RoomMember } from '@/lib/types'
import { makeInitials } from '@/lib/names'

type MemberTileProps = {
  member: RoomMember | null // null = nobody sits here yet
}

// One member's tile. Until video is added (Phase 6), it shows the member's initials.
//  - In the room:      bright tile, green dot top right (green = camera off).
//  - Not in the room:  faded tile with "away" top right.
//  - No member:        an empty seat, waiting for someone to join the group.
function MemberTile({ member }: MemberTileProps) {
  if (!member) {
    return (
      <div className="member-tile empty-seat">
        <span className="empty-seat-text">Empty seat</span>
      </div>
    )
  }

  if (!member.online) {
    return (
      <div className="member-tile away">
        <span className="initials">{makeInitials(member.name)}</span>
        <span className="away-label">away</span>
        <span className="member-name">{member.name}</span>
      </div>
    )
  }

  return (
    <div className="member-tile">
      <span className="initials">{makeInitials(member.name)}</span>
      <span className="camera-dot camera-off" title="Camera off" />
      <span className="member-name">{member.name}</span>
    </div>
  )
}

export default MemberTile
