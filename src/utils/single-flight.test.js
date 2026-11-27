import test from "node:test"
import assert from "node:assert/strict"
import { createSingleFlight } from "./single-flight.ts"

test("createSingleFlight ignores overlapping calls until in-flight call settles", async () => {
  let calls = 0
  let release
  const run = createSingleFlight(
    () =>
      new Promise((resolve) => {
        calls++
        release = resolve
      }),
  )

  const p1 = run()
  assert.equal(run.isRunning(), true)
  const p2 = run()
  assert.equal(calls, 1)
  assert.equal(await p2, false)

  release()
  assert.equal(await p1, true)
  assert.equal(run.isRunning(), false)

  const p3 = run()
  release()
  assert.equal(await p3, true)
  assert.equal(calls, 2)
})

test("createSingleFlight resets running flag even when fn rejects", async () => {
  const run = createSingleFlight(async () => {
    throw new Error("boom")
  })
  await assert.rejects(() => run(), /boom/)
  assert.equal(run.isRunning(), false)
})
