/**
 * Rejects with `new Error(message)` if `promise` has not settled within
 * `timeoutMs`, and always clears its timer so nothing keeps the event loop
 * alive afterwards. Shared by the registry's simulation and metadata reads,
 * which previously carried identical copies of this race (#1295).
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    })
    return await Promise.race([promise, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
