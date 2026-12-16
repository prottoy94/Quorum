import { useState } from 'react'
import AgentChat from './AgentChat'
import GroupChat from './GroupChat'

type AgentPanelProps = {
  userName: string
  isAgentOn: boolean
  onBringAgent: () => void
  onSendAgentAway: () => void
}

// The panel at the bottom of the Live Room, with two tabs: "Study agent" and "Group chat".
function AgentPanel({ userName, isAgentOn, onBringAgent, onSendAgentAway }: AgentPanelProps) {
  const [activeTab, setActiveTab] = useState('agent')

  function showAgentTab() {
    setActiveTab('agent')
  }

  function showChatTab() {
    setActiveTab('chat')
  }

  return (
    <section className="agent-panel">
      <div className="panel-header">
        <div className="tabs">
          <button className={activeTab === 'agent' ? 'tab active' : 'tab'} onClick={showAgentTab}>
            Study agent
          </button>
          <button className={activeTab === 'chat' ? 'tab active' : 'tab'} onClick={showChatTab}>
            Group chat <span className="new-count">3 new</span>
          </button>
        </div>

        {activeTab === 'agent' && isAgentOn && (
          <div className="agent-status">
            <span>Agent joined at 14:01</span>
            <button className="send-away" onClick={onSendAgentAway}>Send away</button>
          </div>
        )}
      </div>

      {activeTab === 'chat' && <GroupChat userName={userName} />}

      {activeTab === 'agent' && isAgentOn && <AgentChat userName={userName} />}

      {activeTab === 'agent' && !isAgentOn && (
        <div className="agent-away">
          <p>The Study agent is not in the room.</p>
          <button className="bring-agent" onClick={onBringAgent}>Bring Study agent</button>
        </div>
      )}
    </section>
  )
}

export default AgentPanel
