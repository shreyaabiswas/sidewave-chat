import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchClock } from '../src/searchClock.js'

test('search updates restart automatically and account for time spent in a background tab', () => {
  assert.deepEqual(searchClock(1000, 1000), { remaining: 30, cycles: 0 })
  assert.deepEqual(searchClock(1000, 30_999), { remaining: 1, cycles: 0 })
  assert.deepEqual(searchClock(1000, 31_000), { remaining: 30, cycles: 1 })
  assert.deepEqual(searchClock(1000, 92_000), { remaining: 29, cycles: 3 })
})
