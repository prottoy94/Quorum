import LiveRoom from '@/components/room/LiveRoom'

type RoomPageProps = {
  params: Promise<{ groupId: string }>
}

// The Live Room of one group: http://localhost:3000/room/<groupId>
// [groupId] in the folder name means this part of the address can be any group's id.
async function RoomPage({ params }: RoomPageProps) {
  const { groupId } = await params
  return <LiveRoom groupId={groupId} />
}

export default RoomPage
