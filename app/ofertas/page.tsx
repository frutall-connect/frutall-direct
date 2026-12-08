'use client'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'
import BackButton from '@/components/ui/BackButton'
import AppleOffer from '@/components/home/AppleOffer'

export default function OfertasPage() {
  return (
    <MobileLayout>
      <BackButton />
      <main className="min-h-screen bg-white px-4 pb-28 pt-4">
        <AppleOffer modo="lista" />
      </main>
      <BottomNav />
    </MobileLayout>
  )
}
