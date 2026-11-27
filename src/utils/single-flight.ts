export function createSingleFlight<TArgs extends unknown[]>(
  fn: (...args: TArgs) => Promise<void>,
): ((...args: TArgs) => Promise<boolean>) & { isRunning: () => boolean } {
  let running = false

  const run = async (...args: TArgs): Promise<boolean> => {
    if (running) {
      return false
    }
    running = true
    try {
      await fn(...args)
      return true
    } finally {
      running = false
    }
  }

  run.isRunning = (): boolean => running

  return run
}
