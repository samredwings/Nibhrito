import type { Metadata } from 'next'
import './globals.css'
import LocalAuthGate from '../components/network/LocalAuthGate'

export const metadata: Metadata = {
  title: 'Nibhrito',
  description: 'A local-first private narrative companion',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><LocalAuthGate>{children}</LocalAuthGate></body>
    </html>
  )
}
