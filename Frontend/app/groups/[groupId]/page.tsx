import GroupHome from '@/components/group/GroupHome'

type GroupPageProps = {
  params: Promise<{ groupId: string }>
}

// The home page of one group: http://localhost:3000/groups/<groupId>
async function GroupPage({ params }: GroupPageProps) {
  const { groupId } = await params
  return <GroupHome groupId={groupId} />
}

export default GroupPage
