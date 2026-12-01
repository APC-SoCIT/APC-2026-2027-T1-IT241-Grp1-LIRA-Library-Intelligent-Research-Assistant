import test from 'node:test'
import assert from 'node:assert/strict'
import { readerImageSources } from './readerAssets.js'

test('mirror illustrations fall back to the other verified host while keeping their path', () => {
  assert.deepEqual(readerImageSources('https://mirrors.xmission.com/gutenberg/1/11/11-h/images/cover.jpg'), [
    'https://mirrors.xmission.com/gutenberg/1/11/11-h/images/cover.jpg',
    'https://mirror.eu.ossplanet.net/gutenberg/1/11/11-h/images/cover.jpg',
  ])
})

test('ordinary sources stay unchanged and unsafe image schemes are excluded', () => {
  assert.deepEqual(readerImageSources('https://example.org/cover.jpg'), ['https://example.org/cover.jpg'])
  for (const source of ['javascript:alert(1)', 'data:text/html,unsafe', 'file:///private', 'https://user:password@example.org/a']) {
    assert.deepEqual(readerImageSources(source), [])
  }
})
