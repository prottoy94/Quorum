import type { GroupMember } from '@/lib/types'
import { makeInitials } from '@/lib/names'

type MemberListProps = {
  members: GroupMember[]
  myUserId: string
  isOwner: boolean
  onRemove: (member: GroupMember) => void
  onLeave: () => void
}

// The members of the group.
// The owner can remove other members. Everyone can leave the group.
function MemberList({ members, myUserId, isOwner, onRemove, onLeave }: MemberListProps) {
  return (
    <section className="box">
      <h2 className="box-title">Members</h2>

      <ul className="member-list">
        {members.map((member) => {
          const isMe = member.userId === myUserId

          return (
            <li key={member.userId} className="member-row">
              <span className="member-initials">{makeInitials(member.name)}</span>

              <span className="member-name">
                {member.name} {isMe && <span className="you-label">(you)</span>}
              </span>

              {member.role === 'OWNER' && <span className="owner-tag">OWNER</span>}

              {isOwner && !isMe && (
                <button className="text-button" onClick={() => onRemove(member)}>Remove</button>
              )}
            </li>
          )
        })}
      </ul>

      <button className="text-button leave-link" onClick={onLeave}>Leave group</button>
    </section>
  )
}

export default MemberList
