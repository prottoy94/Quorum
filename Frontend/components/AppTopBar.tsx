'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getUser, logout } from '@/lib/auth'
import { closeSocket } from '@/lib/socket'
import './app-page.css'

// The white bar at the top of the Dashboard and Group Home pages:
// the logo, a "My groups" link, your name and a Log out button.
function AppTopBar() {
  const router = useRouter()
  const [userName, setUserName] = useState('')

  // Read the logged-in user once the page is open in the browser.
  useEffect(() => {
    const user = getUser()
    if (user) {
      setUserName(user.name)
    }
  }, [])

  function handleLogout() {
    logout()
    closeSocket()
    router.push('/login')
  }

  return (
    <header className="app-top-bar">
      <div className="app-top-bar-left">
        <Link href="/" className="logo">quorum</Link>
        <Link href="/" className="nav-link">My groups</Link>
      </div>

      <div className="app-top-bar-right">
        <span className="user-box">{userName}</span>
        <button className="logout-button" onClick={handleLogout}>Log out</button>
      </div>
    </header>
  )
}

export default AppTopBar
