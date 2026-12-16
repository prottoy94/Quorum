'use client'

import { useState, type ChangeEvent, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { saveLogin } from '@/lib/auth'

// All the values the form collects.
type RegisterData = {
  name: string
  email: string
  password: string
  confirmPassword: string
}

// The error message for each field. Only invalid fields have one.
type RegisterErrors = {
  name?: string
  email?: string
  password?: string
  confirmPassword?: string
}

const emptyForm: RegisterData = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
}

// Checks every field and returns the error messages.
// The rules are the same as the backend's, so the user sees the problem before sending.
function validate(data: RegisterData): RegisterErrors {
  const errors: RegisterErrors = {}

  if (data.name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.'
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.email = 'Please enter a valid email address.'
  }

  if (data.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  }

  if (data.confirmPassword !== data.password) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  return errors
}

function RegisterForm() {
  const router = useRouter()
  const [formData, setFormData] = useState<RegisterData>(emptyForm)
  const [errors, setErrors] = useState<RegisterErrors>({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Saves the new value of one field.
  function updateField(field: keyof RegisterData, value: string) {
    setFormData({ ...formData, [field]: value })
  }

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    updateField('name', event.target.value)
  }

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    updateField('email', event.target.value)
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>) {
    updateField('password', event.target.value)
  }

  function handleConfirmPasswordChange(event: ChangeEvent<HTMLInputElement>) {
    updateField('confirmPassword', event.target.value)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    const newErrors = validate(formData)
    setErrors(newErrors)
    setServerError('')

    if (Object.keys(newErrors).length > 0) {
      return // there are errors, so do not send anything
    }

    setIsLoading(true)

    try {
      // confirmPassword is only for this form, the backend does not need it.
      const data = await apiRequest('/auth/register', 'POST', {
        name: formData.name,
        email: formData.email,
        password: formData.password,
      })
      saveLogin(data.token, data.user) // a new account is logged in straight away
      router.push('/')
    } catch (error) {
      if (error instanceof Error) {
        setServerError(error.message)
      }
    }

    setIsLoading(false)
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <h2>Create your account</h2>
      <p className="form-intro">It takes a minute. Then make a group or join one.</p>

      <label>
        Full name
        <input value={formData.name} onChange={handleNameChange} placeholder="How your group will see you" />
      </label>
      {errors.name && <p className="error">{errors.name}</p>}

      <label>
        Email
        <input type="email" value={formData.email} onChange={handleEmailChange} placeholder="you@university.edu" />
      </label>
      {errors.email && <p className="error">{errors.email}</p>}

      <label>
        Password
        <input type="password" value={formData.password} onChange={handlePasswordChange} placeholder="At least 8 characters" />
      </label>
      {errors.password && <p className="error">{errors.password}</p>}

      <label>
        Confirm password
        <input type="password" value={formData.confirmPassword} onChange={handleConfirmPasswordChange} />
      </label>
      {errors.confirmPassword && <p className="error">{errors.confirmPassword}</p>}

      {serverError && <p className="server-error">{serverError}</p>}

      <button type="submit" className="dark-button" disabled={isLoading}>
        {isLoading ? 'Creating account…' : 'Create account'}
      </button>

      <p className="switch-text">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </form>
  )
}

export default RegisterForm
