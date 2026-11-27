import test, { beforeEach } from "node:test"
import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { JSDOM } from "jsdom"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith(".") &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".js")
    ) {
      const candidate = fileURLToPath(
        new URL(`${specifier}.ts`, context.parentURL),
      )
      if (existsSync(candidate)) {
        return nextResolve(`${specifier}.ts`, context)
      }
    }
    return nextResolve(specifier, context)
  },
})

const dom = new JSDOM("<!doctype html><html><body></body></html>")
globalThis.window = dom.window
globalThis.document = dom.window.document

const { keyPressed } = await import("./key-event.ts")
const { clearAllKeys } = await import("../utils/key-state.ts")

beforeEach(() => {
  clearAllKeys()
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  })
})

test("keydown sets Shift and keyup/blur/visibilitychange clear it", () => {
  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  assert.equal(keyPressed["Shift"], true)

  document.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Shift" }))
  assert.equal("Shift" in keyPressed, false)

  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  assert.equal(keyPressed["Shift"], true)
  window.dispatchEvent(new window.Event("blur"))
  assert.equal("Shift" in keyPressed, false)

  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  Object.defineProperty(document, "hidden", { configurable: true, value: true })
  document.dispatchEvent(new window.Event("visibilitychange"))
  assert.equal("Shift" in keyPressed, false)
})
