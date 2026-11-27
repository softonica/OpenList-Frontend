export const keyPressed: Record<string, boolean> = {}

export function pressKey(key: string): void {
  keyPressed[key] = true
}

export function releaseKey(key: string): void {
  delete keyPressed[key]
}

export function clearAllKeys(): void {
  for (const key of Object.keys(keyPressed)) {
    delete keyPressed[key]
  }
}
