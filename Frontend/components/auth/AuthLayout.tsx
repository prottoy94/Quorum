import Link from 'next/link'
import './auth.css'

type AuthLayoutProps = {
  topLinkText: string
  topLinkLabel: string
  topLinkHref: string
  children: React.ReactNode
}

// The frame around the Log in and Register pages:
// a white top bar, the form on the left and a notebook card about Quorum on the right.
function AuthLayout({ topLinkText, topLinkLabel, topLinkHref, children }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <header className="auth-top-bar">
        <span className="logo">quorum</span>
        <span className="top-link">
          {topLinkText} <Link href={topLinkHref}>{topLinkLabel}</Link>
        </span>
      </header>

      <div className="auth-columns">
        <section className="auth-form-side">{children}</section>

        <section className="auth-story-side">
          <div className="story-card">
            <p className="story-label">HOW QUORUM WORKS</p>
            <h1>
              Study together, <span className="marker">out loud.</span>
            </h1>
            <p>A live room for you and up to four friends.</p>
            <p><strong>1.</strong> Make a group and share the invite code.</p>
            <p><strong>2.</strong> Put your notes and PDFs on one shared screen.</p>
            <p><strong>3.</strong> Ask the Study agent when you get stuck.</p>
          </div>
        </section>
      </div>
    </div>
  )
}

export default AuthLayout
