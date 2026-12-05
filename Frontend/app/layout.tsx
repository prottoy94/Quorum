import type { Metadata } from 'next'
import { Instrument_Sans } from 'next/font/google'
import './globals.css'

// The same font as the Quorum designs.
const instrumentSans = Instrument_Sans({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Quorum – Live Room',
  description: 'A live study room for a small group, with a Study Agent',
}

type RootLayoutProps = {
  children: React.ReactNode
}

// The layout wraps every page of the app.
// Whatever page is open is placed where {children} is.
function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body className={instrumentSans.className}>{children}</body>
    </html>
  )
}

export default RootLayout
