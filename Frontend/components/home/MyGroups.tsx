'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser, logout } from '@/lib/auth'
import { closeSocket } from '@/lib/socket'
import '@/components/auth/auth.css'

// One group, as the backend sends it from GET /groups.
type Group = {
  id: string
  name: string
  memberCount: number
}

// A simple home page: your groups, each with a link to its Live Room.
// (The full Dashboard from the design comes in the next phase.)
function MyGroups() {
  const router = useRouter()
  const [userName, setUserName] = useState('')
  const [groups, setGroups] = useState<Group[]>([])
  const [message, setMessage] = useState('Loading your groups…')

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
      const myGroups: Group[] = await apiRequest('/groups')
      setGroups(myGroups)

      if (myGroups.length === 0) {
        setMessage('You are not in any group yet.')
      } else {
        setMessage('')
      }
    } catch (error) {
      if (error instanceof Error) {
        setMessage(error.message)
      }
    }
  }

  function handleLogout() {
    logout()
    closeSocket()
    router.push('/login')
  }

  return (
    <div className="auth-page">
      <header className="auth-top-bar">
        <span className="logo">quorum</span>
        <span className="top-link">Logged in as <strong>{userName}</strong></span>
      </header>

      <div className="home-box">
        <h2>Your groups</h2>

        {message && <p className="home-note">{message}</p>}

        <div className="group-list">
          {groups.map((group) => (
            <Link key={group.id} href={`/room/${group.id}`} className="group-item">
              <span className="group-item-name">{group.name}</span>
              <span className="group-item-info">{group.memberCount} of 5 members · Open room →</span>
            </Link>
          ))}
        </div>

        <button className="text-button" onClick={handleLogout}>Log out</button>
      </div>
    </div>
  )
}

export default MyGroups
