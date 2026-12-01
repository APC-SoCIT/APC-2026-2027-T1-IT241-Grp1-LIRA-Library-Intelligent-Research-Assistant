import { FiSearch, FiList, FiUser, FiChevronDown, FiGlobe, FiBookOpen, FiLogOut, FiSettings, FiHome } from 'react-icons/fi';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import OpacSearchResults from '../components/OpacSearchResults';
import BookDetail from '../components/BookDetail';
import CatalogRecommendations from '../components/CatalogRecommendations';
import ChatbotPlaceholder from '../components/chatbot/ChatbotPlaceholder';
import ReadingListPicker from '../components/ReadingListPicker';
import ProfileSettingsDialog from '../components/ProfileSettingsDialog';
import { getCatalogRecommendationHistory, getStudentProfile, listBookmarks, recordCatalogBookView, recordCatalogSearch, removeBookmark } from '../services/studentLibraryService';
import { getCachedCatalog, getCatalogProfileRole, listCatalogBooks, searchCatalogBooks } from '../services/catalogService';
import { getCatalogBrowseState, saveCatalogBrowseState, clearCatalogBrowseState } from '../services/catalogBrowseState';
import BookSkeleton from '../components/BookSkeleton';
import { adaptCatalogBook } from '../utils/catalogCategories';
import { catalogLanguages, translate } from '../i18n/catalogTranslations';
import { signOut } from '../services/authService';
import { demoCatalogBooks } from '../services/catalogDemoData';

export default function OpacPage({ user, bookId, demoMode = false }) {
  const browseKey = demoMode ? 'demo' : user?.id || 'anonymous';
  const [restored] = useState(() => getCatalogBrowseState(browseKey));
  const [cached] = useState(() => getCachedCatalog());
  const [books, setBooks] = useState(() => restored?.books || cached?.items.map(adaptCatalogBook) || []);
  const [catalogBooks, setCatalogBooks] = useState(() => cached?.items.map(adaptCatalogBook) || []);
  const [catalogError, setCatalogError] = useState('');
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(!(restored?.complete || restored?.books?.length || cached?.complete || cached?.items.length));
  const [isCatalogComplete, setIsCatalogComplete] = useState(Boolean(cached?.complete));
  const [isResultsComplete, setIsResultsComplete] = useState(restored?.complete ?? Boolean(cached?.complete));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState(restored?.searchQuery || '');
  const [searchMode, setSearchMode] = useState(restored?.searchMode || 'keyword');
  const [activeSearch, setActiveSearch] = useState(restored?.activeSearch || null);
  const [sourceFilter, setSourceFilter] = useState(restored?.sourceFilter || 'all');
  const [selectedBook, setSelectedBook] = useState(restored?.selectedBook || null);
  const [chatbotSummaryRequest, setChatbotSummaryRequest] = useState(null);
  const [resultsView, setResultsView] = useState(restored?.resultsView || {});
  const searchSequence = useRef(0);
  const browseRef = useRef(restored || {});
  const scrollRestored = useRef(false);
  const skipBrowseSave = useRef(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkTarget, setBookmarkTarget] = useState(null);
  const [bookmarkMessage, setBookmarkMessage] = useState('');
  const [recommendationHistory, setRecommendationHistory] = useState({ views: [], readings: [], searches: [] });
  const [studentSchool, setStudentSchool] = useState(user?.user_metadata?.school || user?.user_metadata?.course || '');
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [studentProfile, setStudentProfile] = useState(null);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isLibrarian, setIsLibrarian] = useState(false);
  const accountMenuRef = useRef(null);
  const [language, setLanguage] = useState(() => {
    const savedLanguage = localStorage.getItem('lira_catalog_language');
    return catalogLanguages.some(({ code }) => code === savedLanguage) ? savedLanguage : 'en';
  });
  const navigate = useNavigate();

  const firstName = user?.user_metadata?.first_name || user?.user_metadata?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'Student';
  const displayFirstName = studentProfile?.first_name || firstName;
  const t = (key) => translate(language, key);

  const handleSummarizeInChatbot = (book) => {
    setChatbotSummaryRequest({ book, question: `Summarize this book: ${book.title}` });
  };

  useLayoutEffect(() => {
    browseRef.current = { ...browseRef.current, books, complete: isResultsComplete, searchQuery, searchMode, activeSearch, sourceFilter, selectedBook, resultsView };
  });
  useEffect(() => {
    const rememberScroll = () => { browseRef.current.scrollY = window.scrollY; };
    window.addEventListener('scroll', rememberScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', rememberScroll);
      if (!skipBrowseSave.current) saveCatalogBrowseState(browseKey, browseRef.current);
      searchSequence.current += 1;
    };
  }, [browseKey]);
  useLayoutEffect(() => {
    if (isLoadingCatalog || scrollRestored.current) return;
    const frame = requestAnimationFrame(() => { window.scrollTo(0, restored?.scrollY || 0); scrollRestored.current = true; });
    return () => cancelAnimationFrame(frame);
  }, [isLoadingCatalog, restored]);

  useEffect(() => {
    if (!showAccountMenu) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setShowAccountMenu(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [showAccountMenu]);

  const handleSelectBook = (book) => {
    setSelectedBook(book);
    setShowRecommendations(false);
    const viewedAt = new Date().toISOString();
    const view = {
      book_id: book.id,
      title: book.title,
      author: book.author || null,
      item_type: book.itemType || null,
      genres: book.genres || [],
      subjects: book.subjects || [],
      series: book.series || null,
      publisher: book.publisher || null,
      publication_place: book.publicationPlace || null,
      publication_year: book.publicationYear || null,
      url: book.url || null,
      viewed_at: viewedAt,
    };

    setRecommendationHistory((current) => ({
      ...current,
      views: [view, ...current.views.filter((item) => item.book_id !== book.id)],
    }));
    if (!demoMode) {
      recordCatalogBookView(book).catch((error) => {
        setBookmarkMessage(error.message || 'Could not save this book view for recommendations.');
      });
    }
  };

  useEffect(() => {
    if (demoMode) {
      const catalog = demoCatalogBooks.map(adaptCatalogBook);
      setBooks(catalog);
      setCatalogBooks(catalog);
      setIsCatalogComplete(true);
      setIsResultsComplete(true);
      setIsLoadingCatalog(false);
      return undefined;
    }
    let isCurrent = true;
    const sequence = searchSequence.current;
    setIsRefreshing(true);
    listCatalogBooks({ progressive: true, onProgress: ({ items, complete }) => {
        if (!isCurrent) return;
        if (!complete && restored?.complete && !restored?.activeSearch) return;
        const catalog = items.map(adaptCatalogBook);
        setCatalogBooks(catalog);
        setIsCatalogComplete(complete);
        if (!restored?.activeSearch?.query && sequence === searchSequence.current) {
          setBooks(catalog);
          setIsResultsComplete(complete);
          setIsLoadingCatalog(false);
          setSelectedBook((current) => current ? catalog.find((book) => book.id === current.id) || (complete ? null : current) : null);
        }
      } })
      .catch((error) => { if (isCurrent) setCatalogError(error.message || 'Could not load the library catalog.'); })
      .finally(() => { if (isCurrent) { setIsLoadingCatalog(false); setIsRefreshing(false); } });
    if (restored?.activeSearch?.query) {
      searchCatalogBooks(restored.activeSearch.query, restored.activeSearch.mode, { onProgress: ({ items, complete }) => {
        if (isCurrent && sequence === searchSequence.current) { setBooks(items.map(adaptCatalogBook)); setIsResultsComplete(complete); }
      } }).catch((error) => { if (isCurrent && sequence === searchSequence.current) setCatalogError(error.message); });
    }
    return () => { isCurrent = false; };
  }, [demoMode]);

  useEffect(() => {
    let isCurrent = true;
    setStudentSchool(user?.user_metadata?.school || user?.user_metadata?.course || '');
    if (demoMode || !user) return () => { isCurrent = false; };
    getStudentProfile()
      .then((profile) => {
        if (isCurrent) {
          setStudentProfile(profile);
          setStudentSchool(profile.school || profile.course || user.user_metadata?.school || user.user_metadata?.course || '');
        }
      })
      .catch(() => {});
    return () => { isCurrent = false; };
  }, [demoMode, user]);

  useEffect(() => {
    if (demoMode) return undefined;
    let isCurrent = true;
    getCatalogProfileRole()
      .then((role) => { if (isCurrent) setIsLibrarian(role === 'librarian'); })
      .catch(() => { if (isCurrent) setIsLibrarian(false); });
    return () => { isCurrent = false; };
  }, [demoMode, user]);

  useEffect(() => {
    const selected = books.find((book) => String(book.id) === String(bookId));
    if (selected) handleSelectBook(selected);
  }, [bookId, books]);

  useEffect(() => {
    if (demoMode) return undefined;
    listBookmarks()
      .then((items) => setBookmarks(items))
      .catch(() => setBookmarks([]));
    return undefined;
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return undefined;
    getCatalogRecommendationHistory()
      .then((history) => setRecommendationHistory(history))
      .catch((error) => setBookmarkMessage(error.message || t('activityHistoryError')));
    return undefined;
  }, [demoMode]);

  const handleLanguageChange = (nextLanguage) => {
    setLanguage(nextLanguage);
    localStorage.setItem('lira_catalog_language', nextLanguage);
  };

  const handleSignOut = async () => {
    setShowAccountMenu(false);
    setIsSigningOut(true);
    skipBrowseSave.current = true;
    try {
      await signOut();
      clearCatalogBrowseState();
      navigate('/catalog', { replace: true });
    } catch (error) {
      skipBrowseSave.current = false;
      setBookmarkMessage(error.message || 'Could not sign out. Please try again.');
      setIsSigningOut(false);
    }
  };

  const handleShowBookmarks = async () => {
    setShowBookmarks((visible) => !visible);
    if (!demoMode && !showBookmarks) {
      try {
        setBookmarks(await listBookmarks());
        setBookmarkMessage('');
      } catch (error) {
        setBookmarkMessage(error.message || 'Could not load your list.');
      }
    }
  };

  const handleSaveBookmark = async (book) => {
    if (demoMode) {
      const existing = bookmarks.some((item) => item.book_id === book.id);
      setBookmarks((current) => existing
        ? current.filter((item) => item.book_id !== book.id)
        : [{ book_id: book.id, title: book.title, author: book.author }, ...current]);
      setBookmarkMessage(existing ? `Removed “${book.title}” from this demo list.` : `Saved “${book.title}” to this demo list.`);
      return;
    }
    try {
      const alreadySaved = bookmarks.some((item) => item.book_id === book.id);
      if (alreadySaved) {
        await removeBookmark(book.id);
        setBookmarks((current) => current.filter((item) => item.book_id !== book.id));
        setBookmarkMessage(`Removed “${book.title}” from your list.`);
      } else {
        setBookmarkTarget(book);
      }
    } catch (error) {
      setBookmarkMessage(error.message || 'Could not save this book.');
    }
  };

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    const sequence = ++searchSequence.current;
    try {
      setCatalogError('');
      setIsSearching(true);
      setShowRecommendations(true);
      setSelectedBook(null);
      setResultsView({ currentPage: 1, selectedFacets: {} });
      const query = searchQuery.trim();
      setActiveSearch(query ? { query, mode: searchMode } : null);
      setIsResultsComplete(false);
      if (query) {
        setRecommendationHistory((current) => ({
          ...current,
          searches: [{ query, created_at: new Date().toISOString() }, ...current.searches],
        }));
        if (!demoMode) recordCatalogSearch(query).catch((error) => {
          if (sequence === searchSequence.current) setBookmarkMessage(`${t('searchHistorySavedError')} ${error.message || ''}`.trim());
        });
      }
      const progress = ({ items, complete }) => {
        if (sequence !== searchSequence.current) return;
        setBooks(items.map(adaptCatalogBook));
        setIsResultsComplete(complete);
        setIsLoadingCatalog(false);
      };
      const results = demoMode
        ? demoCatalogBooks.filter((book) => !query || [
          book.title,
          book.author,
          book.publisher,
          book.publicationYear,
          book.isbn,
          ...(book.categories || []),
          ...(book.subjects || []),
        ].some((value) => String(value || '').toLowerCase().includes(query.toLowerCase())))
        : query
          ? await searchCatalogBooks(query, searchMode, { progressive: true, onProgress: progress })
          : await listCatalogBooks({ progressive: true, onProgress: progress });
      if (sequence !== searchSequence.current) return;
      setBooks(results.map(adaptCatalogBook));
      setIsResultsComplete(true);
    } catch (error) {
      if (sequence === searchSequence.current) setCatalogError(error.message || 'Could not search the library catalog.');
    } finally {
      if (sequence === searchSequence.current) setIsSearching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] font-sans">
      {/* Top Navbar */}
      {demoMode && <aside className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950" role="note">Catalog demo: sample books only. Search and saved books are temporary and do not connect to Koha or an account.</aside>}
      <nav className="bg-white border-b border-gray-200 px-4 py-2 flex justify-between items-center text-sm text-[#003A70]">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/')} className="flex items-center gap-1 hover:text-navy-600 transition-colors">
              <FiHome className="w-4 h-4" aria-hidden="true" /> Home
            </button>
            <button type="button" onClick={() => { handleShowBookmarks(); }} className="flex items-center gap-1 hover:text-navy-600 transition-colors">
              <FiList className="w-4 h-4" /> {demoMode ? 'Demo list' : t('lists')} <FiChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {demoMode ? <button type="button" onClick={() => navigate('/')} className="rounded-md border border-[#dce3ec] px-3 py-1.5 font-semibold hover:bg-slate-50">Exit demo</button> : <div className="relative" ref={accountMenuRef}>
            <button type="button" onClick={() => setShowAccountMenu((visible) => !visible)} aria-haspopup="menu" aria-expanded={showAccountMenu} className="flex items-center gap-1 font-semibold text-[#003A70] transition-colors hover:text-navy-700">
              <FiUser className="w-4 h-4" aria-hidden="true" /> {t('welcome')}, {displayFirstName} <FiChevronDown className={`h-3 w-3 transition-transform ${showAccountMenu ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {showAccountMenu && <div className="account-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setShowAccountMenu(false); setShowProfileSettings(true); }}><FiSettings aria-hidden="true" /> Profile settings</button>
              {isLibrarian && <button type="button" role="menuitem" onClick={() => { setShowAccountMenu(false); navigate('/catalog/librarian'); }}><FiBookOpen aria-hidden="true" /> Librarian side</button>}
              <button type="button" role="menuitem" onClick={handleSignOut} disabled={isSigningOut}><FiLogOut aria-hidden="true" /> {isSigningOut ? 'Signing out...' : 'Sign out'}</button>
            </div>}
          </div>}
          <label className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 hover:border-navy-400">
            <FiGlobe className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">{t('language')}</span>
            <select
              value={language}
              onChange={(event) => handleLanguageChange(event.target.value)}
              aria-label={t('language')}
              className="max-w-32 cursor-pointer bg-transparent text-xs outline-none"
            >
              {catalogLanguages.map(({ code, nativeLabel }) => (
                <option key={code} value={code}>{nativeLabel}</option>
              ))}
            </select>
          </label>
        </div>
      </nav>

      {showBookmarks && (
        <aside className="catalog-bookmarks-dropdown fixed left-20 top-14 z-50 w-80 max-w-[calc(100%-2rem)] border border-gray-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between border-b border-gray-200 pb-2">
            <h2 className="text-sm font-bold text-[#003A70]">My list</h2>
            <span className="text-xs text-gray-500">{bookmarks.length} saved</span>
          </div>
          {bookmarks.length === 0 ? <p className="text-sm text-gray-500">No saved books yet.</p> : <ul className="space-y-3">
            {bookmarks.slice(0, 5).map((bookmark) => <li key={bookmark.book_id} className="text-sm"><button type="button" onClick={() => navigate(`/catalog?book=${bookmark.book_id}`)} className="text-left hover:underline"><strong className="block text-[#003A70]">{bookmark.title}</strong><span className="text-xs text-gray-500">{bookmark.author || 'Unknown author'}</span></button></li>)}
          </ul>}
          {!demoMode && <button type="button" onClick={() => navigate('/catalog/lists')} className="mt-4 w-full border-t border-gray-200 pt-3 text-left text-sm font-semibold text-navy-700 hover:underline">View all {bookmarks.length} saved books</button>}
        </aside>
      )}
      {bookmarkMessage && <div className="fixed bottom-8 left-1/2 z-50 -translate-x-1/2 bg-[#003A70] px-4 py-2 text-sm text-white shadow-lg">{bookmarkMessage}</div>}
      {!demoMode && bookmarkTarget && <ReadingListPicker
        book={bookmarkTarget}
        onClose={() => setBookmarkTarget(null)}
        onSaved={(bookmark, listName) => {
          setBookmarks((current) => [bookmark, ...current.filter((item) => item.book_id !== bookmark.book_id)]);
          setBookmarkMessage(`Saved “${bookmark.title}” to ${listName || 'your list'}.`);
          setBookmarkTarget(null);
        }}
      />}
      {!demoMode && showProfileSettings && <ProfileSettingsDialog
        user={user}
        onClose={() => setShowProfileSettings(false)}
        onUpdated={(profile) => {
          setStudentProfile(profile);
          setStudentSchool(profile.school || '');
          setShowProfileSettings(false);
          setBookmarkMessage('Profile settings saved.');
        }}
      />}

      {/* Hero Banner */}
      <div className="overflow-hidden bg-[#004B87] text-white">
        <img src="/opac-banner.png" alt={t('bannerAlt')} className="block h-auto w-full" />
      </div>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        
        {/* Search Header */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-[#003A70] mb-2">{t('exploreCollection')}</h2>
          <p className="text-gray-500 text-sm">{t('searchDescription')}</p>
        </div>

        {/* Search Bar container */}
        <form onSubmit={handleSearch} onMouseEnter={() => { if (!selectedBook) setShowRecommendations(true); }} className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 rounded-xl bg-white p-2 shadow-lg ring-1 ring-slate-200">
            <input 
              aria-label={t('searchPlaceholder')}
              type="text" 
              placeholder={t('searchPlaceholder')}
              onFocus={() => { if (!selectedBook) setShowRecommendations(true); }}
              className="h-12 min-w-0 flex-1 basis-64 rounded-lg px-4 text-slate-800 outline-none"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); if (!selectedBook) setShowRecommendations(true); }}
            />
          <label className="flex h-12 shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600">
            <span className="whitespace-nowrap">{t('searchModeLabel')}</span>
            <select
              value={searchMode}
              onChange={(event) => setSearchMode(event.target.value)}
              className="max-w-36 bg-transparent text-sm text-slate-800 outline-none"
            >
              <option value="keyword">{t('keywordSearch')}</option>
              <option value="semantic">{t('semanticSearch')}</option>
              <option value="hybrid">{t('hybridSearch')}</option>
            </select>
          </label>
          {!selectedBook && <button type="button" onClick={() => setShowRecommendations((visible) => !visible)} aria-pressed={showRecommendations} aria-label={t('recommendations')} aria-controls="catalog-recommendations-panel" title={t('recommendations')} className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border transition-colors ${showRecommendations ? 'border-[#003A70] bg-[var(--apc-blue-light)] text-[#004B87]' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            <FiBookOpen className="h-4 w-4" aria-hidden="true" />
          </button>}
          <button type="submit" disabled={isSearching} className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#003A70] px-5 font-semibold text-white transition-colors hover:bg-navy-900 disabled:cursor-wait disabled:opacity-60">
             <FiSearch className="w-5 h-5" />
             {isSearching ? t('searching') : t('search')}
          </button>
        </form>
        
        {/* Sub search links */}
        {catalogError && <div role="alert" className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">{catalogError} <button type="button" className="underline" onClick={() => handleSearch()}> {t('retry')}</button></div>}
        {isSearching && books.length > 0 && <p role="status" className="mt-3 text-sm text-slate-500">{t('updatingSearch')}</p>}
        {isRefreshing && books.length > 0 && <p role="status" className="mt-3 text-sm text-slate-500">{t(isCatalogComplete ? 'refreshingCollection' : 'loadingCollectionRest')}</p>}
        {isLoadingCatalog || (isSearching && books.length === 0) ? (
          <BookSkeleton catalog label={t('loadingCatalog')} />
        ) : (
          <div className={`catalog-discovery-layout ${showRecommendations ? 'with-recommendations' : ''}`}>
            <div className="min-w-0">
              {selectedBook ? (
                <BookDetail
                  book={selectedBook}
                  language={language}
                  user={demoMode ? null : user}
                  onBack={() => setSelectedBook(null)}
                  onSaveBookmark={handleSaveBookmark}
                  isBookmarked={bookmarks.some((item) => item.book_id === selectedBook.id)}
                  onSummarizeInChatbot={handleSummarizeInChatbot}
                />
              ) : (
                <OpacSearchResults books={books} query={searchQuery} language={language} sourceFilter={sourceFilter} onSourceFilterChange={setSourceFilter} onSelectBook={handleSelectBook} onSaveBookmark={handleSaveBookmark} isBookmarked={(book) => bookmarks.some((item) => item.book_id === book.id)} demoMode={demoMode} complete={isResultsComplete} view={resultsView} onViewChange={setResultsView} />
              )}
            </div>
            {!selectedBook && showRecommendations && isCatalogComplete && <aside id="catalog-recommendations-panel" className="catalog-recommendations-rail" aria-label={t('recommendations')}>
              <CatalogRecommendations
                books={catalogBooks.length > 0 ? catalogBooks : books}
                history={recommendationHistory}
                selectedBook={selectedBook}
                language={language}
                query={searchQuery}
                school={studentSchool}
                onSelectBook={handleSelectBook}
                compact
              />
            </aside>}
          </div>
        )}
      </main>
      
      <ChatbotPlaceholder
        language={language}
        currentBook={selectedBook}
        books={catalogBooks}
        user={demoMode ? null : user}
        summaryRequest={chatbotSummaryRequest}
      />
    </div>
  );
}
