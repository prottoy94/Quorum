import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'

// A small form: type the 6-letter invite code a friend gave you and join their group.
function JoinGroupForm() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  function handleCodeChange(event: ChangeEvent<HTMLInputElement>) {
    setCode(event.target.value.toUpperCase()) // invite codes are always capital letters
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    if (code.trim().length !== 6) {
      setError('The invite code has 6 letters.')
      return
    }

    setError('')
    setIsLoading(true)

    try {
      // The backend answers with the group you joined: { id, name }.
      const group = await apiRequest('/groups/join', 'POST', { inviteCode: code.trim() })
      router.push(`/groups/${group.id}`) // open the group you just joined
    } catch (error) {
      if (error instanceof Error) {
        setError(error.message) // for example "Invalid invite code" or "This group is full"
      }
      setIsLoading(false)
    }
  }

  return (
    <form className="join-form" onSubmit={handleSubmit} noValidate>
      <label htmlFor="invite-code">Invite code</label>
      <input
        id="invite-code"
        value={code}
        onChange={handleCodeChange}
        placeholder="K7P2QX"
        maxLength={6}
      />
      <button type="submit" className="soft-button" disabled={isLoading}>
        {isLoading ? 'Joining…' : 'Join'}
      </button>
      {error && <p className="form-error">{error}</p>}
    </form>
  )
}

export default JoinGroupForm
