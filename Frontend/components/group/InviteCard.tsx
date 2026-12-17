import { useState } from 'react'

type InviteCardProps = {
  inviteCode: string
  memberCount: number
  maxMembers: number
}

// Shows the group's invite code. Friends type this code on their Dashboard to join.
function InviteCard({ inviteCode, memberCount, maxMembers }: InviteCardProps) {
  const [copyText, setCopyText] = useState('Copy')

  const spotsLeft = maxMembers - memberCount

  async function copyCode() {
    await navigator.clipboard.writeText(inviteCode)
    setCopyText('Copied!')
    setTimeout(() => setCopyText('Copy'), 2000) // change the button back after 2 seconds
  }

  return (
    <section className="box invite-card">
      <p className="small-label">INVITE CODE</p>

      <div className="invite-row">
        <span className="invite-code">{inviteCode}</span>
        <button className="soft-button" onClick={copyCode}>{copyText}</button>
      </div>

      {spotsLeft > 0 ? (
        <p className="page-note">{memberCount} of {maxMembers} members · {spotsLeft} spots left</p>
      ) : (
        <p className="page-note">The group is full ({memberCount} of {maxMembers}).</p>
      )}
    </section>
  )
}

export default InviteCard
