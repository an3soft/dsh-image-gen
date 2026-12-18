export const UPSTREAM_TIMEOUT_HINT = 'Апстрим мог уже списать средства или всё ещё генерирует; проверьте в панели провайдера'

export class GenerationTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Таймаут генерации (${String(timeoutMs / 1000)} с без ответа); проверьте сеть или прокси и повторите попытку; ${UPSTREAM_TIMEOUT_HINT}`)
    this.name = 'GenerationTimeoutError'
  }
}

export async function withGenerationTimeout<T>(
  timeoutMs: number,
  signal: AbortSignal,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const watchdog = new AbortController()
  const combinedSignal = AbortSignal.any([signal, watchdog.signal])
  const timeout = setTimeout(() => { watchdog.abort() }, timeoutMs)
  timeout.unref?.()
  try {
    return await operation(combinedSignal)
  } catch (error) {
    if (watchdog.signal.aborted && !signal.aborted) throw new GenerationTimeoutError(timeoutMs)
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
