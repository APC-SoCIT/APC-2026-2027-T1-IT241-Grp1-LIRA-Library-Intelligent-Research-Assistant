import test from 'node:test'
import assert from 'node:assert/strict'
import { paginateBlocks } from './readerPagination.js'

test('pagination preserves each block in order, including oversized paragraphs', () => {
  const blocks = Array.from({ length: 7 }, (_, id) => ({ id }))
  const pages = paginateBlocks(blocks, [20, 30, 80, 10, 1000, 10, 5], 100)
  assert.deepEqual(pages.map((page) => page.map((block) => block.id)), [[0, 1], [2, 3], [4], [5, 6]])
  assert.deepEqual(pages.flat(), blocks)
})
