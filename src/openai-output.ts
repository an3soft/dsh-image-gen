/** Independent size and quality controls for official and compatible image APIs. */
import type { Config } from './config.js'
import { GIF_FRAME_COUNT_MAX, GIF_FRAME_COUNT_MIN, GIF_FRAME_DURATION_MS_MAX, GIF_FRAME_DURATION_MS_MIN, GIF_SHEET_MAX_EDGE, type GifOutputRequest, type StudioOption } from './shared.js'
export { compatGenerationExtraBody, compatWatermarkField, compatWatermarkOptions } from './watermark.js'

export const PROVIDER_DEFAULT_QUALITY = '__default__'
export const DEFAULT_COMPAT_QUALITIES = ['auto', 'low', 'medium', 'high']
const LEGACY_SIZES = ['1024x1024', '1536x1024', '1024x1536']
const OPENAI_SIZES: Record<string, Record<string, string>> = {
  '1:1': { '1K': '1024x1024', '2K': '2048x2048' },
  '3:2': { '1K': '1536x1024', '2K': '2304x1536' },
  '2:3': { '1K': '1024x1536', '2K': '1536x2304' },
  '4:3': { '1K': '1152x864', '2K': '2048x1536' },
  '3:4': { '1K': '864x1152', '2K': '1536x2048' },
  '16:9': { '1K': '1536x864', '2K': '2048x1152', '4K': '3840x2160' },
  '9:16': { '1K': '864x1536', '2K': '1152x2048', '4K': '2160x3840' },
}

function flexibleSizeModel(model: string): boolean {
  return /^gpt-image-2(?:$|[-.])/.test(model)
}

export function officialSizeTable(config: Config, model: string): Record<string, Record<string, string>> {
  if (config.openaiSizes && Object.keys(config.openaiSizes).length > 0) return config.openaiSizes
  if (flexibleSizeModel(model)) return OPENAI_SIZES
  return { '1:1': { '1K': LEGACY_SIZES[0]! }, '3:2': { '1K': LEGACY_SIZES[1]! }, '2:3': { '1K': LEGACY_SIZES[2]! } }
}

/** Check the official model contract before spending a request. Relays own their size contract. */
export function validateOfficialSize(model: string, size: string): void {
  if (size === 'auto') return
  if (!flexibleSizeModel(model)) {
    if (!LEGACY_SIZES.includes(size)) throw new Error(`Модель ${model} не поддерживает размер ${size}; используйте 1024x1024, 1536x1024 или 1024x1536`)
    return
  }
  const match = /^(\d+)x(\d+)$/.exec(size)
  const width = Number(match?.[1])
  const height = Number(match?.[2])
  const pixels = width * height
  if (!match || width % 16 !== 0 || height % 16 !== 0 || Math.max(width, height) > 3840
    || pixels < 655_360 || pixels > 8_294_400 || Math.max(width, height) > 3 * Math.min(width, height)) {
    throw new Error(`Некорректный размер OpenAI ${size}: сторона должна быть кратна 16 и не превышать 3840, соотношение от 1:3 до 3:1, число пикселей от 655360 до 8294400`)
  }
}

interface GifRequestOptions {
  outputFormat?: string | undefined
  frameCount?: number | undefined
  frameDurationMs?: number | undefined
}

/** Output formats the OpenAI images contract can return besides a still raster image. */
export type ImageOutputFormat = 'gif' | 'svg'

/** A type alias (not an interface) so it satisfies the adapter's Record<string, unknown> extraBody. */
type OutputRequestFields = {
  output_format?: ImageOutputFormat
  frame_count?: number
  frame_duration_ms?: number
}

type GifRequestFields = {
  output_format?: 'gif'
  frame_count?: number
  frame_duration_ms?: number
}

/**
 * Fold one call's output-format parameters into OpenAI images request fields.
 *
 * `gif` keeps the frame controls; `svg` is a single vector document, so the
 * frame controls are rejected rather than silently dropped. A call that only
 * sets frame fields without `output_format` stays an error.
 */
export function outputRequestFields(options: GifRequestOptions): OutputRequestFields {
  if (options.outputFormat === undefined) {
    if (options.frameCount !== undefined || options.frameDurationMs !== undefined) throw new Error('frame_count / frame_duration_ms допустимы только при output_format=gif. For an ordinary still image, omit frame_count and frame_duration_ms; for an animation, also set output_format=gif.')
    return {}
  }
  if (options.outputFormat === 'svg') {
    if (options.frameCount !== undefined || options.frameDurationMs !== undefined) throw new Error('frame_count / frame_duration_ms допустимы только для GIF; SVG — это одно векторное изображение. Omit frame_count and frame_duration_ms for an SVG.')
    return { output_format: 'svg' }
  }
  if (options.outputFormat !== 'gif') throw new Error(`Неподдерживаемый output_format: ${options.outputFormat}; поддерживаются только gif и svg`)
  if (options.frameCount !== undefined && !inRange(options.frameCount, GIF_FRAME_COUNT_MIN, GIF_FRAME_COUNT_MAX)) {
    throw new Error(`GIF frame_count должно быть целым числом от ${String(GIF_FRAME_COUNT_MIN)} до ${String(GIF_FRAME_COUNT_MAX)}`)
  }
  if (options.frameDurationMs !== undefined && !inRange(options.frameDurationMs, GIF_FRAME_DURATION_MS_MIN, GIF_FRAME_DURATION_MS_MAX)) {
    throw new Error(`GIF frame_duration_ms должно быть целым числом от ${String(GIF_FRAME_DURATION_MS_MIN)} до ${String(GIF_FRAME_DURATION_MS_MAX)}`)
  }
  return {
    output_format: 'gif',
    ...(options.frameCount === undefined ? {} : { frame_count: options.frameCount }),
    ...(options.frameDurationMs === undefined ? {} : { frame_duration_ms: options.frameDurationMs }),
  }
}

/** Fold one call's GIF parameters into OpenAI images request fields; anything but a GIF yields {}. */
export function gifRequestFields(options: GifRequestOptions): GifRequestFields {
  const fields = outputRequestFields(options)
  if (fields.output_format !== 'gif') return {}
  return {
    output_format: 'gif',
    ...(fields.frame_count === undefined ? {} : { frame_count: fields.frame_count }),
    ...(fields.frame_duration_ms === undefined ? {} : { frame_duration_ms: fields.frame_duration_ms }),
  }
}

/** Parse the optional workbench controls. Empty fields keep the relay defaults. */
export function workbenchGifOutput(frames: string, duration: string): GifOutputRequest | undefined {
  const frameCount = frames.trim() === '' ? undefined : Number(frames)
  const frameDurationMs = duration.trim() === '' ? undefined : Number(duration)
  if (frameCount !== undefined && !inRange(frameCount, GIF_FRAME_COUNT_MIN, GIF_FRAME_COUNT_MAX)) return undefined
  if (frameDurationMs !== undefined && (!inRange(frameDurationMs, GIF_FRAME_DURATION_MS_MIN, GIF_FRAME_DURATION_MS_MAX) || frameDurationMs % 10 !== 0)) return undefined
  return {
    format: 'gif',
    ...(frameCount === undefined ? {} : { frameCount }),
    ...(frameDurationMs === undefined ? {} : { frameDurationMs }),
  }
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max
}

/**
 * A GIF `size` is the single-frame size: auto or multiples of 16 with the
 * longest edge within the sheet limit. The still-image pixel floor of
 * validateOfficialSize does not apply; the provider judges the frame budget.
 */
export function validateGifFrameSize(size: string): void {
  if (size === 'auto') return
  const match = /^(\d+)x(\d+)$/.exec(size)
  const width = Number(match?.[1])
  const height = Number(match?.[2])
  if (!match || width <= 0 || height <= 0 || width % 16 !== 0 || height % 16 !== 0 || Math.max(width, height) > GIF_SHEET_MAX_EDGE) {
    throw new Error(`Недопустимый размер одного кадра GIF ${size}: сторона должна быть кратна 16 и не превышать ${String(GIF_SHEET_MAX_EDGE)}; все кадры склеиваются в один sheet, его наибольшая сторона также не может превышать ${String(GIF_SHEET_MAX_EDGE)}; чем больше кадров, тем меньше должен быть один кадр`)
  }
}

export function officialQualityOptions(model: string): StudioOption[] {
  const values = ['auto', 'low', 'medium', 'high', ...(/^gpt-image-2\.5-(sunburst|flare)(?:$|-)/.test(model) ? ['xhigh', 'max'] : [])]
  return values.map(value => ({ value, label: value === 'auto' ? 'Авто' : value }))
}

export function compatQualityOptions(config: Config): StudioOption[] {
  const values = [...new Set([...(config.openaiCompatQualityOptions ?? DEFAULT_COMPAT_QUALITIES), config.openaiCompatQuality ?? '']
    .map(value => value.trim()).filter(value => value && value !== PROVIDER_DEFAULT_QUALITY))]
  return [{ value: PROVIDER_DEFAULT_QUALITY, label: 'По умолчанию канала (не отправлять)' }, ...values.map(value => ({ value, label: value }))]
}

export function compatRequestQuality(config: Config, selected?: string): string | undefined {
  const value = (selected ?? config.openaiCompatQuality)?.trim()
  return value && value !== PROVIDER_DEFAULT_QUALITY ? value : undefined
}
