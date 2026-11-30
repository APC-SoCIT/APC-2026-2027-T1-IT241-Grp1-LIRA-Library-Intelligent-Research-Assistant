import test from 'node:test'
import assert from 'node:assert/strict'
import { createCatalogLoader } from './catalogLoader.js'

const books = (start, count) => Array.from({ length: count }, (_, index) => ({ id: start + index, title: `Book ${start + index}` }))
const path = (page, limit) => `${page}:${limit}`
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }

test('preview displays before completion; concurrent consumers share all pages without duplicates', async () => {
  const next = deferred(), calls = [], progress = []
  const loader = createCatalogLoader(async (url) => {
    calls.push(url)
    if (url === '1:8') return { items: books(1, 8) }
    if (url === '1:100') return next.promise
    return { items: books(101, 5) }
  })
  const first = loader.load('catalog', path, { progressive: true, onProgress: (value) => progress.push(value) })
  const second = loader.load('catalog', path)
  await Promise.resolve()
  assert.equal(progress[0].items.length, 8)
  assert.equal(progress[0].complete, false)
  next.resolve({ items: books(1, 100) })
  const [a, b] = await Promise.all([first, second])
  assert.deepEqual(a, b)
  assert.equal(a.length, 105)
  assert.deepEqual(calls, ['1:8', '1:100', '2:100'])
  await loader.load('catalog', path)
  assert.equal(calls.length, 3)
})

test('stale refresh retains the full catalog; failure is retryable and never cached as success', async () => {
  let clock = 0, fail = false, calls = 0
  const loader = createCatalogLoader(async () => { calls++; if (fail) throw new Error('Offline'); return { items: books(1, 9) } }, { now: () => clock, ttl: 10 })
  await loader.load('catalog', path)
  clock = 11; fail = true
  const seen = []
  await assert.rejects(loader.load('catalog', path, { onProgress: (value) => seen.push(value) }), /Offline/)
  assert.equal(seen[0].complete, true)
  assert.equal(loader.snapshot('catalog').items.length, 9)
  fail = false
  await loader.load('catalog', path)
  assert.equal(calls, 3)
})

test('invalidation prevents an earlier in-flight read from repopulating the cache', async () => {
  const old = deferred()
  let calls = 0
  const loader = createCatalogLoader(() => ++calls === 1 ? old.promise : Promise.resolve({ items: books(2, 1) }))
  const first = loader.load('catalog', path)
  loader.clear()
  await loader.load('catalog', path)
  old.resolve({ items: books(1, 1) })
  await first
  assert.deepEqual(loader.snapshot('catalog').items.map((book) => book.id), [2])
})

test('query modes have independent entries and bounded storage; limited home requests stop after one page', async () => {
  let calls = 0
  const loader = createCatalogLoader(async () => { calls++; return { items: books(1, 100) } }, { capacity: 2 })
  for (const key of ['keyword', 'semantic', 'hybrid']) await loader.load(key, path, { singlePage: true })
  assert.equal(calls, 3)
  assert.equal(loader.snapshot('keyword'), null)
  assert.equal(loader.snapshot('hybrid').complete, true)
})
