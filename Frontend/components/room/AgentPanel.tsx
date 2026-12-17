import { useState } from 'react'
import AgentChat from './AgentChat'
import GroupChat from './GroupChat'

type AgentPanelProps = {
  groupId: string
  myUserId: string
  userName: string
  isAgentOn: boolean
  onBringAgent: () => void
  onSendAgentAway: () => void
}

// The panel at the bottom of the Live Room, with two tabs: "Study agent" and "Group chat".
// Both tabs stay on the page all the time; the one you are not looking at is only hidden.
// That way neither chat loses its messages when you switch tabs.
function AgentPanel({ groupId, myUserId, userName, isAgentOn, onBringAgent, onSendAgentAway }: AgentPanelProps) {
  const [activeTab, setActiveTab] = useState('agent')

  // How many group chat messages arrived while you were looking at the other tab.
  const [unreadCount, setUnreadCount] = useState(0)

  function showAgentTab() {
    setActiveTab('agent')
    setUnreadCount(0) // you saw the chat messages before leaving the chat tab
  }

  function showChatTab() {
    setActiveTab('chat')
    setUnreadCount(0) // you are reading them now
  }

  // GroupChat calls this when someone else writes a message.
  function countNewMessage() {
    setUnreadCount((count) => count + 1)
  }

  return (
    <section className="agent-panel">
      <div className="panel-header">
        <div className="tabs">
          <button className={activeTab === 'agent' ? 'tab active' : 'tab'} onClick={showAgentTab}>
            Study agent
          </button>
          <button className={activeTab === 'chat' ? 'tab active' : 'tab'} onClick={showChatTab}>
            Group chat {activeTab !== 'chat' && unreadCount > 0 && <span className="new-count">{unreadCount} new</span>}
          </button>
        </div>

        {activeTab === 'agent' && isAgentOn && (
          <div className="agent-status">
            <span>Agent joined at 14:01</span>
            <button className="send-away" onClick={onSendAgentAway}>Send away</button>
          </div>
        )}
      </div>

      <div className="tab-content" hidden={activeTab !== 'chat'}>
        <GroupChat groupId={groupId} myUserId={myUserId} onNewMessage={countNewMessage} />
      </div>

      <div className="tab-content" hidden={activeTab !== 'agent'}>
        {isAgentOn && <AgentChat userName={userName} />}

        {!isAgentOn && (
          <div className="agent-away">
            <p>The Study agent is not in the room.</p>
            <button className="bring-agent" onClick={onBringAgent}>Bring Study agent</button>
          </div>
        )}
      </div>
    </section>
  )
}

export default AgentPanel
