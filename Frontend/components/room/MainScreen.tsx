import { useState } from 'react'

// The big screen in the middle. Everyone in the room sees the same thing here.
// For now it shows an example note that Rahim is presenting.
function MainScreen() {
  const [isSharing, setIsSharing] = useState(true)

  function stopSharing() {
    setIsSharing(false)
  }

  if (!isSharing) {
    return (
      <main className="main-screen empty-screen">
        <p>Nothing is on the main screen right now.</p>
        <p className="hint">Share a note, a file or your screen so everyone can see it.</p>
      </main>
    )
  }

  return (
    <main className="main-screen">
      <div className="screen-header">
        <div className="screen-title">
          <span className="note-tag">NOTE</span>
          <span className="note-name">Newton’s laws — summary</span>
          <span className="presenter">Rahim is presenting</span>
        </div>
        <button className="stop-button" onClick={stopSharing}>Stop sharing</button>
      </div>

      <div className="notebook">
        <div className="notebook-page">
          <h1>Newton’s three laws of motion</h1>
          <p>
            <strong>1. Inertia.</strong> An object stays at rest, or keeps moving in a straight line at
            the same speed, unless a force acts on it.
          </p>
          <p>
            <strong>2. Force.</strong> Force equals mass times acceleration — a heavier object needs
            more force to speed up by the same amount.
          </p>
          <p className="formula">
            <span className="marker">F = m × a</span>
          </p>
          <p>
            <strong>3. Action / reaction.</strong> For every action there is an{' '}
            <span className="marker">equal and opposite reaction</span>.
            <span className="cursor" />
            <span className="cursor-name">Rahim</span>
          </p>
        </div>
      </div>
    </main>
  )
}

export default MainScreen
