'use client'

import { useRouter } from 'next/navigation'
import { Explore } from '../../screens/Explore'
import { type Project } from '../../data'
import { type ProjectSource } from '../../lib/api'

export interface ExploreClientProps {
  initialProjects?: Project[]
  initialTotal?: number
  initialSource?: ProjectSource
}

export function ExploreClient({
  initialProjects,
  initialTotal,
  initialSource,
}: ExploreClientProps) {
  const router = useRouter()
  return (
    <Explore
      initialProjects={initialProjects}
      initialTotal={initialTotal}
      initialSource={initialSource}
      onOpen={(p) => router.push(`/project/${p.id}`)}
    />
  )
}
