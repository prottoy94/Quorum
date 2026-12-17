'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser } from '@/lib/auth'
import type { GroupSummary } from '@/lib/types'
import AppTopBar from '@/components/AppTopBar'
import GroupCard from './GroupCard'
import JoinGroupForm from './JoinGroupForm'
import CreateGroupForm from './CreateGroupForm'
import './dashboard.css'

// The Dashboard: your groups, "Join with a code" and "New group".
function Dashboard() {
  const router = useRouter()
  const [userName, setUserName] = useState('')
  const [groups, setGroups] = useState<GroupSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  // Runs once when the page opens.
  useEffect(() => {
    const user = getUser()

    // Not logged in? Go to the Log in page.
    if (!user) {
      router.replace('/login')
      return
    }

    setUserName(user.name)
    loadGroups()
  }, [])

  async function loadGroups() {
    try {
      const myGroups: GroupSummary[] = await apiRequest('/groups')
      setGroups(myGroups)
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message)
      }
    }
    setIsLoading(false)
  }

  function openCreateForm() {
    setIsCreating(true)
  }

  function closeCreateForm() {
    setIsCreating(false)
  }

  return (
    <div className="app-page">
      <AppTopBar />

      <main>
        <div className="dashboard-header">
          <div>
            <h1>Hello, {userName}</h1>
            <p className="dashboard-intro">Pick a group to study with, or start a new one.</p>
          </div>

          <div className="dashboard-actions">
            <JoinGroupForm />
            <button className="dark-button" onClick={openCreateForm}>+ New group</button>
          </div>
        </div>

        {isCreating && <CreateGroupForm onCancel={closeCreateForm} />}

        <h2 className="section-title">Your groups</h2>

        {isLoading && <p className="page-note">Loading your groups…</p>}
        {errorMessage && <p className="page-error">{errorMessage}</p>}

        {!isLoading && !errorMessage && groups.length === 0 && (
          <p className="page-note">
            You are not in any group yet. Join one with an invite code, or press &quot;New group&quot;.
          </p>
        )}

        <div className="group-grid">
          {groups.map((group) => (
            <GroupCard key={group.id} group={group} />
          ))}
        </div>
      </main>
    </div>
  )
}

export default Dashboard
