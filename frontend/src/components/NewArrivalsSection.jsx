import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination } from 'swiper/modules';
import { FiArrowRight, FiBookOpen } from 'react-icons/fi';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import { useNavigate } from 'react-router-dom';
import BookCover from './BookCover';
import BookSkeleton from './BookSkeleton';

export default function NewArrivalsSection({ books = [], loading = false, error = '' }) {
  const navigate = useNavigate();
  return (
    <section className="py-16 lg:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-14">
          <h2 className="text-3xl lg:text-4xl font-bold text-navy-500 mb-3">
            New Arrivals
          </h2>
          <p className="text-gray-500 text-lg mb-4">
            Recently added titles available in the APC Library collection
          </p>
          <div className="flex items-center justify-center gap-2 text-gold-600">
            <span className="h-px w-10 bg-gold-500/70" aria-hidden="true" />
            <FiBookOpen className="h-5 w-5" aria-hidden="true" />
            <span className="h-px w-10 bg-gold-500/70" aria-hidden="true" />
          </div>
        </div>

        {/* Book Carousel */}
        {error && <p role="alert" className="text-center text-sm text-slate-600">{error}</p>}
        {loading ? <BookSkeleton count={5} label="Loading new arrivals…" /> : <Swiper
          modules={[Navigation, Pagination]}
          spaceBetween={24}
          slidesPerView={1.5}
          centeredSlides={true}
          navigation
          pagination={{ clickable: true }}
          breakpoints={{
            480: { slidesPerView: 2.2 },
            768: { slidesPerView: 3.2 },
            1024: { slidesPerView: 4.2 },
            1280: { slidesPerView: 5 },
          }}
          className="new-arrivals-swiper pb-14"
        >
          {books.map((book) => (
            <SwiperSlide key={book.id}>
              {({ isActive }) => (
                <div className={`bg-white rounded-xl overflow-hidden border-b-2 border-b-gold-500/70 transition-all duration-300 ${
                  isActive
                    ? 'border-2 border-gold-500 shadow-xl scale-[1.02]'
                    : 'border border-gray-100 shadow-md hover:shadow-lg'
                }`}>
                  {/* Cover */}
                  <div className="aspect-[3/4] overflow-hidden bg-gray-100">
                    <BookCover book={book} className="w-full h-full transition-transform duration-500 hover:scale-105" />
                  </div>
                  {/* Info */}
                  <div className="p-4">
                    <h3 className="text-sm font-bold text-navy-500 mb-1 line-clamp-2 leading-snug">
                      {book.title}
                    </h3>
                    <p className="text-xs text-gray-400 mb-3 line-clamp-1">{book.author}</p>
                    <a
                      href={`/catalog?book=${book.id}`}
                      onClick={(event) => { event.preventDefault(); navigate(`/catalog?book=${book.id}`) }}
                      className="inline-flex items-center gap-1 text-navy-500 hover:text-navy-700 text-xs font-semibold transition-colors group"
                    >
                      View details
                      <FiArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                    </a>
                  </div>
                </div>
              )}
            </SwiperSlide>
          ))}
        </Swiper>}
      </div>
    </section>
  );
}
