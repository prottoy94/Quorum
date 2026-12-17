import AuthLayout from '@/components/auth/AuthLayout'
import LoginForm from '@/components/auth/LoginForm'

// The Log in page: http://localhost:3000/login
function LoginPage() {
  return (
    <AuthLayout topLinkText="New here?" topLinkLabel="Create an account" topLinkHref="/register">
      <LoginForm />
    </AuthLayout>
  )
}

export default LoginPage
