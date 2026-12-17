import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'

// The error message for each field. Only invalid fields have one.
type CreateGroupErrors = {
  name?: string
  description?: string
}

// Checks the fields with the same rules as the backend.
// If the returned object is empty, the form is valid.
function validate(name: string, description: string): CreateGroupErrors {
  const errors: CreateGroupErrors = {}

  if (name.trim().length < 2) {
    errors.name = 'Group name must be at least 2 characters.'
  } else if (name.trim().length > 60) {
    errors.name = 'Group name can be at most 60 characters.'
  }

  if (description.length > 300) {
    errors.description = 'Description can be at most 300 characters.'
  }

  return errors
}

type CreateGroupFormProps = {
  onCancel: () => void
}

// The form to make a new study group. You become its owner.
function CreateGroupForm({ onCancel }: CreateGroupFormProps) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<CreateGroupErrors>({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    setName(event.target.value)
  }

  function handleDescriptionChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setDescription(event.target.value)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    const newErrors = validate(name, description)
    setErrors(newErrors)
    setServerError('')

    if (Object.keys(newErrors).length > 0) {
      return // there are errors, so do not send anything
    }

    setIsLoading(true)

    try {
      // The backend answers with the new group, including its invite code.
      const group = await apiRequest('/groups', 'POST', {
        name: name.trim(),
        description: description.trim() || undefined, // leave it out when empty
      })
      router.push(`/groups/${group.id}`) // open the new group to see its invite code
    } catch (error) {
      if (error instanceof Error) {
        setServerError(error.message)
      }
      setIsLoading(false)
    }
  }

  return (
    <form className="create-form" onSubmit={handleSubmit} noValidate>
      <h2>Start a new group</h2>

      <label>
        Group name
        <input value={name} onChange={handleNameChange} placeholder="For example: Thermodynamics Crew" />
      </label>
      {errors.name && <p className="form-error">{errors.name}</p>}

      <label>
        Description (optional)
        <textarea
          value={description}
          onChange={handleDescriptionChange}
          placeholder="What will you study together?"
          rows={3}
        />
      </label>
      {errors.description && <p className="form-error">{errors.description}</p>}

      {serverError && <p className="form-error">{serverError}</p>}

      <div className="form-buttons">
        <button type="submit" className="dark-button" disabled={isLoading}>
          {isLoading ? 'Creating…' : 'Create group'}
        </button>
        <button type="button" className="soft-button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export default CreateGroupForm
