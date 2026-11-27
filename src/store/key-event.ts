import {
  clearAllKeys,
  keyPressed,
  pressKey,
  releaseKey,
} from "../utils/key-state"

export { keyPressed }

document.addEventListener("keydown", (e) => {
  pressKey(e.key)
})

document.addEventListener("keyup", (e) => {
  releaseKey(e.key)
})

window.addEventListener("blur", () => {
  clearAllKeys()
})

document.addEventListener("visibilitychange", () => {
  if (document.hidden || document.visibilityState === "hidden") {
    clearAllKeys()
  }
})
