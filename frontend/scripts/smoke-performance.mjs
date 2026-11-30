// Local browser smoke test. Vite-only fixtures replace account services; no live data is used.
// Run: node scripts/smoke-performance.mjs (Edge on Windows, or set BROWSER_BIN).
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('..', import.meta.url))
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const profile = await mkdtemp(resolve(tmpdir(), 'lira-performance-'))
const requests = [], errors = []
let browser, socket, server
const pending = new Map()
let serial = 0
const resourceId = 'a'.repeat(64)
const book = (id, title = `Book ${id}`) => ({ id, title, author: 'Preview Author', categories: ['Literature'], genres: [], subjects: [],
  url: 'https://www.gutenberg.org/ebooks/11.html.images', resources: [{ id: resourceId, format: 'html', label: 'Read online',
    sourceUrl: 'https://www.gutenberg.org/ebooks/11.html.images', contentUrl: `/api/catalog/books/${id}/resources/${resourceId}/content` }] })
const catalog = Array.from({ length: 205 }, (_, index) => book(index + 1))
const user = { id: 'local-preview-user', email: 'preview@example.test', user_metadata: { first_name: 'Preview' } }
try {
  server = await createServer({ root, server: { host: '127.0.0.1', port: 0 }, plugins: [{
    name: 'local-performance-fixtures', enforce: 'pre',
    load(id) {
      if (id.replaceAll('\\', '/').endsWith('/services/supabaseClient.js')) return `
        const user = ${JSON.stringify(user)};
        export const supabase = { auth: {
          getSession: async () => ({ data: { session: { user, access_token: 'local-preview-only' } } }),
          getUser: async () => ({ data: { user } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
        }, from: () => ({ select() { return this }, eq() { return this }, maybeSingle: async () => ({ data: { role: 'student' } }) }) };
      `
      if (id.replaceAll('\\', '/').endsWith('/services/studentLibraryService.js')) return `
        export const getStudentProfile = async () => ({ first_name: 'Preview', school: 'STEM' });
        export const getCatalogRecommendationHistory = async () => ({ views: [], readings: [], searches: [] });
        export const recordCatalogSearch = async () => new Promise((done) => setTimeout(done, 5000));
        ${['updateStudentProfile', 'recordReading', 'listReadingHistory', 'recordCatalogBookView', 'listReadingLists', 'createReadingList', 'renameReadingList', 'deleteReadingList', 'saveBookmark', 'moveBookmark', 'removeBookmark', 'listBookmarks'].map((name) => `export const ${name} = async () => [];`).join('\n')}
      `
    },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next()
        const url = new URL(req.url, 'http://localhost')
        requests.push(url.pathname + url.search)
        let result = []
        if (url.pathname.endsWith('/books') || url.pathname.endsWith('/new-arrivals') || url.pathname.endsWith('/search')) {
          const query = url.searchParams.get('q')
          const page = Number(url.searchParams.get('page') || 1), limit = Number(url.searchParams.get('limit') || 100)
          const items = query ? [book(901, `${query} result`)] : catalog
          await pause(query === 'slow' ? 1600 : limit === 8 ? 500 : 700)
          result = { items: items.slice((page - 1) * limit, page * limit), pagination: { page, limit } }
        } else if (/\/books\/\d+\/content$/.test(url.pathname)) {
          result = { content: `<h1>Preview chapter</h1>${'<p>A paragraph for testing reading layout and navigation.</p>'.repeat(150)}`, resolvedUrl: 'https://mirrors.xmission.com/gutenberg/cache/epub/11/pg11-images.html' }
        } else if (/\/books\/\d+$/.test(url.pathname)) result = book(Number(url.pathname.split('/').at(-1)))
        else if (url.pathname.endsWith('/summaries')) result = null
        else if (url.pathname.endsWith('/preferences')) result = { saveHistory: false }
        else if (url.pathname.endsWith('/ensure-koha-account')) result = { created: false }
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result))
      })
    },
  }], envDir: false })
  // Vite's env loading has already happened; use a define scoped to this test server.
  server.config.define = { ...server.config.define, 'import.meta.env.VITE_CATALOG_API_URL': JSON.stringify('/api/catalog') }
  await server.listen()
  const port = server.httpServer.address().port
  browser = spawn(process.env.BROWSER_BIN || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1440,1000', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  browser.on('error', (error) => errors.push(error.message))
  let debugPort
  for (let i = 0; i < 100; i++) {
    try { debugPort = Number((await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break } catch { await pause(100) }
  }
  assert.ok(debugPort, `Headless browser did not start: ${errors.join(', ')}`)
  const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
  socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((done) => socket.addEventListener('open', done, { once: true }))
  socket.addEventListener('message', ({ data }) => {
    const value = JSON.parse(data)
    if (value.id) { const task = pending.get(value.id); pending.delete(value.id); value.error ? task.reject(new Error(value.error.message)) : task.resolve(value.result) }
    if (value.method === 'Runtime.exceptionThrown') errors.push(value.params.exceptionDetails.exception?.description || value.params.exceptionDetails.text)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++serial
    pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const value = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text)
    return value.result.value
  }
  const waitFor = async (expression, timeout = 15_000) => {
    const started = Date.now()
    while (Date.now() - started < timeout) { if (await evaluate(expression)) return; await pause(50) }
    throw new Error(`Timed out: ${expression}\n${await evaluate('document.body.innerText.slice(0,1200)')}\n${errors.join('\n')}`)
  }
  const clickText = (text) => evaluate(`[...document.querySelectorAll('button')].find(el => el.textContent.trim() === ${JSON.stringify(text)})?.click()`)
  const search = async (query, mode = 'keyword') => {
    await evaluate(`(() => {
      const input = document.querySelector('form input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(query)});
      input.dispatchEvent(new Event('input', { bubbles:true }));
      const select = document.querySelector('form select'); select.value = ${JSON.stringify(mode)}; select.dispatchEvent(new Event('change', { bubbles:true }));
    })()`)
    await evaluate('document.querySelector("form").requestSubmit()')
  }
  await send('Runtime.enable'); await send('Page.enable')
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/catalog` })
  await waitFor('Boolean(document.querySelector("[role=status] [aria-hidden=true]"))')
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[role=status] [class*="animate-pulse"]')).animationName`), 'none')
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  const screenshotPath = resolve(tmpdir(), 'lira-catalog-skeleton.png')
  await writeFile(screenshotPath, Buffer.from(shot.data, 'base64'))
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  const mobile = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(resolve(tmpdir(), 'lira-catalog-skeleton-mobile.png'), Buffer.from(mobile.data, 'base64'))
  await send('Emulation.clearDeviceMetricsOverride')
  await waitFor('document.body.innerText.includes("loaded so far")')
  await waitFor('document.body.innerText.includes("Showing 205")')
  const catalogReads = () => requests.filter((url) => url.startsWith('/api/catalog/books?')).length
  const before = catalogReads()
  await evaluate(`document.querySelector('#catalog-refine-controls select').value = 'gutenberg'; document.querySelector('#catalog-refine-controls select').dispatchEvent(new Event('change', {bubbles:true})); document.querySelector('#catalog-refine-controls input[type=checkbox]').click()`)
  await clickText('3')
  await waitFor('document.querySelector("[aria-current=page]")?.textContent === "3"')
  await evaluate('window.scrollTo(0,650)')
  await pause(50)
  await evaluate('document.querySelector("article button").click()')
  await waitFor('[...document.querySelectorAll("button")].some(el => el.textContent.trim() === "Read online")')
  await clickText('Read online')
  await waitFor('location.pathname.includes("/catalog/read/") && document.body.innerText.includes("Preview chapter")')
  const layout = await evaluate(`(async () => {
    const { measureBookBlocks } = await import('/src/utils/readerPagination.js');
    const blocks = Array.from({length:5000}, (_, id) => ({tag:'p',text:'Paragraph '+id}));
    let ticks = 0; const timer = setInterval(() => ticks++, 0);
    const pages = await measureBookBlocks(blocks, {width:500,height:700,fontSize:16,signal:new AbortController().signal});
    clearInterval(timer); return {blocks:pages.flat().length,ticks};
  })()`)
  assert.equal(layout.blocks, 5000)
  assert.ok(layout.ticks > 0, 'Reader pagination did not yield to other browser work')
  await evaluate(`document.querySelector('[aria-label="Back to catalog"]').click()`)
  await waitFor('location.pathname === "/catalog" && document.body.innerText.includes("Read online")')
  await clickText('Back to results')
  await waitFor('document.querySelector("[aria-current=page]")?.textContent === "3"')
  assert.equal(await evaluate(`document.querySelector('#catalog-refine-controls select').value`), 'gutenberg')
  assert.equal(await evaluate(`document.querySelector('#catalog-refine-controls input[type=checkbox]').checked`), true)
  assert.equal(catalogReads(), before, 'Reader return repeated catalog downloads')
  const searchStarted = Date.now()
  await search('quick')
  await waitFor('document.body.innerText.includes("quick result")')
  assert.ok(Date.now() - searchStarted < 4500, 'Search waited for history recording')
  const searchReads = requests.filter((url) => url.includes('/search?')).length
  await evaluate('document.querySelector("article button").click()')
  await clickText('Read online')
  await waitFor('location.pathname.includes("/catalog/read/") && document.body.innerText.includes("Preview chapter")')
  await evaluate(`document.querySelector('[aria-label="Back to catalog"]').click()`)
  await waitFor('location.pathname === "/catalog" && document.body.innerText.includes("Read online")')
  await clickText('Back to results')
  await waitFor('document.body.innerText.includes("quick result")')
  assert.equal(await evaluate('document.querySelector("form input").value'), 'quick')
  assert.equal(requests.filter((url) => url.includes('/search?')).length, searchReads)
  for (const mode of ['semantic', 'hybrid']) { await search(mode, mode); await waitFor(`document.body.innerText.includes("${mode} result")`) }
  await search('slow'); await pause(50); await search('fast')
  await waitFor('document.body.innerText.includes("fast result")')
  await pause(1800)
  assert.ok(await evaluate('document.body.innerText.includes("fast result") && !document.body.innerText.includes("slow result")'))
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ passed: true, catalogRequests: before, returnCatalogRequests: catalogReads() - before, searchHistoryNonblocking: true, searchModes: 3, searchRace: true, skeletonScreenshot: screenshotPath }))
} finally {
  socket?.close(); browser?.kill()
  await server?.close()
  await pause(300)
  if (resolve(profile).startsWith(resolve(tmpdir()) + sep)) await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {})
}
