import { useEffect, useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiFileText, FiUserCheck } from 'react-icons/fi'
import { getBookSummary } from '../services/catalogService'
import { translate } from '../i18n/catalogTranslations'

const delay = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))

export default function BookSummaryPanel({ book, resource, language = 'en' }) {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [viewMode, setViewMode] = useState('synopsis')
  const [isFallbackExpanded, setIsFallbackExpanded] = useState(false)
  const t = (key) => translate(language, key)

  useEffect(() => {
    let active = true
    setSummary(null)
    setError('')
    setLoading(true)
    setViewMode('synopsis')
    setIsFallbackExpanded(false)
    getBookSummary(book.id, resource.id)
      .then((result) => { if (active) setSummary(result) })
      .catch((requestError) => { if (active) setError(requestError.message || 'The book summary could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [book.id, resource.id])

  useEffect(() => {
    if (summary?.status !== 'generating') return undefined
    let active = true
    let attempts = 0
    const poll = async () => {
      try {
        while (active && attempts < 60) {
          await delay(2000)
          attempts += 1
          const result = await getBookSummary(book.id, resource.id)
          if (!active) return
          if (result?.status !== 'generating') {
            setSummary(result)
            if (!result) setError('Summary generation did not complete. Please try again.')
            return
          }
        }
        if (active) setError('The summary is still being prepared. Refresh this panel shortly.')
      } catch (requestError) {
        if (active) setError(requestError.message || 'The summary status could not be checked.')
      }
    }
    poll()
    return () => { active = false }
  }, [book.id, resource.id, summary?.status])

  const hasAiContent = Boolean(
    summary
    && (summary.status === 'approved' || summary.status === 'pending_review')
    && (summary.synopsis || summary.summary),
  )

  if (loading && !book.description) return null

  if (!hasAiContent) {
    return (
      <div className="space-y-2">
        {(book.description || summary?.status === 'generating' || error) && (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[#172B4D]">{t('summary')}</h2>
            {book.description && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                <FiUserCheck aria-hidden="true" /> Added by librarian
              </span>
            )}
            {summary?.status === 'generating' && (
              <span className="text-xs font-medium text-slate-600" role="status">AI summary is being generated…</span>
            )}
          </div>
        )}
        {book.description && (
          <>
            <p className={`text-sm leading-6 text-[#526783] ${isFallbackExpanded ? 'whitespace-pre-line' : 'line-clamp-3'}`}>{book.description}</p>
            {book.description.length > 220 && (
              <button type="button" onClick={() => setIsFallbackExpanded((expanded) => !expanded)} className="text-xs font-semibold text-[#003A70] hover:underline">
                {t(isFallbackExpanded ? 'showLess' : 'readMore')}
              </button>
            )}
          </>
        )}
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </div>
    )
  }

  const hasBoth = Boolean(summary.synopsis && summary.summary)
  const activeMode = hasBoth ? viewMode : (summary.synopsis ? 'synopsis' : 'summary')
  const displayedText = activeMode === 'synopsis' ? summary.synopsis : summary.summary

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-[#172B4D]">{t('summary')}</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FA] px-2.5 py-0.5 text-xs font-semibold text-[#003A70]">
            <FiFileText aria-hidden="true" /> AI-generated
          </span>
          {summary.status === 'approved' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <FiCheckCircle aria-hidden="true" /> Verified by librarian
            </span>
          )}
          {summary.status === 'pending_review' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <FiAlertCircle aria-hidden="true" /> Not approved by librarian
            </span>
          )}
        </div>
        {hasBoth && (
          <div className="inline-flex rounded-lg border border-[#c8d9ed] bg-[#f4f8fd] p-0.5" role="group" aria-label="Summary length">
            <button
              type="button"
              onClick={() => setViewMode('synopsis')}
              aria-pressed={activeMode === 'synopsis'}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${activeMode === 'synopsis' ? 'bg-[#003A70] text-white' : 'text-[#003A70] hover:bg-white'}`}
            >
              Short synopsis
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              aria-pressed={activeMode === 'summary'}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${activeMode === 'summary' ? 'bg-[#003A70] text-white' : 'text-[#003A70] hover:bg-white'}`}
            >
              Full summary
            </button>
          </div>
        )}
      </div>
      <p className="whitespace-pre-line text-sm leading-6 text-[#526783]">{displayedText}</p>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </div>
  )
}
