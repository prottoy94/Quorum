'use client'

import { useState, type ChangeEvent, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiRequest } from '@/lib/api'
import { saveLogin } from '@/lib/auth'

// The error message for each field. Only invalid fields have one.
type LoginErrors = {
  email?: string
  password?: string
}

// Checks the fields and returns the error messages.
// If the returned object is empty, the form is valid.
function validate(email: string, password: string): LoginErrors {
  const errors: LoginErrors = {}

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address.'
  }

  if (!password) {
    errors.password = 'Please enter your password.'
  }

  return errors
}

function LoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<LoginErrors>({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    setEmail(event.target.value)
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>) {
    setPassword(event.target.value)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    const newErrors = validate(email, password)
    setErrors(newErrors)
    setServerError('')

    if (Object.keys(newErrors).length > 0) {
      return // there are errors, so do not send anything
    }

    setIsLoading(true)

    try {
      // The backend answers with { token, user }.
      const data = await apiRequest('/auth/login', 'POST', { email: email, password: password })
      saveLogin(data.token, data.user)
      router.push('/') // go to the home page
    } catch (error) {
      if (error instanceof Error) {
        setServerError(error.message)
      }
    }

    setIsLoading(false)
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <h2>Welcome back</h2>
      <p className="form-intro">Log in to get back to your study groups.</p>

      <label>
        Email
        <input type="email" value={email} onChange={handleEmailChange} placeholder="you@university.edu" />
      </label>
      {errors.email && <p className="error">{errors.email}</p>}

      <label>
        Password
        <input type="password" value={password} onChange={handlePasswordChange} placeholder="Your password" />
      </label>
      {errors.password && <p className="error">{errors.password}</p>}

      {serverError && <p className="server-error">{serverError}</p>}

      <button type="submit" className="dark-button" disabled={isLoading}>
        {isLoading ? 'Logging in…' : 'Log in'}
      </button>

      <p className="switch-text">
        New here? <Link href="/register">Create an account</Link>
      </p>
    </form>
  )
}

export default LoginForm
