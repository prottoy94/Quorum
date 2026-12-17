import type { Stage } from '@/lib/types'
import ScreenHeader from './ScreenHeader'
import NoteScreen from './NoteScreen'
import FileScreen from './FileScreen'

type MainScreenProps = {
  groupId: string
  stage: Stage | null // what is on the main screen (null = nothing)
  myUserId: string
  isOwner: boolean
  onStopSharing: () => void
}

// The big screen in the middle. Everyone in the room sees the same thing here.
// It only decides WHAT to show; NoteScreen and FileScreen do the showing.
function MainScreen({ groupId, stage, myUserId, isOwner, onStopSharing }: MainScreenProps) {
  if (!stage) {
    return (
      <main className="main-screen empty-screen">
        <p>Nothing is on the main screen right now.</p>
        <p className="hint">Open Notes or Files at the top to share something with everyone.</p>
      </main>
    )
  }

  const isPresenter = stage.sharedBy.userId === myUserId
  const presenterText = isPresenter ? 'You are presenting' : `${stage.sharedBy.name} is presenting`

  // The presenter and the group owner can take things off the main screen.
  const canStop = isPresenter || isOwner

  // "key" makes React start a fresh NoteScreen / FileScreen when a different item is shown,
  // or when someone else presents the same item (so we start on their page, not our old one).
  const screenKey = `${stage.itemId}-${stage.sharedBy.userId}`

  return (
    <main className="main-screen">
      {stage.type === 'note' && (
        <NoteScreen
          key={screenKey}
          groupId={groupId}
          noteId={stage.itemId}
          isPresenter={isPresenter}
          presenterText={presenterText}
          canStop={canStop}
          onStop={onStopSharing}
        />
      )}

      {stage.type === 'material' && (
        <FileScreen
          key={screenKey}
          groupId={groupId}
          materialId={stage.itemId}
          startPage={stage.page || 1}
          isPresenter={isPresenter}
          presenterName={stage.sharedBy.name}
          presenterText={presenterText}
          canStop={canStop}
          onStop={onStopSharing}
        />
      )}

      {stage.type === 'screen' && (
        <>
          <ScreenHeader tag="SCREEN" title="Screen share" presenterText={presenterText} canStop={canStop} onStop={onStopSharing} />
          <p className="screen-message">Screen sharing comes with video (Phase 6).</p>
        </>
      )}
    </main>
  )
}

export default MainScreen
