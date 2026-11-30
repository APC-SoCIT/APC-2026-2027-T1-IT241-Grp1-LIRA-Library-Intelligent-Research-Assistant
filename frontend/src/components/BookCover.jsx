import { useEffect, useState } from 'react'
import { FiBookOpen } from 'react-icons/fi'
import { resolveCatalogAssetUrl } from '../services/catalogService'

function getCoverSources(book) {
  const sources = []
  if (book.coverUrl) sources.push(resolveCatalogAssetUrl(book.coverUrl))
  const isbn = book.isbn?.match(/\b(?:97[89])?\d{9}[\dX]\b/i)?.[0]
  if (isbn) {
    sources.push(`https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`)
  }

  const gutenbergId = book.url?.match(/gutenberg\.org\/ebooks\/(\d+)/i)?.[1]
  if (gutenbergId) {
    sources.push(`https://www.gutenberg.org/cache/epub/${gutenbergId}/pg${gutenbergId}.cover.medium.jpg`)
  }
  return sources
}

export default function BookCover({ book, className = '' }) {
  const sources = getCoverSources(book)
  const [sourceIndex, setSourceIndex] = useState(0)

  useEffect(() => {
    setSourceIndex(0)
  }, [book.id, book.isbn, book.url, book.coverUrl])

  if (sources.length === 0 || sourceIndex >= sources.length) {
    return (
      <div className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF9E6] via-[#F7F4E9] to-[#DCE8F4] px-2 text-center text-[#003A70] ${className}`}>
        <div className="absolute inset-y-0 left-0 w-2 bg-gradient-to-b from-[#F8C944] via-[#D99A00] to-[#AD7800]" aria-hidden="true" />
        <div className="absolute inset-y-2 left-2 w-px bg-white/70" aria-hidden="true" />
        <FiBookOpen className="mb-2 h-7 w-7 shrink-0 text-[#B47C00]" aria-hidden="true" />
        <span className="line-clamp-3 text-[0.6rem] font-semibold leading-tight">{book.title}</span>
        <span className="my-1.5 h-px w-8 bg-[#D99A00]/70" aria-hidden="true" />
        <span className="mt-1 line-clamp-2 text-[0.52rem]">{book.author || 'Author not listed'}</span>
        <span className="sr-only">No external cover image is available; this is a generated text fallback.</span>
      </div>
    )
  }

  return (
    <img
      src={sources[sourceIndex]}
      alt={`Cover of ${book.title}`}
      loading="lazy"
      decoding="async"
      onError={() => setSourceIndex((index) => index + 1)}
      className={`bg-gradient-to-br from-[#EAF2FA] to-[#D3E2F0] object-cover ${className}`}
    />
  )
}
