import test from "node:test"
import assert from "node:assert/strict"
import type { EncodeJob } from "~/types/encode"
// Node's type stripping needs the explicit .ts extension, which TypeScript
// only permits through allowImportingTsExtensions; the test runs via node.
import {
  encodePollDelay,
  estimatedFinalBytes,
  formatClock,
  formatEta,
  orderJobIds,
  statusRank,
  // @ts-expect-error TS5097
} from "./encodeFormat.ts"

function job(partial: Partial<EncodeJob>): EncodeJob {
  return {
    id: "job",
    status: "pending",
    source_path: "/media/source.mkv",
    progress: 0,
    eta: 0,
    created_at: "2026-01-01T00:00:00Z",
    ...partial,
  }
}

test("formatEta", () => {
  assert.equal(formatEta(3661), "1h 1m")
  assert.equal(formatEta(125), "2m 5s")
  assert.equal(formatEta(5), "5s")
  assert.equal(formatEta(-1), "—")
  assert.equal(formatEta(Number.NaN), "—")
})

test("formatClock", () => {
  assert.equal(formatClock(3661), "01:01:01")
})

test("statusRank", () => {
  assert.equal(statusRank("encoding"), 0)
  assert.equal(statusRank("uploading"), 1)
  assert.equal(statusRank("downloading"), 2)
  assert.equal(statusRank("paused"), 3)
  assert.equal(statusRank("pending"), 4)
  assert.equal(statusRank("done"), 5)
})

test("orderJobIds keeps order when progress changes", () => {
  const a = job({ id: "a", status: "encoding", progress: 0.1 })
  const b = job({ id: "b", status: "pending", progress: 0 })
  const next = orderJobIds(["a", "b"], [{ ...a, progress: 0.5 }, b], "active")
  assert.deepEqual(next, ["a", "b"])
})

test("orderJobIds does not move same-rank jobs", () => {
  const p = job({ id: "p", status: "pending", progress: 0 })
  const e = job({ id: "e", status: "encoding", progress: 0.2 })
  assert.deepEqual(
    orderJobIds(
      ["e", "p"],
      [e, { ...p, status: "encoding", progress: 0 }],
      "active",
    ),
    ["e", "p"],
  )
})

test("orderJobIds moves job when rank changes", () => {
  const u = job({ id: "u", status: "uploading", progress: 1 })
  const p = job({ id: "p", status: "pending", progress: 0 })
  assert.deepEqual(
    orderJobIds(["u", "p"], [u, { ...p, status: "encoding" }], "active"),
    ["p", "u"],
  )
})

test("estimatedFinalBytes hides noisy estimate", () => {
  assert.equal(
    estimatedFinalBytes(job({ progress: 0.01, output_bytes: 100 })),
    undefined,
  )
  assert.equal(
    estimatedFinalBytes(job({ progress: 0.5, output_bytes: 100 })),
    200,
  )
})

test("encodePollDelay keeps polling when there are no active jobs", () => {
  assert.equal(encodePollDelay(0) > 0, true)
})

test("encodePollDelay polls active jobs faster than an idle queue", () => {
  assert.equal(encodePollDelay(2) < encodePollDelay(0), true)
})
