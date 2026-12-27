import type { Metadata, Viewport } from 'next'
import './globals.css'
import LocalAuthGate from '../components/network/LocalAuthGate'

export const metadata: Metadata = {
  title: 'Nibhrito',
  description: 'A local-first private narrative companion',
  applicationName: 'Nibhrito',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#101210',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><LocalAuthGate>{children}</LocalAuthGate></body>
    </html>
  )
}
