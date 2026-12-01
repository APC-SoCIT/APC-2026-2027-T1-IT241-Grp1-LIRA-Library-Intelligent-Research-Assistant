import Navbar from '../components/Navbar'
import HeroSection from '../components/HeroSection'
import AnnouncementsSection from '../components/AnnouncementsSection'
import FeaturedBooksSection from '../components/FeaturedBooksSection'
import NewArrivalsSection from '../components/NewArrivalsSection'
import OnlineResourcesSection from '../components/OnlineResourcesSection'
import OnlineFormsSection from '../components/OnlineFormsSection'
import LibraryCatalogueSection from '../components/LibraryCatalogueSection'
import UtilizationSection from '../components/UtilizationSection'
import OthersSection from '../components/OthersSection'
import Footer from '../components/Footer'
import { useEffect, useState } from 'react'
import { listFeaturedBooks, listNewArrivalBooks } from '../services/catalogService'

export default function HomePage() {
  const [featuredBooks, setFeaturedBooks] = useState([])
  const [newArrivals, setNewArrivals] = useState([])
  const [featuredLoading, setFeaturedLoading] = useState(true)
  const [arrivalsLoading, setArrivalsLoading] = useState(true)
  const [featuredError, setFeaturedError] = useState('')
  const [arrivalsError, setArrivalsError] = useState('')

  useEffect(() => {
    let active = true
    listFeaturedBooks().then((items) => { if (active) setFeaturedBooks(items) })
      .catch(() => { if (active) setFeaturedError('Featured books are temporarily unavailable.') })
      .finally(() => { if (active) setFeaturedLoading(false) })
    listNewArrivalBooks().then((items) => { if (active) setNewArrivals(items) })
      .catch(() => { if (active) setArrivalsError('New arrivals are temporarily unavailable.') })
      .finally(() => { if (active) setArrivalsLoading(false) })
    return () => { active = false }
  }, [])

  return (
    <div className="min-h-screen bg-cream">
      <Navbar />
      <main id="main-content">
        <HeroSection />
        <AnnouncementsSection />
        <FeaturedBooksSection books={featuredBooks} loading={featuredLoading} error={featuredError} />
        <NewArrivalsSection books={newArrivals} loading={arrivalsLoading} error={arrivalsError} />
        <OnlineResourcesSection />
        <OnlineFormsSection />
        <LibraryCatalogueSection />
        <UtilizationSection />
        <OthersSection />
      </main>
      <Footer />
    </div>
  )
}
