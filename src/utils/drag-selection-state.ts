export const DRAG_CLICK_TTL_MS = 300

let active = false
let endedAt = 0

export function beginDrag(): void {
  active = true
}

export function endDrag(now: number = Date.now()): void {
  if (active) {
    endedAt = now
  }
  active = false
}

export function resetDrag(): void {
  active = false
  endedAt = 0
}

export function isDragActive(): boolean {
  return active
}

export function isDragClick(
  event?: { detail?: number; pointerType?: string; type?: string },
  now: number = Date.now(),
): boolean {
  if (
    event?.detail === 0 ||
    event?.pointerType === "touch" ||
    event?.type?.startsWith("touch")
  ) {
    return false
  }

  if (active) {
    return true
  }

  if (endedAt > 0 && now - endedAt < DRAG_CLICK_TTL_MS) {
    return true
  }

  return false
}

export function attachDragResetListeners(
  doc: Document,
  win: Window,
  handlers: { onEnd: () => void; onCancel: () => void },
): () => void {
  const onMouseUp = () => {
    handlers.onEnd()
  }

  const onTouchEnd = () => {
    handlers.onEnd()
  }

  const onPointerCancel = () => {
    handlers.onEnd()
    handlers.onCancel()
  }

  const onTouchCancel = () => {
    handlers.onEnd()
    handlers.onCancel()
  }

  const onVisibilityChange = () => {
    if (doc.hidden || doc.visibilityState === "hidden") {
      handlers.onEnd()
      handlers.onCancel()
    }
  }

  const onBlur = () => {
    handlers.onEnd()
    handlers.onCancel()
  }

  const captureOption = true

  doc.addEventListener("mouseup", onMouseUp, captureOption)
  doc.addEventListener("touchend", onTouchEnd, captureOption)
  doc.addEventListener("pointercancel", onPointerCancel, captureOption)
  doc.addEventListener("touchcancel", onTouchCancel, captureOption)
  doc.addEventListener("visibilitychange", onVisibilityChange, captureOption)
  win.addEventListener("blur", onBlur, captureOption)

  return () => {
    doc.removeEventListener("mouseup", onMouseUp, captureOption)
    doc.removeEventListener("touchend", onTouchEnd, captureOption)
    doc.removeEventListener("pointercancel", onPointerCancel, captureOption)
    doc.removeEventListener("touchcancel", onTouchCancel, captureOption)
    doc.removeEventListener(
      "visibilitychange",
      onVisibilityChange,
      captureOption,
    )
    win.removeEventListener("blur", onBlur, captureOption)
  }
}
