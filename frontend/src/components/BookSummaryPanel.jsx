import { useEffect, useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiFileText, FiUserCheck } from 'react-icons/fi'
import { getBookSummary } from '../services/catalogService'
import { translate } from '../i18n/catalogTranslations'

const delay = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))

export default function BookSummaryPanel({ book, resource, language = 'en', user, onSummarizeInChatbot }) {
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

  const summarizeInChatbot = () => {
    setError('')
    onSummarizeInChatbot(book)
  }

  const useBookDescription = Boolean(
    book.description?.trim()
      && (!summary?.synopsis?.trim()
        || (summary.synopsisSource === 'unknown' && summary.synopsis === book.description)),
  )
  const synopsisText = useBookDescription ? book.description : summary?.synopsis
  const hasSynopsis = Boolean(synopsisText?.trim())
  const hasFullSummary = Boolean(summary?.summary?.trim())
  const missingSummaryKey = hasFullSummary
    ? (hasSynopsis ? null : 'chatbotGenerateAISynopsis')
    : (hasSynopsis ? 'chatbotGenerateAIFullSummary' : 'chatbotGenerateAISummary')
  const generatingSummaryKey = hasFullSummary
    ? 'chatbotGeneratingAISynopsis'
    : (hasSynopsis ? 'chatbotGeneratingAIFullSummary' : 'chatbotGeneratingAISummary')
  const hasAiContent = Boolean(
    summary
    && ['generated', 'approved', 'pending_review', 'generating', 'failed'].includes(summary.status)
    && (hasSynopsis || hasFullSummary),
  )

  if (loading && !book.description) return null

  if (!hasAiContent) {
    return (
      <div className="space-y-2">
        {(book.description || summary?.status === 'generating' || error || user?.id) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#172B4D]">{t('summary')}</h2>
              {book.description && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  <FiFileText aria-hidden="true" /> {t('chatbotSummaryCatalogDescription')}
                </span>
              )}
              {summary?.status === 'generating' && (
                <span className="text-xs font-medium text-slate-600" role="status">
                  {t(generatingSummaryKey)}
                </span>
              )}
            </div>
            {user?.id && missingSummaryKey && summary?.status !== 'generating' && (
              <button
                type="button"
                onClick={summarizeInChatbot}
                className="text-xs font-semibold text-[#003A70] underline underline-offset-2"
              >
                {t(missingSummaryKey)}
              </button>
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
        {!user?.id && missingSummaryKey && summary?.status !== 'generating' && (
          <p className="text-xs text-slate-600">{t('chatbotSummarySignInToGenerate')}</p>
        )}
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      </div>
    )
  }

  const hasBoth = hasSynopsis && hasFullSummary
  const activeMode = hasBoth ? viewMode : (hasSynopsis ? 'synopsis' : 'summary')
  const displayedText = activeMode === 'synopsis' ? synopsisText : summary.summary
  const activeSource = activeMode === 'synopsis'
    ? (useBookDescription ? 'catalog' : summary.synopsisSource)
    : summary.summarySource
  const activeSourceLabel = activeSource === 'catalog'
    ? t('chatbotSummaryCatalogDescription')
    : activeSource === 'librarian'
      ? t('chatbotSummaryAddedByLibrarian')
      : activeSource === 'ai' ? t('chatbotSummaryAIGenerated') : ''

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-[#172B4D]">{t('summary')}</h2>
          {activeSourceLabel && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              activeSource === 'ai' ? 'bg-[#E8F0FA] text-[#003A70]' : 'bg-slate-100 text-slate-700'
            }`}>
              {activeSource === 'librarian'
                ? <FiUserCheck aria-hidden="true" />
                : <FiFileText aria-hidden="true" />}
              {activeSourceLabel}
            </span>
          )}
          {summary.status === 'generating' && (
            <span className="text-xs font-medium text-slate-600" role="status">{t(generatingSummaryKey)}</span>
          )}
          {summary.status === 'approved' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <FiCheckCircle aria-hidden="true" /> {t('chatbotSummaryVerified')}
            </span>
          )}
          {summary.status === 'pending_review' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <FiAlertCircle aria-hidden="true" /> {t('chatbotSummaryPending')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user?.id && missingSummaryKey && summary.status !== 'generating' && (
            <button
              type="button"
              onClick={summarizeInChatbot}
              className="text-xs font-semibold text-[#003A70] underline underline-offset-2"
            >
              {t(missingSummaryKey)}
            </button>
          )}
          {hasBoth && (
            <div className="inline-flex rounded-lg border border-[#c8d9ed] bg-[#f4f8fd] p-0.5" role="group" aria-label={t('chatbotSummaryLengthLabel')}>
              <button
                type="button"
                onClick={() => setViewMode('synopsis')}
                aria-pressed={activeMode === 'synopsis'}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${activeMode === 'synopsis' ? 'bg-[#003A70] text-white' : 'text-[#003A70] hover:bg-white'}`}
              >
                {t('chatbotSummarySynopsisLabel')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                aria-pressed={activeMode === 'summary'}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${activeMode === 'summary' ? 'bg-[#003A70] text-white' : 'text-[#003A70] hover:bg-white'}`}
              >
                {t('chatbotSummaryFullLabel')}
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="whitespace-pre-line text-sm leading-6 text-[#526783]">{displayedText}</p>
      {!user?.id && missingSummaryKey && summary.status !== 'generating' && (
        <p className="text-xs text-slate-600">{t('chatbotSummarySignInToGenerate')}</p>
      )}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    </div>
  )
}
