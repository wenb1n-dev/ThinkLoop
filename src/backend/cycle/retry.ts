export interface RetryConfig {
  maxAttempts: number
  delayMs: number
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = { maxAttempts: 2, delayMs: 1000 }
): Promise<T> {
  let lastError: Error | undefined

  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < config.maxAttempts) {
        await new Promise((r) => setTimeout(r, config.delayMs))
      }
    }
  }

  throw lastError!
}
