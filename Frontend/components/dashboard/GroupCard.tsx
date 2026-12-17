import Link from 'next/link'
import type { GroupSummary } from '@/lib/types'

type GroupCardProps = {
  group: GroupSummary
}

// One group on the Dashboard. Clicking it opens the group's home page.
function GroupCard({ group }: GroupCardProps) {
  return (
    <Link href={`/groups/${group.id}`} className="group-card">
      <div className="group-card-top">
        <span className="group-tag">{group.myRole === 'OWNER' ? 'OWNER' : 'MEMBER'}</span>
        <span className="group-members">{group.memberCount} of 5 members</span>
      </div>

      <p className="group-card-name">{group.name}</p>
      <p className="group-card-description">{group.description || 'No description yet.'}</p>

      <p className="group-card-open">Open group →</p>
    </Link>
  )
}

export default GroupCard
