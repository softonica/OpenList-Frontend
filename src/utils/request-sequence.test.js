import test from "node:test"
import assert from "node:assert/strict"
import { createRequestSequence } from "./request-sequence.ts"

test("next issues monotonically increasing tokens and invalidates prior tokens", () => {
  const seq = createRequestSequence()
  const t1 = seq.next()
  assert.equal(seq.isCurrent(t1), true)
  const t2 = seq.next()
  assert.equal(seq.isCurrent(t1), false)
  assert.equal(seq.isCurrent(t2), true)
})

test("cancel invalidates the current in-flight token", () => {
  const seq = createRequestSequence()
  const t1 = seq.next()
  seq.cancel()
  assert.equal(seq.isCurrent(t1), false)
})
