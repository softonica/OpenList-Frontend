import test from "node:test"
import assert from "node:assert/strict"
// Node's type stripping needs the explicit .ts extension, which TypeScript
// only permits through allowImportingTsExtensions; the test runs via node.
import {
  sortActiveMediaJobs,
  sortActiveTasks,
  sortWatcherItems,
  // @ts-expect-error TS5097
} from "./taskOrder.ts"

test("sortActiveTasks puts running active tasks above pending tasks", () => {
  const tasks = [
    { id: "pending", name: "A", state: 0 },
    { id: "errored", name: "B", state: 5 },
    { id: "failing", name: "C", state: 6 },
    { id: "canceling", name: "D", state: 3 },
    { id: "running", name: "Z", state: 1 },
  ]
  assert.deepEqual(
    sortActiveTasks(tasks).map((task) => task.id),
    ["running", "canceling", "failing", "pending", "errored"],
  )
})

test("sortActiveTasks keeps name order within the same rank", () => {
  const tasks = [
    { id: "b", name: "B", state: 1 },
    { id: "a", name: "A", state: 1 },
  ]
  assert.deepEqual(
    sortActiveTasks(tasks).map((task) => task.id),
    ["a", "b"],
  )
})

test("sortActiveMediaJobs puts processing jobs above newer pending jobs", () => {
  const jobs = [
    {
      id: "pending-old",
      status: "pending",
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "processing-new",
      status: "processing",
      created_at: "2026-01-03T00:00:00Z",
    },
    {
      id: "uploading",
      status: "uploading",
      created_at: "2026-01-02T00:00:00Z",
    },
    {
      id: "downloading",
      status: "downloading",
      created_at: "2026-01-04T00:00:00Z",
    },
    {
      id: "pending-new",
      status: "pending",
      created_at: "2026-01-05T00:00:00Z",
    },
    {
      id: "processing-old",
      status: "processing",
      created_at: "2026-01-02T00:00:00Z",
    },
  ]
  assert.deepEqual(
    sortActiveMediaJobs(jobs).map((job) => job.id),
    [
      "processing-old",
      "processing-new",
      "uploading",
      "downloading",
      "pending-old",
      "pending-new",
    ],
  )
})

test("sortWatcherItems puts active watcher items above finished ones", () => {
  const items = [
    { id: 1, status: "done" },
    { id: 2, status: "waiting" },
    { id: 3, status: "rejected" },
    { id: 4, status: "queued" },
    { id: 5, status: "validating" },
    { id: 6, status: "ready" },
    { id: 7, status: "done" },
  ]
  assert.deepEqual(
    sortWatcherItems(items).map((item) => item.id),
    [4, 6, 5, 2, 1, 3, 7],
  )
})
