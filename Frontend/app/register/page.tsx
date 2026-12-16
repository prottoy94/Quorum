import AuthLayout from '@/components/auth/AuthLayout'
import RegisterForm from '@/components/auth/RegisterForm'

// The Register page: http://localhost:3000/register
function RegisterPage() {
  return (
    <AuthLayout topLinkText="Already have an account?" topLinkLabel="Log in" topLinkHref="/login">
      <RegisterForm />
    </AuthLayout>
  )
}

export default RegisterPage
