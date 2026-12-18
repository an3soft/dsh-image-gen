/** Restricted HTTP surface for the public inspiration snapshot and its images. */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import {
  BUNDLED_INSPIRATION_CATALOG,
  HANDDRAW_SOURCE_ID,
  HANDDRAW_SOURCE_VERSION,
  INSPIRATION_SOURCE_ID,
  INSPIRATION_SOURCE_IMAGE_MIRROR,
  INSPIRATION_SOURCE_VERSION,
  MAX_INSPIRATION_CASES,
  findInspirationCase,
  parseInspirationSnapshot,
  publicInspirationCatalog,
  type ResolvedInspirationCatalog,
  type ResolvedSource,
} from './inspiration.js'

const MAX_INDEX_BYTES = 3 * 1024 * 1024
const MAX_IMAGE_BYTES = 12 * 1024 * 1024
/** Лимит дискового кэша — 200 МБ; LRU удаляет самые старые файлы. */
const CACHE_MAX_BYTES = 200 * 1024 * 1024
const REMOTE_API = 'https://api.github.com/repos/freestylefly/awesome-gpt-image-2/commits/main'
const REMOTE_RAW = 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2'

export interface InspirationRouteDeps {
  fetch?: typeof fetch
}

/**
 * The browser can request only catalog metadata or a `(sourceId, caseId)` pair.
 * It cannot provide a URL, filename, host or image path to proxy.
 */
let diskCacheEpoch = 0

export function createInspirationRoute(deps: InspirationRouteDeps = {}) {
  const request = deps.fetch ?? fetch
  let activeCatalog = BUNDLED_INSPIRATION_CATALOG
  let triedRefreshForUnknownCase = false

  return async function serveInspiration(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!sameOrigin(req)) return jsonError(res, 403, 'origin-rejected')
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    if (req.method === 'GET' && url.pathname === '/catalog') {
      return json(res, 200, publicInspirationCatalog(activeCatalog))
    }
    if (req.method === 'POST' && url.pathname === '/refresh') {
      try {
        const refreshed = await fetchSnapshot(request)
        // Only the awesome-gpt-image-2 source is refreshable at runtime; the
        // handraw-style source is pinned to the bundled snapshot.
        const handdraw = BUNDLED_INSPIRATION_CATALOG.sources.find(source => source.id === HANDDRAW_SOURCE_ID)
        activeCatalog = { schemaVersion: 1, sources: [...refreshed.sources, ...(handdraw !== undefined ? [handdraw] : [])] }
        return json(res, 200, publicInspirationCatalog(activeCatalog))
      } catch (error) {
        return jsonError(res, 502, message(error, 'refresh-failed'))
      }
    }
    if (req.method === 'POST' && url.pathname === '/cache/clear') {
      diskCacheEpoch += 1
      await clearDiskCache()
      return json(res, 200, { ok: true })
    }
    const match = /^\/image\/([a-z0-9-]{1,80})\/([a-zA-Z0-9_-]{1,120})$/u.exec(url.pathname)
    if (req.method !== 'GET' || match === null) return jsonError(res, 404, 'not-found')
    const [, sourceId, caseId] = match
    if (sourceId === undefined || caseId === undefined || ![INSPIRATION_SOURCE_ID, HANDDRAW_SOURCE_ID].includes(sourceId)) return jsonError(res, 404, 'source-not-found')
    let item = findInspirationCase(activeCatalog, sourceId, caseId)
    // A browser can retain a manually refreshed catalog across a plugin restart.
    // Resolve one unknown case against the fixed upstream source, then keep the
    // result in this process. Do not retry arbitrary misses indefinitely.
    if (item === undefined && sourceId === INSPIRATION_SOURCE_ID && !triedRefreshForUnknownCase) {
      triedRefreshForUnknownCase = true
      try {
        activeCatalog = await fetchSnapshot(request)
        item = findInspirationCase(activeCatalog, sourceId, caseId)
      } catch { /* best effort */ }
    }
    if (item === undefined) return jsonError(res, 404, 'case-not-found')
    const cacheKey = `${sourceId}_${caseId}`
    const requestEpoch = diskCacheEpoch
    const source = activeCatalog.sources.find(candidate => candidate.id === sourceId)
    // 1. Сначала проверяем дисковый кэш: при попадании возвращаем без сетевых затрат (полностью асинхронно).
    const cached = await readImageCache(cacheKey)
    if (cached !== undefined) {
      sendImage(req, res, 200, cached.data, cached.type)
      return
    }
    // 2. При промахе дискового кэша идём по каскаду из трёх источников.
    for (const imageUrl of imageUrls(source, item.imagePath)) {
      try {
        const upstream = await request(imageUrl, {
          signal: AbortSignal.timeout(12_000),
          redirect: 'error',
          headers: { accept: 'image/avif,image/webp,image/png,image/jpeg' },
        })
        if (!upstream.ok) continue
        const type = upstream.headers.get('content-type')?.toLowerCase().split(';')[0] ?? ''
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) continue
        const declaredBytes = Number(upstream.headers.get('content-length') ?? '0')
        if (Number.isFinite(declaredBytes) && declaredBytes > MAX_IMAGE_BYTES) continue
        // Потоковое чтение с лимитом: считаем байты по мере чтения и при превышении 12 МБ сразу обрываем поток, защищаясь от пиков памяти при chunked-передаче.
        const body = await readLimitedStream(upstream, MAX_IMAGE_BYTES)
        if (body === null || body.byteLength === 0) continue
        // 3. Успешная загрузка: асинхронно пишем в дисковый кэш (последовательная очередь + подавление ошибок + проверка поколения кэша).
        if (requestEpoch === diskCacheEpoch) {
          writeImageCache(cacheKey, type, body)
        }
        sendImage(req, res, 200, body, type)
        return
      } catch { /* best effort */ }
    }
    jsonError(res, 502, 'source-image-unavailable')
  }
}

/**
 * Отправка байтов изображения. Стратегия кэширования — согласование ETag, а не
 * длительный max-age: содержимое по одному URL обновляется вместе с пакетом
 * (перекройка плиток стилей, повторная загрузка у апстрима), поэтому браузер
 * каждый раз должен передавать If-None-Match для проверки и при отсутствии
 * изменений получать 304 и использовать локальную копию.
 */
function sendImage(req: IncomingMessage, res: ServerResponse, status: number, data: Uint8Array, type: string): void {
  const etag = `"${createHash('sha1').update(data).digest('hex').slice(0, 16)}"`
  const headers: Record<string, string> = {
    etag,
    'cache-control': 'private, no-cache',
    'x-content-type-options': 'nosniff',
  }
  if (status === 200) {
    headers['content-type'] = type
    headers['content-length'] = String(data.byteLength)
  }
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers)
    res.end()
    return
  }
  res.writeHead(status, headers)
  res.end(data)
}

/**
 * Потоковый читатель с защитой от переполнения: при превышении maxBytes
 * немедленно отменяет reader и возвращает null. Защищает от пиков памяти
 * при chunked-передаче без content-length.
 */
async function readLimitedStream(upstream: Response, maxBytes: number): Promise<Uint8Array | null> {
  const stream = upstream.body
  if (!stream) {
    try {
      const buffer = await upstream.arrayBuffer()
      return buffer.byteLength <= maxBytes ? new Uint8Array(buffer) : null
    } catch {
      return null
    }
  }
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel('exceeded-max-bytes')
          return null
        }
        chunks.push(value)
      }
    }
  } catch {
    return null
  }
  const result = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }
  return result
}

async function fetchSnapshot(request: typeof fetch): Promise<ResolvedInspirationCatalog> {
  const commitResponse = await request(REMOTE_API, { cache: 'no-store', signal: AbortSignal.timeout(10_000), headers: { accept: 'application/vnd.github+json' } })
  if (!commitResponse.ok) throw new Error(`Источник материалов недоступен (${String(commitResponse.status)})`)
  const commit = await commitResponse.json() as { sha?: unknown; commit?: { author?: { date?: unknown } } }
  const sha = typeof commit.sha === 'string' && /^[a-f0-9]{40}$/i.test(commit.sha) ? commit.sha : undefined
  if (sha === undefined) throw new Error('Некорректная версия источника материалов')
  const response = await request(`${REMOTE_RAW}/${sha}/data/cases.json`, { cache: 'no-store', signal: AbortSignal.timeout(15_000), redirect: 'error' })
  if (!response.ok) throw new Error(`Индекс материалов недоступен (${String(response.status)})`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_INDEX_BYTES) throw new Error('Недопустимый размер индекса материалов')
  const catalog = parseInspirationSnapshot(JSON.parse(new TextDecoder().decode(bytes)), sha)
  if (catalog.sources[0]?.cases.length === 0 || catalog.sources[0]!.cases.length > MAX_INSPIRATION_CASES) {
    throw new Error('Не удалось проверить индекс материалов')
  }
  // The upstream repository does not publish a manifest yet. Keep the digest
  // with the versioned catalog so a later manifest can verify it before publish.
  catalog.sources[0]!.integritySha256 = createHash('sha256').update(bytes).digest('hex')
  const updatedAt = commit.commit?.author?.date
  if (typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt))) catalog.sources[0]!.updatedAt = updatedAt
  return catalog
}

function imageUrls(source: ResolvedSource | undefined, imagePath: string): string[] {
  if (source?.id === HANDDRAW_SOURCE_ID) {
    // Статический репозиторий handraw-style: приоритет у CDN jsDelivr, резерв — GitHub Raw; версия закреплена на коммите снапшота.
    return [
      `https://cdn.jsdelivr.net/gh/yang0/handraw-style@${HANDDRAW_SOURCE_VERSION}${imagePath}`,
      `https://raw.githubusercontent.com/yang0/handraw-style/${HANDDRAW_SOURCE_VERSION}${imagePath}`,
    ]
  }
  const commit = typeof source?.version === 'string' && /^[a-f0-9]{40}$/i.test(source.version)
    ? source.version
    : INSPIRATION_SOURCE_VERSION
  // Каскад из трёх источников: jsDelivr (узлы CDN Wangsu для прямого доступа) → зеркало Canghe → GitHub Raw (нужен VPN).
  // imagePath имеет вид /images/case544.jpg; фактический путь в репозитории GitHub — data/images/...
  return [
    `https://cdn.jsdelivr.net/gh/freestylefly/awesome-gpt-image-2@${commit}/data${imagePath}`,
    `${INSPIRATION_SOURCE_IMAGE_MIRROR}${imagePath}`,
    `https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/${commit}/data${imagePath}`,
  ]
}

function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  const host = req.headers.host
  return origin === undefined || host === undefined || origin === `http://${host}` || origin === `https://${host}`
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message : fallback
}

function json(res: ServerResponse, status: number, value: unknown): void {
  if (res.headersSent || res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify(value))
}

function jsonError(res: ServerResponse, status: number, error: string): void {
  json(res, status, { error })
}

// ── Дисковый LRU-кэш (полностью асинхронный, неблокирующий) ─────────────────
// Каталог кэша следует за каталогом данных пользователя DSH (~/.dsh/cache/dsh-image-gen/inspiration/).
// Чтение и запись не блокируют цикл событий Node.js; Windows NTFS по умолчанию не обновляет atime, поэтому для вытеснения FIFO используется mtime (время изменения).

const MIME_TO_EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }
const EXT_TO_MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

async function getCacheDir(): Promise<string> {
  const home = process.env.USERPROFILE || process.env.HOME || ''
  if (!home) return ''
  const dir = join(home, '.dsh', 'cache', 'dsh-image-gen', 'inspiration')
  try {
    await mkdir(dir, { recursive: true })
    return dir
  } catch {
    return ''
  }
}

async function readImageCache(key: string): Promise<{ type: string; data: Uint8Array } | undefined> {
  const dir = await getCacheDir()
  if (!dir) return undefined
  try {
    for (const ext of Object.keys(EXT_TO_MIME)) {
      const file = join(dir, `${key}${ext}`)
      try {
        const data = await readFile(file)
        if (data.byteLength < 64) continue
        return { type: EXT_TO_MIME[ext]!, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }
      } catch { /* best effort */ }
    }
  } catch { /* best effort */ }
  return undefined
}

let cacheWriteChain: Promise<void> = Promise.resolve()

export function drainCacheWrites(): Promise<void> {
  return cacheWriteChain
}

function writeImageCache(key: string, mimeType: string, data: Uint8Array): void {
  const ext = MIME_TO_EXT[mimeType]
  if (ext === undefined || data.byteLength < 64) return
  // Последовательная очередь асинхронной записи на диск; все ошибки подавляются, чтобы unhandledRejection не обрушил процесс хоста.
  cacheWriteChain = cacheWriteChain.then(async () => {
    try {
      const dir = await getCacheDir()
      if (!dir) return
      await writeFile(join(dir, `${key}${ext}`), data)
      await trimImageCache(dir)
    } catch { /* best effort */ }
  }).catch(() => {})
}

/** Алгоритм вытеснения: при превышении лимита удаляем самые старые файлы (по фактическому mtime). */
async function trimImageCache(dir: string): Promise<void> {
  try {
    const names = await readdir(dir)
    const validNames = names.filter(name => /\.(jpg|png|webp)$/i.test(name))
    const entries = await Promise.all(
      validNames.map(async name => {
        const full = join(dir, name)
        try {
          const s = await stat(full)
          return { path: full, size: s.size, mtime: s.mtimeMs }
        } catch {
          return { path: full, size: 0, mtime: 0 }
        }
      })
    )
    const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0)
    if (totalBytes <= CACHE_MAX_BYTES) return
    // Сортируем по времени изменения, самые старые файлы вытесняются первыми.
    entries.sort((a, b) => a.mtime - b.mtime)
    let remaining = totalBytes
    for (const entry of entries) {
      if (remaining <= CACHE_MAX_BYTES) break
      try { await unlink(entry.path) } catch { /* best effort */ }
      remaining -= entry.size
    }
  } catch { /* best effort */ }
}

/** Очистить все закэшированные файлы изображений. */
async function clearDiskCache(): Promise<void> {
  try {
    const dir = await getCacheDir()
    if (!dir) return
    const names = await readdir(dir)
    const valid = names.filter(name => /\.(jpg|png|webp)$/i.test(name))
    await Promise.all(valid.map(name => unlink(join(dir, name)).catch(() => {})))
  } catch { /* best effort */ }
}
