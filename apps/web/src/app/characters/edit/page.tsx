'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CharacterEditForm } from '../../../features/character/CharacterEditForm'

function EditCharacterContent() {
  const params = useSearchParams()
  const id = params.get('id')
  if (!id) return <main className="shell"><p className="character-error">Choose a character to edit.</p><Link href="/characters/">Back to library</Link></main>
  return <CharacterEditForm characterId={id} />
}

export default function EditCharacterPage() {
  return <Suspense fallback={<main className="shell"><p className="state">Loading editor…</p></main>}><EditCharacterContent /></Suspense>
}
