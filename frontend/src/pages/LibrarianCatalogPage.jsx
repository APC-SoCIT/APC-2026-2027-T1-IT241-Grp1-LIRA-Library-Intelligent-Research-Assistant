import { useEffect, useMemo, useState } from 'react'
import { FiArrowLeft, FiBookOpen, FiFilter, FiLogOut, FiPlus, FiSave, FiSearch, FiTrash2, FiX } from 'react-icons/fi'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import LibrarianNavigation from '../components/admin/LibrarianNavigation'
import { signOut } from '../services/authService'
import { demoCatalogBooks } from '../services/catalogDemoData'
import { createCatalogBook, deleteCatalogBook, getCatalogProfileRole, listCatalogBooks, resolveCatalogAssetUrl, updateCatalogBook, uploadCatalogCover, uploadCatalogResource } from '../services/catalogService'

const knownCategories = ['Psychology', 'Engineering', 'Computer Science', 'Literature', 'Photography', 'Accounting', 'Architecture', 'Business & Economics', 'History']
const emptyBook = { title: '', author: '', isbn: '', publisher: '', publicationYear: '', publicationPlace: '', language: '', itemType: '', description: '', url: '', coverUrl: '', resources: [], genres: '', categories: '' }
function formValue(book) {
  const subjects = [...new Set([...(book?.genres || []), ...(book?.categories || [])])]
  return { title: book?.title || '', author: book?.author || '', isbn: book?.isbn || '', publisher: book?.publisher || '', publicationYear: book?.publicationYear || '', publicationPlace: book?.publicationPlace || '', language: book?.language || '', itemType: book?.itemType || '', description: book?.description || '', url: book?.url?.split('|')[0] || '', coverUrl: book?.coverUrl || '', coverSourceUrl: book?.coverSourceUrl || '', resources: book?.resources || [], genres: subjects.join(', '), categories: subjects.join(', ') }
}

function toPayload(form) {
  const payload = { ...form, publicationYear: form.publicationYear ? Number(form.publicationYear) : undefined }
  const subjects = form.genres.split(',').map((value) => value.trim()).filter(Boolean)
  payload.genres = subjects
  payload.categories = subjects
  payload.resources = form.resources
    .filter((resource) => resource.sourceUrl !== form.coverSourceUrl && resource.label?.toLowerCase() !== 'cover image')
    .map(({ sourceUrl: url, mediaType: format, label }) => ({ url, format, label }))
  if (form.coverSourceUrl) payload.coverUrl = form.coverSourceUrl
  for (const key of ['author', 'isbn', 'publisher', 'publicationPlace', 'language', 'itemType', 'description', 'url']) if (!payload[key]) delete payload[key]
  if (!payload.coverUrl) delete payload.coverUrl
  if (!payload.publicationYear) delete payload.publicationYear
  delete payload.title
  return { title: form.title.trim(), ...payload }
}

function isReadingFile(resource) {
  return /\b(pdf|epub)\b/i.test(`${resource?.mediaType || ''} ${resource?.format || ''} ${resource?.label || ''}`)
}

function normalizeValues(value) {
  if (Array.isArray(value)) return value.map((entry) => String(entry || '').trim()).filter(Boolean)
  if (typeof value === 'string') return value.split(',').map((entry) => entry.trim()).filter(Boolean)
  return []
}

export default function LibrarianCatalogPage({ demoMode = false }) {
  const navigate = useNavigate()
  const { session, loading: authLoading, configured } = useAuth({ enabled: !demoMode })
  const [role, setRole] = useState(undefined)
  const [books, setBooks] = useState(() => demoMode ? demoCatalogBooks : [])
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(emptyBook)
  const [loading, setLoading] = useState(!demoMode)
  const [busy, setBusy] = useState(false)
  const [pendingFile, setPendingFile] = useState(null)
  const [pendingCover, setPendingCover] = useState(null)
  const [pendingCoverPreview, setPendingCoverPreview] = useState('')
  const [listQuery, setListQuery] = useState('')
  const [authorFilter, setAuthorFilter] = useState('')
  const [languageFilter, setLanguageFilter] = useState('')
  const [itemTypeFilter, setItemTypeFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [publicationYearFilter, setPublicationYearFilter] = useState('')
  const [status, setStatus] = useState({ type: '', message: '' })

  useEffect(() => {
    if (!pendingCover) {
      setPendingCoverPreview('')
      return undefined
    }
    const previewUrl = URL.createObjectURL(pendingCover)
    setPendingCoverPreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [pendingCover])

  useEffect(() => {
    if (demoMode) {
      setRole('librarian')
      setBooks(demoCatalogBooks)
      setLoading(false)
      return undefined
    }
    if (!session) {
      setLoading(false)
      setRole(undefined)
      setBooks([])
      return undefined
    }
    let active = true
    setLoading(true)
    setRole(undefined)
    getCatalogProfileRole()
      .then((nextRole) => {
        if (!active) return
        setRole(nextRole)
        if (nextRole !== 'librarian') return null
        return listCatalogBooks().then((nextBooks) => { if (active) setBooks(nextBooks) })
      })
      .catch((error) => {
        if (!active) return
        setRole(null)
        setStatus({ type: 'error', message: error.message || 'Could not load the catalog.' })
      })
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [demoMode, session])

  const selectedBook = useMemo(() => books.find((book) => book.id === selectedId), [books, selectedId])
  const attachedReadingFile = form.resources.find(isReadingFile)
  const suggestions = useMemo(() => ({
    authors: [...new Set(books.map((book) => book.author).filter(Boolean))].sort(),
    languages: [...new Set(books.map((book) => book.language).filter(Boolean))].sort(),
    itemTypes: [...new Set(books.map((book) => book.itemType).filter(Boolean))].sort(),
    genres: [...new Set(books.flatMap((book) => normalizeValues(book.genres)))].sort(),
    categories: [...new Set([...knownCategories, ...books.flatMap((book) => [...normalizeValues(book.genres), ...normalizeValues(book.categories)])])].sort(),
    publicationYears: [...new Set(books.map((book) => String(book.publicationYear || '')).filter(Boolean))].sort((left, right) => Number(right) - Number(left)),
  }), [books])
  const filteredBooks = useMemo(() => {
    const query = listQuery.trim().toLowerCase()
    return books.filter((book) => {
      const categories = [...normalizeValues(book.genres), ...normalizeValues(book.categories)]
      const searchableFields = [book.title, book.author, book.isbn, book.id, book.publisher, book.publicationYear, book.language, book.itemType, ...categories]
      const matchesQuery = !query || searchableFields.some((value) => String(value || '').toLowerCase().includes(query))
      const matchesCategory = !categoryFilter || categories.some((category) => category.toLowerCase() === categoryFilter.toLowerCase())
      return matchesQuery && (!authorFilter || book.author === authorFilter) && (!languageFilter || book.language === languageFilter) && (!itemTypeFilter || book.itemType === itemTypeFilter) && matchesCategory && (!publicationYearFilter || String(book.publicationYear || '') === publicationYearFilter)
    })
  }, [authorFilter, books, categoryFilter, itemTypeFilter, languageFilter, listQuery, publicationYearFilter])
  const hasRecordFilters = Boolean(listQuery || authorFilter || languageFilter || itemTypeFilter || categoryFilter || publicationYearFilter)
  const clearRecordFilters = () => {
    setListQuery('')
    setAuthorFilter('')
    setLanguageFilter('')
    setItemTypeFilter('')
    setCategoryFilter('')
    setPublicationYearFilter('')
  }
  const coverPreview = pendingCoverPreview || resolveCatalogAssetUrl(form.coverUrl)
  const years = useMemo(() => Array.from({ length: new Date().getFullYear() - 1899 }, (_, index) => new Date().getFullYear() - index), [])

  const selectBook = (book) => { setSelectedId(book.id); setForm(formValue(book)); if (demoMode) { setPendingFile(null); setPendingCover(null) } setStatus({ type: '', message: '' }) }
  const startNew = () => { setSelectedId(null); setForm(emptyBook); setPendingFile(null); setPendingCover(null); setStatus({ type: '', message: '' }) }

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setStatus({ type: '', message: '' })
    if (demoMode) {
      const saved = { ...toPayload(form), id: selectedBook?.id || `DEMO-${Date.now()}`, coverUrl: form.coverUrl || '' }
      setBooks((current) => selectedBook ? current.map((book) => book.id === saved.id ? saved : book) : [saved, ...current])
      setSelectedId(saved.id)
      setForm(formValue(saved))
      setStatus({ type: 'success', message: `${selectedBook ? 'Demo record updated' : 'Demo record created'}. Changes are temporary and not saved to Koha.` })
      setBusy(false)
      return
    }
    try {
      let saved = selectedBook ? await updateCatalogBook(selectedBook.id, toPayload(form)) : await createCatalogBook(toPayload(form))
      if (!selectedBook && pendingFile) {
        const resource = await uploadCatalogResource(saved.id, pendingFile)
        saved = await updateCatalogBook(saved.id, toPayload({ ...form, resources: [...form.resources, { sourceUrl: resource.url, mediaType: resource.mediaType, label: resource.label }] }))
        setPendingFile(null)
      }
      if (!selectedBook && pendingCover) {
        const cover = await uploadCatalogCover(saved.id, pendingCover)
        saved = await updateCatalogBook(saved.id, { ...toPayload({ ...form, resources: saved.resources || form.resources }), coverUrl: cover.url })
        setPendingCover(null)
      }
      setBooks((current) => selectedBook ? current.map((book) => book.id === saved.id ? saved : book) : [saved, ...current])
      setSelectedId(saved.id); setForm(formValue(saved)); setStatus({ type: 'success', message: selectedBook ? 'Catalog record updated.' : pendingFile ? 'Catalog record created and file attached.' : 'Catalog record created.' })
    } catch (error) { setStatus({ type: 'error', message: error.message || 'Could not save the catalog record.' }) } finally { setBusy(false) }
  }

  const upload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (demoMode) {
      setStatus({ type: 'success', message: 'File uploads are disabled in demo mode.' })
      return
    }
    if (!selectedBook) { setPendingFile(file); setStatus({ type: 'success', message: 'File selected. Create the record to upload and attach it to Koha.' }); return }
    setBusy(true); setStatus({ type: '', message: '' })
    try {
      const resource = await uploadCatalogResource(selectedBook.id, file)
      const nextForm = { ...form, resources: [...form.resources.filter((entry) => !isReadingFile(entry)), { sourceUrl: resource.url, mediaType: resource.mediaType, label: resource.label }] }
      const saved = await updateCatalogBook(selectedBook.id, toPayload(nextForm))
      setBooks((current) => current.map((book) => book.id === saved.id ? saved : book))
      setForm(formValue(saved))
      setStatus({ type: 'success', message: `${resource.format.toUpperCase()} uploaded and attached to the Koha record.` })
    } catch (error) { setStatus({ type: 'error', message: error.message || 'Could not upload the file to Koha.' }) } finally { setBusy(false) }
  }

  const uploadCover = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (demoMode) {
      setStatus({ type: 'success', message: 'Cover uploads are disabled in demo mode.' })
      return
    }
    if (!selectedBook) { setPendingCover(file); setStatus({ type: 'success', message: 'Cover selected. Create the record to upload it.' }); return }
    setBusy(true); setStatus({ type: '', message: '' })
    try {
      const cover = await uploadCatalogCover(selectedBook.id, file)
      const saved = await updateCatalogBook(selectedBook.id, { ...toPayload(form), coverUrl: cover.url })
      setBooks((current) => current.map((book) => book.id === saved.id ? saved : book)); setForm(formValue(saved))
      setStatus({ type: 'success', message: 'Book cover uploaded and attached to the Koha record.' })
    } catch (error) { setStatus({ type: 'error', message: error.message || 'Could not upload the cover.' }) } finally { setBusy(false) }
  }

  const removeSelected = async () => {
    if (demoMode) {
      if (!selectedBook || !window.confirm(`Remove “${selectedBook.title || 'Untitled record'}” from this demo?`)) return
      setBooks((current) => current.filter((book) => book.id !== selectedBook.id))
      startNew()
      setStatus({ type: 'success', message: 'Demo record removed. No live catalog data was changed.' })
      return
    }
    if (!selectedBook || !window.confirm(`Delete “${selectedBook.title || 'Untitled record'}” from Koha? This cannot be undone.`)) return
    setBusy(true); setStatus({ type: '', message: '' })
    try { await deleteCatalogBook(selectedBook.id); setBooks((current) => current.filter((book) => book.id !== selectedBook.id)); startNew(); setStatus({ type: 'success', message: 'Catalog record deleted.' }) }
    catch (error) { setStatus({ type: 'error', message: error.message || 'Could not delete the catalog record.' }) } finally { setBusy(false) }
  }

  if (!demoMode && (authLoading || loading || (session && role === undefined))) return <main className="librarian-page librarian-loading-page"><section className="catalog-page-loader librarian-page-loader" role="status" aria-live="polite"><span className="catalog-page-spinner" aria-hidden="true" /><strong>{authLoading ? 'Checking your account' : 'Connecting to Koha'}</strong><span>{authLoading ? 'Getting your librarian workspace ready...' : 'Loading catalog records and cover details...'}</span><div className="librarian-loading-skeleton" aria-hidden="true"><i /><i /><i /></div></section></main>
  if (!demoMode && !configured) return <main className="librarian-page"><section className="librarian-message"><h1>Catalog management unavailable</h1><p>Configure Supabase authentication before opening the librarian workspace.</p></section></main>
  if (!demoMode && !session) return <main className="librarian-page"><section className="librarian-message"><h1>Sign in required</h1><p>Sign in through the catalog first, then open the librarian workspace.</p><button type="button" onClick={() => navigate('/catalog')}>Go to catalog sign in</button></section></main>
  if (!demoMode && role !== 'librarian') return <main className="librarian-page"><section className="librarian-message"><h1>Librarian access required</h1><p>Your account is signed in, but it does not have the librarian role.</p><button type="button" onClick={() => navigate('/catalog')}>Back to catalog</button></section></main>

  return <main className="librarian-page">
    {demoMode && <aside className="librarian-demo-notice" role="note">Demo mode: sample books only. Changes stay in this page and are never saved to Koha.</aside>}
    <header className="librarian-header"><div className="librarian-header-content"><p className="librarian-eyebrow">LIRA catalog administration</p><h1>Manage library catalog</h1><p>{demoMode ? 'Preview the librarian workspace with sample catalog records.' : 'Create and update authoritative Koha bibliographic records.'}</p><div className="librarian-header-stat"><FiBookOpen aria-hidden="true" /> {books.length} catalog {books.length === 1 ? 'record' : 'records'}</div></div><div className="librarian-header-art" aria-hidden="true"><FiBookOpen /></div><div className="librarian-header-actions"><button type="button" onClick={() => navigate(demoMode ? '/' : '/catalog')}><FiArrowLeft /> {demoMode ? 'Exit demo' : 'OPAC'}</button>{demoMode ? <><button type="button" onClick={() => navigate('/catalog/demo')}>Library catalog demo</button><button type="button" onClick={() => navigate('/catalog/librarian')}>Live workspace</button></> : <button type="button" onClick={signOut}><FiLogOut /> Sign out</button>}</div></header>
    <LibrarianNavigation />
    {status.message && <p className={`librarian-status ${status.type}`}>{status.message}</p>}
    <div className="librarian-layout">
      <aside className="librarian-records">
        <div className="librarian-records-heading"><h2>Records <small>{filteredBooks.length}/{books.length}</small></h2><button type="button" onClick={startNew} title="New record"><FiPlus /></button></div>
        <div className="librarian-record-tools" role="search" aria-label="Search and filter catalog records">
          <label className="librarian-search"><FiSearch aria-hidden="true" /><span className="sr-only">Search catalog records</span><input aria-label="Search records" placeholder="Search title, author, ISBN, publisher, ID..." value={listQuery} onChange={(event) => setListQuery(event.target.value)} /></label>
          <label><FiFilter aria-hidden="true" /> Author<select aria-label="Filter by author" value={authorFilter} onChange={(event) => setAuthorFilter(event.target.value)}><option value="">All authors</option>{suggestions.authors.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label><FiFilter aria-hidden="true" /> Category<select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{suggestions.categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label><FiFilter aria-hidden="true" /> Language<select aria-label="Filter by language" value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)}><option value="">All languages</option>{suggestions.languages.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label><FiFilter aria-hidden="true" /> Item type<select aria-label="Filter by item type" value={itemTypeFilter} onChange={(event) => setItemTypeFilter(event.target.value)}><option value="">All item types</option>{suggestions.itemTypes.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label><FiFilter aria-hidden="true" /> Year<select aria-label="Filter by publication year" value={publicationYearFilter} onChange={(event) => setPublicationYearFilter(event.target.value)}><option value="">All years</option>{suggestions.publicationYears.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          {hasRecordFilters && <button type="button" className="librarian-clear-filters" onClick={clearRecordFilters}><FiX aria-hidden="true" /> Clear search and filters</button>}
        </div>
        <div className="librarian-record-list">{filteredBooks.map((book) => <button type="button" key={book.id} className={`librarian-record ${book.id === selectedId ? 'active' : ''}`} onClick={() => selectBook(book)}><strong>{book.title || 'Untitled record'}</strong><span>{book.author || 'Unknown author'} · #{book.id}</span></button>)}{filteredBooks.length === 0 && <p className="librarian-empty">{hasRecordFilters ? 'No records match these search and filter settings.' : 'No catalog records yet.'}</p>}</div>
      </aside>
      <section className="librarian-editor"><div className="librarian-editor-heading"><div className="librarian-editor-heading-main"><div><p>{selectedBook ? `Editing record #${selectedBook.id}` : 'New catalog record'}</p><h2>{selectedBook ? selectedBook.title : 'Add a book'}</h2></div>{coverPreview ? <img className="librarian-cover-preview" src={coverPreview} alt="Book cover preview" /> : <span className="librarian-cover-preview librarian-cover-preview-empty">No cover</span>}</div><FiBookOpen /></div><form onSubmit={submit} className="librarian-form"><label>Title *<input required maxLength="500" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label>Author<input list="author-options" maxLength="500" value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} /></label><div className="librarian-form-grid"><label>ISBN<input maxLength="50" value={form.isbn} onChange={(event) => setForm({ ...form, isbn: event.target.value })} /></label><label>Publication year<input type="number" list="year-options" min="1000" max={new Date().getFullYear() + 5} step="1" placeholder="YYYY" value={form.publicationYear} onChange={(event) => setForm({ ...form, publicationYear: event.target.value })} /></label><label>Publisher<input maxLength="500" value={form.publisher} onChange={(event) => setForm({ ...form, publisher: event.target.value })} /></label><label>Publication place<input maxLength="500" value={form.publicationPlace} onChange={(event) => setForm({ ...form, publicationPlace: event.target.value })} /></label><label>Language<input list="language-options" maxLength="20" placeholder="e.g. eng" value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })} /></label><label>Item type<input list="item-type-options" maxLength="50" placeholder="e.g. BK" value={form.itemType} onChange={(event) => setForm({ ...form, itemType: event.target.value })} /></label></div><label>Online resource URL<input type="url" maxLength="2000" placeholder="https://..." value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} /></label><label>Book cover / thumbnail<input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={uploadCover} disabled={busy || demoMode} /><span>{demoMode ? 'Cover uploads are disabled in demo mode.' : selectedBook ? 'The cover uploads and attaches immediately.' : pendingCover ? `Selected: ${pendingCover.name}. Create the record to upload it.` : 'Select an image now; it will upload after you create the record.'}</span></label><label>Upload PDF or EPUB to Koha{selectedBook && attachedReadingFile && <span className="librarian-file-attached">Attached now: {attachedReadingFile.label || attachedReadingFile.sourceUrl?.split('/').pop() || attachedReadingFile.mediaType}. Uploading another PDF/EPUB replaces the current reader file.</span>}<input type="file" accept="application/pdf,.pdf,application/epub+zip,.epub" onChange={upload} disabled={busy || demoMode} /><span>{demoMode ? 'File uploads are disabled in demo mode.' : selectedBook ? attachedReadingFile ? 'The new file uploads and replaces the current reader attachment immediately.' : 'The file uploads and attaches to this record immediately.' : pendingFile ? `Selected: ${pendingFile.name}. Create the record to upload it.` : 'Select a file now; it will upload after you create the record.'}</span></label><label>Genres / categories <span>comma-separated; the same values are saved to both fields</span><input list="genre-options" value={form.genres} onChange={(event) => setForm({ ...form, genres: event.target.value, categories: event.target.value })} /></label><label>Description<textarea maxLength="5000" rows="6" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><div className="librarian-form-actions"><button type="button" onClick={startNew}>Clear</button>{selectedBook && <button type="button" className="librarian-danger-button" onClick={removeSelected} disabled={busy}><FiTrash2 /> Delete</button>}<button type="submit" disabled={busy}>{busy ? 'Saving...' : selectedBook ? <><FiSave /> Save changes</> : <><FiPlus /> Create record</>}</button></div></form><datalist id="author-options">{suggestions.authors.map((value) => <option key={value} value={value} />)}</datalist><datalist id="language-options">{suggestions.languages.map((value) => <option key={value} value={value} />)}</datalist><datalist id="item-type-options">{suggestions.itemTypes.map((value) => <option key={value} value={value} />)}</datalist><datalist id="genre-options">{[...new Set([...suggestions.genres, ...suggestions.categories])].sort().map((value) => <option key={value} value={value} />)}</datalist><datalist id="year-options">{years.map((year) => <option key={year} value={year} />)}</datalist></section>
    </div>
  </main>
}
