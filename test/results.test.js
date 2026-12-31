import assert from 'node:assert/strict'
import test from 'node:test'
import { compareTime } from '../src/results.js'

test('compare against the previous course record at displayed precision', () => {
  assert.equal(compareTime(40, 0), '初完走！')
  assert.equal(compareTime(40, 40), '自己ベストと同タイム')
  assert.equal(compareTime(40.296, 40.004), '自己ベストまであと0.30秒')
  assert.equal(compareTime(39.7, 40), '自己ベストを0.30秒更新')
  assert.equal(compareTime(39.999, 40), '自己ベストを0.01秒未満更新')
  assert.equal(compareTime(40.001, 40), '自己ベストまであと0.01秒未満')
})
