'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { getUser } from '@/lib/auth'
import type { GroupDetails, GroupMember, Material, NoteSummary } from '@/lib/types'
import AppTopBar from '@/components/AppTopBar'
import InviteCard from './InviteCard'
import MemberList from './MemberList'
import NotesList from './NotesList'
import FilesList from './FilesList'
import './group.css'

type GroupHomeProps = {
  groupId: string
}

// The home page of one group: the way into the Live Room, the notes and files,
// the invite code and the members.
function GroupHome({ groupId }: GroupHomeProps) {
  const router = useRouter()
  const [myUserId, setMyUserId] = useState('')
  const [group, setGroup] = useState<GroupDetails | null>(null)
  const [notes, setNotes] = useState<NoteSummary[]>([])
  const [files, setFiles] = useState<Material[]>([])
  const [errorMessage, setErrorMessage] = useState('')

  // Runs when the page opens.
  useEffect(() => {
    const user = getUser()

    // Not logged in? Go to the Log in page.
    if (!user) {
      router.replace('/login')
      return
    }

    setMyUserId(user.id)
    loadGroupHome()
  }, [groupId])

  // Gets the group, its shared notes and its files from the backend.
  async function loadGroupHome() {
    try {
      const groupDetails: GroupDetails = await apiRequest(`/groups/${groupId}`)
      setGroup(groupDetails)

      const groupNotes: NoteSummary[] = await apiRequest(`/groups/${groupId}/notes`)
      setNotes(groupNotes)

      const groupFiles: Material[] = await apiRequest(`/groups/${groupId}/materials`)
      setFiles(groupFiles)
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message) // for example "You are not a member of this group"
      }
    }
  }

  // Only the owner sees the Remove button.
  async function removeMember(member: GroupMember) {
    const isSure = window.confirm(`Remove ${member.name} from the group?`)
    if (!isSure) {
      return
    }

    try {
      await apiRequest(`/groups/${groupId}/members/${member.userId}`, 'DELETE')
      loadGroupHome() // load the group again to show the new member list
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message)
      }
    }
  }

  async function leaveGroup() {
    const isSure = window.confirm('Leave this group? You can join again later with the invite code.')
    if (!isSure) {
      return
    }

    try {
      await apiRequest(`/groups/${groupId}/members/${myUserId}`, 'DELETE')
      router.push('/') // back to the Dashboard
    } catch (error) {
      if (error instanceof Error) {
        setErrorMessage(error.message) // for example, the owner can't leave while others remain
      }
    }
  }

  // Still loading, or the group could not be opened.
  if (!group) {
    return (
      <div className="app-page">
        <AppTopBar />
        <main>
          {errorMessage ? <p className="page-error">{errorMessage}</p> : <p className="page-note">Loading the group…</p>}
          <Link href="/" className="soft-button back-button">← Back to my groups</Link>
        </main>
      </div>
    )
  }

  return (
    <div className="app-page">
      <AppTopBar />

      <main>
        <nav className="breadcrumb">
          <Link href="/">My groups</Link> / <span>{group.name}</span>
        </nav>

        <div>
          <h1>{group.name}</h1>
          <p className="group-description">{group.description || 'No description yet.'}</p>
        </div>

        {errorMessage && <p className="page-error">{errorMessage}</p>}

        <section className="room-banner">
          <div>
            <p className="room-banner-title">Study room</p>
            <p className="room-banner-text">Talk, share notes on one screen and ask the Study agent together.</p>
          </div>
          <Link href={`/room/${group.id}`} className="yellow-button">Join live session</Link>
        </section>

        <div className="group-columns">
          <div className="group-main-column">
            <NotesList notes={notes} />
            <FilesList files={files} />
          </div>

          <aside className="group-side-column">
            <InviteCard
              inviteCode={group.inviteCode}
              memberCount={group.members.length}
              maxMembers={group.maxMembers}
            />
            <MemberList
              members={group.members}
              myUserId={myUserId}
              isOwner={group.myRole === 'OWNER'}
              onRemove={removeMember}
              onLeave={leaveGroup}
            />
          </aside>
        </div>
      </main>
    </div>
  )
}

export default GroupHome
