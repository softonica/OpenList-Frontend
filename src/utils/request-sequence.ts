export function createRequestSequence(): {
  next(): number
  cancel(): number
  current(): number
  isCurrent(token: number): boolean
} {
  let seq = 0
  return {
    next: () => ++seq,
    cancel: () => ++seq,
    current: () => seq,
    isCurrent: (token: number) => token === seq,
  }
}
