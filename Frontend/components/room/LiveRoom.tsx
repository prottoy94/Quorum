'use client'

import { useState } from 'react'
import { leftMembers, rightMembers } from '@/lib/roomData'
import TopBar from './TopBar'
import MemberTile from './MemberTile'
import MainScreen from './MainScreen'
import AgentPanel from './AgentPanel'
import './room.css'

// The whole Live Room screen:
//  - top bar
//  - two member tiles on the left, the main screen in the middle, two tiles on the right
//  - the Study agent / Group chat panel at the bottom
function LiveRoom() {
  // Is the Study agent in the room? The top bar button and the panel both change it.
  const [isAgentOn, setIsAgentOn] = useState(true)

  function toggleAgent() {
    setIsAgentOn(!isAgentOn)
  }

  function bringAgent() {
    setIsAgentOn(true)
  }

  function sendAgentAway() {
    setIsAgentOn(false)
  }

  return (
    <div className="live-room">
      <TopBar isAgentOn={isAgentOn} onAgentButtonClick={toggleAgent} />

      <div className="room-middle">
        <div className="tile-column">
          {leftMembers.map((member) => (
            <MemberTile key={member.name} member={member} />
          ))}
        </div>

        <MainScreen />

        <div className="tile-column">
          {rightMembers.map((member) => (
            <MemberTile key={member.name} member={member} />
          ))}
        </div>
      </div>

      <AgentPanel isAgentOn={isAgentOn} onBringAgent={bringAgent} onSendAgentAway={sendAgentAway} />
    </div>
  )
}

export default LiveRoom
