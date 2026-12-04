import StudyAgent from '@/components/StudyAgent'

// The home page. For now it only shows the Study Agent panel,
// so we can test the agent before the full live room is built.
function HomePage() {
  return (
    <>
      <header className="top-bar">
        <span className="logo">quorum</span>
        <span className="divider" />
        <div>
          <p className="group-name">Thermodynamics Crew</p>
          <p className="group-info">Study agent test page</p>
        </div>
      </header>

      <main className="page">
        <StudyAgent />
      </main>
    </>
  )
}

export default HomePage
