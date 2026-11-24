import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiArrowLeft, FiMessageCircle, FiRefreshCw } from 'react-icons/fi'
import LibrarianNavigation from '../components/admin/LibrarianNavigation'
import { useAuth } from '../hooks/useAuth'
import { getAssistantFeedbackCounts, getAssistantSettings, getCatalogProfileRole, testAssistantAnswer, updateAssistantSettings } from '../services/catalogService'

const styles = [
  { value: 'brief', label: 'Brief', description: 'Direct answer and up to three short bullets, with more detail on request.' },
  { value: 'standard', label: 'Standard', description: 'A little more context in the first answer.' },
  { value: 'detailed', label: 'Detailed', description: 'More explanation while keeping the first answer easy to scan.' },
]

export default function LibrarianAssistantPage() {
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const [role, setRole] = useState(undefined)
  const [settings, setSettings] = useState(null)
  const [style, setStyle] = useState('brief')
  const [counts, setCounts] = useState([])
  const [question, setQuestion] = useState('How long can I borrow a book?')
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  async function reload() {
    setLoading(true)
    setNotice('')
    try {
      const [nextSettings, nextCounts] = await Promise.all([getAssistantSettings(), getAssistantFeedbackCounts()])
      setSettings(nextSettings)
      setStyle(nextSettings.answerStyle)
      setCounts(nextCounts)
    } catch (error) {
      setNotice(error.message || 'Could not load assistant settings.')
    } finally { setLoading(false) }
  }

  useEffect(() => {
    let active = true
    if (!session?.user?.id) { setRole(null); setLoading(false); return () => { active = false } }
    getCatalogProfileRole().then((nextRole) => {
      if (!active) return
      setRole(nextRole)
      if (nextRole === 'librarian') reload()
      else setLoading(false)
    }).catch((error) => { if (active) { setRole(null); setNotice(error.message || 'Could not verify librarian access.'); setLoading(false) } })
    return () => { active = false }
  }, [session?.user?.id])

  async function save(event) {
    event.preventDefault()
    if (!settings || busy) return
    setBusy('save')
    setNotice('')
    try {
      const next = await updateAssistantSettings(style, settings.updatedAt)
      setSettings(next)
      setNotice('Student answer style saved.')
    } catch (error) { setNotice(error.message || 'Could not save assistant settings.') }
    finally { setBusy('') }
  }

  async function test(event) {
    event.preventDefault()
    if (!question.trim() || busy) return
    setBusy('test')
    setNotice('')
    setPreview(null)
    try { setPreview(await testAssistantAnswer(question.trim(), style)) }
    catch (error) { setNotice(error.message || 'Could not preview an answer.') }
    finally { setBusy('') }
  }

  if (authLoading || (session && role === undefined)) return <main className="librarian-page"><section className="knowledge-access" role="status">Checking librarian access…</section></main>
  if (!session || role !== 'librarian') return <main className="librarian-page"><section className="knowledge-access"><FiMessageCircle aria-hidden="true" /><h1>Librarian access required</h1><p>Sign in with a librarian account to manage assistant responses.</p><button type="button" onClick={() => navigate('/catalog')}>Go to catalog</button></section></main>

  return <main className="librarian-page">
    <header className="librarian-header"><div className="librarian-header-content"><p className="librarian-eyebrow">LIRA librarian workspace</p><h1>Assistant settings</h1><p>Choose the student answer length and test questions before saving.</p></div><div className="librarian-header-art" aria-hidden="true"><FiMessageCircle /></div><div className="librarian-header-actions"><button type="button" onClick={() => navigate('/catalog')}><FiArrowLeft aria-hidden="true" /> OPAC</button></div></header>
    <LibrarianNavigation />
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-8 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--apc-border)] bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between"><h2 className="text-xl font-semibold text-[#003A70]">Student answer style</h2><button type="button" onClick={reload} disabled={loading || Boolean(busy)} aria-label="Reload settings" className="rounded-lg p-2 text-[#003A70] hover:bg-[var(--apc-blue-light)]"><FiRefreshCw /></button></div>
        {loading ? <p role="status" className="mt-4">Loading settings…</p> : settings && <form onSubmit={save} className="mt-4 space-y-4">
          <fieldset disabled={Boolean(busy)} className="space-y-3"><legend className="sr-only">Default answer style</legend>{styles.map((option) => <label key={option.value} className={`block cursor-pointer rounded-xl border p-3 ${style === option.value ? 'border-[#003A70] bg-[#E8F0FA]' : 'border-slate-200'}`}><span className="flex items-center gap-2 font-semibold"><input type="radio" name="answerStyle" value={option.value} checked={style === option.value} onChange={() => setStyle(option.value)} />{option.label}</span><span className="mt-1 block pl-6 text-sm text-slate-600">{option.description}</span></label>)}</fieldset>
          <button type="submit" disabled={Boolean(busy) || style === settings.answerStyle} className="rounded-lg bg-[#003A70] px-4 py-2 font-semibold text-white disabled:opacity-50">{busy === 'save' ? 'Saving…' : 'Save default'}</button>
          {style !== settings.answerStyle && <p className="text-sm text-slate-600">The test uses your selection. Students keep the saved default until you save.</p>}
        </form>}
        {notice && <p role="alert" className="mt-4 rounded-lg bg-[#E8F0FA] p-3 text-sm text-[#003A70]">{notice}</p>}
      </section>
      <section className="rounded-2xl border border-[var(--apc-border)] bg-white p-5 shadow-sm"><h2 className="text-xl font-semibold text-[#003A70]">Test chat</h2><p className="mt-1 text-sm text-slate-600">Uses the same answer service and knowledge entries as student chat. Test answers are not saved to chat history.</p>
        <form onSubmit={test} className="mt-4 space-y-3"><label className="block text-sm font-semibold" htmlFor="assistant-test-question">Question</label><textarea id="assistant-test-question" rows={3} maxLength={1200} value={question} onChange={(event) => setQuestion(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3 focus:border-[#003A70] focus:outline-none focus:ring-2 focus:ring-blue-100" /><button type="submit" disabled={Boolean(busy) || !question.trim() || loading} className="rounded-lg bg-[#003A70] px-4 py-2 font-semibold text-white disabled:opacity-50">{busy === 'test' ? 'Testing…' : `Test ${style} answer`}</button></form>
        {preview && <div className="mt-5 rounded-xl bg-[#E8F0FA] p-4 text-sm text-[#172B4D]"><h3 className="font-semibold">Student first view</h3><p className="mt-2 whitespace-pre-wrap">{preview.answer}</p>{preview.bullets?.length > 0 && <ul className="mt-2 list-disc pl-5">{preview.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>}<p className="mt-2 text-xs text-slate-600">{`${preview.answer} ${(preview.bullets || []).join(' ')}`.trim().split(/\s+/).filter(Boolean).length} visible words</p>{preview.details && <details className="mt-3"><summary className="cursor-pointer font-semibold">Show more</summary><p className="mt-2 whitespace-pre-wrap">{preview.details}</p></details>}<h4 className="mt-4 font-semibold">Matched FAQ or policy entries</h4>{preview.matchedKnowledge?.length ? <ul className="mt-1 list-disc pl-5">{preview.matchedKnowledge.map((entry) => <li key={entry.id}>{entry.title} ({entry.kind})</li>)}</ul> : <p className="mt-1 text-slate-600">No entries matched.</p>}</div>}
      </section>
      <section className="rounded-2xl border border-[var(--apc-border)] bg-white p-5 shadow-sm lg:col-span-2"><h2 className="text-xl font-semibold text-[#003A70]">Student feedback</h2><p className="mt-1 text-sm text-slate-600">Counts only. Student questions and chat transcripts are not shown here.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{['faq', 'summary'].flatMap((source) => ['too_long', 'not_helpful'].map((reason) => <div key={`${source}-${reason}`} className="rounded-xl border border-slate-200 p-3"><span className="block text-sm text-slate-600">{source === 'faq' ? 'FAQ' : 'Book summary'} · {reason === 'too_long' ? 'Too long' : 'Not helpful'}</span><strong className="text-2xl text-[#003A70]">{counts.find((item) => item.source === source && item.reason === reason)?.count || 0}</strong></div>))}</div></section>
    </div>
  </main>
}
