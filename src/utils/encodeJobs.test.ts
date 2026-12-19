import test from "node:test"
import assert from "node:assert/strict"
import {
  createCoalescedRunner,
  encodeJobsPath,
  // @ts-expect-error TS5097
} from "./encodeJobs.ts"

test("createCoalescedRunner shares one in-flight call", async () => {
  let calls = 0
  let release: (() => void) | undefined
  const run = createCoalescedRunner(
    () =>
      new Promise<void>((resolve) => {
        calls++
        release = resolve
      }),
  )
  const p1 = run()
  const p2 = run()
  assert.equal(calls, 1)
  release?.()
  await Promise.all([p1, p2])
  assert.equal(calls, 1)

  const p3 = run()
  assert.equal(calls, 2)
  release?.()
  await p3
})

test("createCoalescedRunner resets after rejection", async () => {
  let calls = 0
  const run = createCoalescedRunner(async () => {
    calls++
    if (calls === 1) throw new Error("boom")
  })
  await assert.rejects(() => run(), /boom/)
  await run()
  assert.equal(calls, 2)
})

test("encodeJobsPath builds scoped admin and user endpoints", () => {
  assert.equal(
    encodeJobsPath(true, "active"),
    "/admin/encode/jobs?scope=active",
  )
  assert.equal(encodeJobsPath(false, "active"), "/fs/encode/jobs?scope=active")
  assert.equal(
    encodeJobsPath(false, "finished", { page: 2, pageSize: 20, q: "a b" }),
    "/fs/encode/jobs?scope=finished&page=2&page_size=20&q=a+b",
  )
  assert.equal(
    encodeJobsPath(true, "finished", { page: 1, pageSize: 10 }),
    "/admin/encode/jobs?scope=finished&page=1&page_size=10",
  )
})
