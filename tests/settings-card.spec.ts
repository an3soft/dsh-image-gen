import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'
import { ImageGenerationSettingsCard } from '../src/client/index.js'

// Exercise the actual rendered form handlers without a DOM dependency. Effects
// (host subscriptions and status polling) are outside this form-action harness.
const hooks = vi.hoisted(() => ({
  values: [] as unknown[], cursor: 0, scopeEffects: [] as Array<() => unknown>,
  snapshotEffects: [] as Array<() => unknown>,
  refs: [] as Array<{ current: unknown }>, refCursor: 0,
}))
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  return {
    ...react,
    useId: () => 'test-proxy-panel',
    useEffect(setup: () => unknown, dependencies?: unknown[]) {
      const dependency = dependencies?.[0] as { getSnapshot?: unknown; set?: unknown; subscribe?: unknown } | undefined
      if (typeof dependency?.getSnapshot === 'function' && typeof dependency.set === 'function'
        && typeof dependency.subscribe === 'function') {
        hooks.scopeEffects.push(setup)
        return
      }
      const snapshot = dependency as { writable?: unknown; value?: unknown } | undefined
      if (snapshot !== null && typeof snapshot === 'object' && 'writable' in snapshot && 'value' in snapshot) hooks.snapshotEffects.push(setup)
    },
    useState(initial: unknown) {
      const index = hooks.cursor++
      if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial
      return [hooks.values[index], (next: unknown) => {
        hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next
      }]
    },
    useRef(initial: unknown) {
      const index = hooks.refCursor++
      if (!(index in hooks.refs)) hooks.refs[index] = { current: typeof initial === 'function' ? initial() : initial }
      return hooks.refs[index]
    },
  }
})

type Element = ReactElement<Record<string, any>>
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (node === null || typeof node !== 'object' || !('props' in node)) return []
  const element = node as Element
  return [element, ...elements(element.props.children)]
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('')
  if (node === null || typeof node === 'boolean' || node === undefined) return ''
  if (typeof node !== 'object') return String(node)
  return 'props' in node ? text((node as Element).props.children) : ''
}

function formHarness(lang = 'ru', initialValue: Record<string, unknown> = { openaiCompatBaseURL: 'https://relay.example/v1' }, provider = 'openai-compat', state: { writable?: boolean; status?: 'loading' | 'ready' | 'unavailable'; mode?: 'host' | 'memory' } = {}) {
  let stored = { ...initialValue }
  const setKey = vi.fn(async () => ({ ok: true }))
  const setSetting = vi.fn(async (field: string, value: unknown): Promise<boolean | void> => {
    stored = { ...stored, [field]: value }
  })
  /** Simulate an unsolicited host snapshot push (independent of a write resolving). */
  const hostSet = (field: string, value: unknown): void => { stored = { ...stored, [field]: value } }
  const props = {
    scope: {
      getSnapshot: () => ({ writable: true, value: stored, ...state }),
      subscribe: vi.fn(), set: setSetting,
    },
    credentials: { describe: vi.fn(), set: setKey },
    credentialsAvailable: () => true,
    locale: { getSnapshot: () => ({ active: lang }) },
  } as unknown as Parameters<typeof ImageGenerationSettingsCard>[0]
  const render = () => {
    hooks.cursor = 0
    hooks.refCursor = 0
    return ImageGenerationSettingsCard(props)
  }
  const row = () => elements(render()).find(element => element.key === provider
    && element.props.className?.startsWith('dsh-ig-provider-row'))!
  const find = (predicate: (element: Element) => boolean) => elements(row()).find(predicate)!
  const channelRow = () => elements(render()).find(element => element.props.className?.includes('dsh-ig-compat-channel-row'))
  const findChannel = (predicate: (element: Element) => boolean) => elements(channelRow()).find(predicate)
  // The card renders open on the plugin's own page now, so the provider row
  // and the advanced section (proxy, tldraw license) still need clicks to expand.
  find(element => element.props.className === 'dsh-ig-provider-head').props.onClick()
  elements(render()).find(element => element.props['data-advanced-disclosure'] !== undefined)!.props.onClick()
  return {
    setKey, setSetting, hostSet,
    expand: () => find(element => element.props.className === 'dsh-ig-provider-head').props.onClick(),
    expandAdvanced: () => {
      const disclosure = elements(render()).find(element => element.props['data-advanced-disclosure'] !== undefined)!
      if (disclosure.props['aria-expanded'] !== true) disclosure.props.onClick()
    },
    cardText: () => text(render()),
    settingInput: (label: string) => {
      const field = elements(render()).find(element => element.type === 'label' && text(element).startsWith(label))!
      return elements(field).find(element => element.type === 'input')!
    },
    syncScope: () => {
      for (const setup of hooks.scopeEffects.splice(0)) setup()
      // React reruns the field-sync effect when the snapshot state changes.
      hooks.snapshotEffects.splice(0)
      render()
      for (const setup of hooks.snapshotEffects.splice(0)) setup()
    },
    rowText: () => text(row()),
    providerHeadChildren: () => elements(row()).find(element => element.props.className === 'dsh-ig-provider-head-row')!.props.children as Element[],
    addChannel: () => elements(render()).find(element => element.props['aria-label'] === (lang === 'ru' ? 'Добавить OpenAI-совместимый канал' : 'Add OpenAI-compatible channel'))!.props.onClick(),
    channelExists: () => channelRow() !== undefined,
    channelText: () => text(channelRow()),
    channelField: (label: string, value: string) => {
      const field = findChannel(element => element.type === 'label' && text(element).startsWith(label))!
      elements(field).find(element => ['input', 'textarea', 'select'].includes(String(element.type)))!.props.onChange({ target: { value } })
    },
    saveChannel: () => findChannel(element => element.type === 'form')!.props.onSubmit({ preventDefault() {} }),
    removeChannel: () => findChannel(element => element.type === 'button' && text(element) === (lang === 'ru' ? 'Удалить канал' : 'Remove channel'))!.props.onClick(),
    typeURL: (value: string) => find(element => element.props.type === 'url').props.onChange({ target: { value } }),
    urlValue: () => find(element => element.props.type === 'url').props.value,
    typeKey: (value: string) => find(element => element.props.type === 'password').props.onChange({ target: { value } }),
    keyValue: () => find(element => element.props.type === 'password').props.value,
    field: (label: string, value: string) => {
      const field = find(element => element.type === 'label' && text(element).startsWith(label))
      elements(field).find(element => ['input', 'textarea', 'select'].includes(String(element.type)))!.props.onChange({ target: { value } })
    },
    disabled: (label: string) => find(element => element.type === 'button' && text(element) === label).props.disabled,
    click: (label: string) => find(element => element.type === 'button' && text(element) === label).props.onClick(),
    save: () => find(element => element.type === 'form').props.onSubmit({ preventDefault() {} }),
  }
}

beforeEach(() => {
  hooks.values = []; hooks.cursor = 0; hooks.scopeEffects = []
  hooks.refs = []; hooks.refCursor = 0
})
afterEach(() => { vi.unstubAllGlobals() })

describe('settings card credential actions', () => {
  it.each(['ru', 'en'])('saves and reopens the global cloud timeout in %s', async lang => {
    const form = formHarness(lang)
    const label = lang === 'ru' ? 'Таймаут облачной генерации (секунды)' : 'Cloud generation timeout (seconds)'
    expect(form.settingInput(label).props.value).toBe(150)
    expect(form.settingInput(label).props).toMatchObject({ min: '5', max: '3600', step: '1' })
    form.settingInput(label).props.onChange({ target: { value: '240' } })
    form.settingInput(label).props.onBlur()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('cloudTimeoutMs', 240_000))
    hooks.values = []
    expect(form.settingInput(label).props.value).toBe(240)
    expect(form.cardText()).toContain(lang === 'ru' ? 'Не влияет на каналы подписок и ComfyUI' : 'Does not affect subscription channels or ComfyUI')
  })

  it('restores the saved cloud timeout when the host rejects the write', async () => {
    const form = formHarness('ru', { cloudTimeoutMs: 240_000 })
    const label = 'Таймаут облачной генерации (секунды)'
    form.setSetting.mockRejectedValueOnce(new Error('timeout-write-rejected'))
    form.settingInput(label).props.onChange({ target: { value: '300' } })
    form.settingInput(label).props.onBlur()
    await vi.waitFor(() => expect(form.cardText()).toContain('timeout-write-rejected'))
    expect(form.settingInput(label).props.value).toBe(240)
  })

  it.each(['', '4', '3601', '5.5'].flatMap(value =>
    [undefined, 240_000].map(cloudTimeoutMs => ({ value, cloudTimeoutMs })),
  ))('restores the saved cloud timeout on blur for invalid input "$value" ($cloudTimeoutMs)', ({ value, cloudTimeoutMs }) => {
    const form = formHarness('ru', { cloudTimeoutMs })
    const label = 'Таймаут облачной генерации (секунды)'
    form.settingInput(label).props.onChange({ target: { value } })
    form.settingInput(label).props.onBlur()
    expect(form.settingInput(label).props.value).toBe((cloudTimeoutMs ?? 150_000) / 1000)
    expect(form.setSetting).not.toHaveBeenCalled()
  })

  it.each(['ru', 'en'])('saves and reopens the tldraw license key in %s', async lang => {
    const form = formHarness(lang)
    const label = lang === 'ru' ? 'tldraw License Key' : 'tldraw license key'
    expect(form.settingInput(label).props.value).toBe('')
    form.settingInput(label).props.onChange({ target: { value: '  tldraw-abc123  ' } })
    form.settingInput(label).props.onBlur()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('tldrawLicenseKey', 'tldraw-abc123'))
    hooks.values = []
    form.expandAdvanced()
    expect(form.settingInput(label).props.value).toBe('tldraw-abc123')
    expect(form.cardText()).toContain(lang === 'ru' ? 'через ~5 секунд перестаёт отрисовываться' : 'stops rendering after about five seconds')
  })

  it('restores the saved tldraw license key when the host rejects the write', async () => {
    const form = formHarness('ru', { tldrawLicenseKey: 'tldraw-saved' })
    form.setSetting.mockRejectedValueOnce(new Error('license-write-rejected'))
    form.settingInput('tldraw License Key').props.onChange({ target: { value: 'tldraw-other' } })
    form.settingInput('tldraw License Key').props.onBlur()
    await vi.waitFor(() => expect(form.cardText()).toContain('license-write-rejected'))
    expect(form.settingInput('tldraw License Key').props.value).toBe('tldraw-saved')
  })

  it('keeps a newer tldraw license draft when a stale snapshot and save land later', async () => {
    const form = formHarness('ru', { tldrawLicenseKey: 'tldraw-old' })
    let resolveSave!: (value: boolean | void) => void
    form.setSetting.mockImplementationOnce(() => new Promise(resolve => { resolveSave = resolve }))
    const label = 'tldraw License Key'
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-a' } })
    form.settingInput(label).props.onBlur()
    expect(form.setSetting).toHaveBeenCalledWith('tldrawLicenseKey', 'tldraw-a')
    // The user keeps typing while the first write is still in flight.
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-b' } })
    // A host snapshot carrying the older submitted value must not win.
    form.hostSet('tldrawLicenseKey', 'tldraw-a')
    form.syncScope()
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
    resolveSave(true)
    await vi.waitFor(() => expect(form.cardText()).toContain('Сохранено'))
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
  })

  it('keeps a newer tldraw license draft when the earlier save fails', async () => {
    const form = formHarness('ru', { tldrawLicenseKey: 'tldraw-old' })
    let rejectSave!: (error: Error) => void
    form.setSetting.mockImplementationOnce(() => new Promise((_, reject) => { rejectSave = reject }))
    const label = 'tldraw License Key'
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-a' } })
    form.settingInput(label).props.onBlur()
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-b' } })
    rejectSave(new Error('license-write-rejected'))
    await vi.waitFor(() => expect(form.cardText()).toContain('license-write-rejected'))
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
  })

  it('lets the newest of two in-flight tldraw license saves win', async () => {
    const form = formHarness('ru', { tldrawLicenseKey: 'tldraw-old' })
    const resolvers: Array<(value: boolean | void) => void> = []
    form.setSetting.mockImplementation((_field: string, _value: unknown) => new Promise(resolve => { resolvers.push(resolve) }))
    const label = 'tldraw License Key'
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-a' } })
    form.settingInput(label).props.onBlur()
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-b' } })
    form.settingInput(label).props.onBlur()
    expect(form.setSetting).toHaveBeenNthCalledWith(1, 'tldrawLicenseKey', 'tldraw-a')
    expect(form.setSetting).toHaveBeenNthCalledWith(2, 'tldrawLicenseKey', 'tldraw-b')
    resolvers[0]!(true)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
    resolvers[1]!(true)
    await vi.waitFor(() => expect(form.cardText()).toContain('Сохранено'))
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
  })

  it('adopts an external tldraw license change while the draft is untouched', () => {
    const form = formHarness('ru', { tldrawLicenseKey: 'tldraw-a' })
    const label = 'tldraw License Key'
    expect(form.settingInput(label).props.value).toBe('tldraw-a')
    form.hostSet('tldrawLicenseKey', 'tldraw-b')
    form.syncScope()
    expect(form.settingInput(label).props.value).toBe('tldraw-b')
  })

  it('writes a tldraw license key once when Enter is followed by blur', async () => {
    const form = formHarness('ru')
    const label = 'tldraw License Key'
    form.settingInput(label).props.onChange({ target: { value: 'tldraw-abc123' } })
    form.settingInput(label).props.onKeyDown({ key: 'Enter' })
    form.settingInput(label).props.onBlur()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledTimes(1))
    expect(form.setSetting).toHaveBeenCalledWith('tldrawLicenseKey', 'tldraw-abc123')
  })

  it('keeps unsaved provider drafts when a proxy-only snapshot lands', () => {
    const form = formHarness('ru', { openaiCompatBaseURL: 'https://relay.example/v1', openaiCompatModel: 'generation-model' })
    form.syncScope() // mount-time sync seeds the last persisted derivation
    // Two in-progress edits in the same row, neither saved yet.
    form.typeURL('https://draft.example/v1')
    form.field('Модель image-to-image', 'draft-edit-model')
    // A host push that only carries proxy settings must not reset either draft.
    form.hostSet('providerProxies', { 'openai-compat': { mode: 'direct' } })
    form.syncScope()
    expect(form.urlValue()).toBe('https://draft.example/v1')
    expect(form.settingInput('Модель image-to-image').props.value).toBe('draft-edit-model')
    // A field without a draft keeps tracking its persisted value.
    form.hostSet('openaiCompatModel', 'host-generation-model')
    form.syncScope()
    expect(form.settingInput('Модель по умолчанию').props.value).toBe('host-generation-model')
    expect(form.urlValue()).toBe('https://draft.example/v1')
  })

  it('adopts host model-list updates after an unchanged blur rebuilds the models array', async () => {
    const form = formHarness('ru', { openaiCompatBaseURL: 'https://relay.example/v1', openaiCompatModel: 'generation-model' })
    form.syncScope()
    // Blurring the untouched default-model input rebuilds the models array with equal contents.
    form.settingInput('Модель по умолчанию').props.onBlur()
    // A host-side list update must still reach the row and survive a save.
    form.hostSet('openaiCompatModels', ['host-a', 'host-b'])
    form.syncScope()
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatModels', expect.arrayContaining(['host-a', 'host-b'])))
  })

  it.each(['ru', 'en'])('saves, reopens and clears the separate edit model with the SiliconFlow format in %s', async lang => {
    const form = formHarness(lang, { openaiCompatBaseURL: 'https://relay.example/v1', openaiCompatModel: 'generation-model' })
    const modelLabel = lang === 'ru' ? 'Модель image-to-image' : 'Editing model'
    const formatLabel = lang === 'ru' ? 'Формат запроса image-to-image' : 'Edit request format'
    form.field(modelLabel, ' Qwen/Qwen-Image-Edit ')
    form.field(formatLabel, 'siliconflowJson')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatEditFormat', 'siliconflowJson'))
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatEditModel', 'Qwen/Qwen-Image-Edit')
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatModel', 'generation-model')
    hooks.values = []
    form.expand()
    expect(form.rowText()).toContain(lang === 'ru' ? 'Размер правки определяется референсом' : 'Edit dimensions follow the reference')
    form.field(modelLabel, '')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatEditModel', ''))
  })

  it('automatically recognizes the official SiliconFlow endpoint while keeping reference instructions visible', () => {
    const form = formHarness('ru', { openaiCompatBaseURL: 'https://api.siliconflow.cn/v1', openaiCompatModel: 'Qwen/Qwen-Image', openaiCompatEditModel: 'Qwen/Qwen-Image-Edit-2509' })
    expect(form.rowText()).toContain('Авто: JSON-формат официального интерфейса')
    expect(form.rowText()).toContain('Edit-2509 — до трёх')
    expect(form.rowText()).toContain('Дополнительные JSON-поля')
  })

  it.each(['Получить модели', 'Проверить соединение'])('requires saving a changed Google protocol before %s', action => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const form = formHarness('ru', {}, 'google')
    form.field('Протокол запроса', 'native')
    form.click(action)
    expect(form.rowText()).toContain('Протокол запроса не сохранён')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['ru', 'en'])('saves and reopens the Google native protocol setting in %s', async lang => {
    const form = formHarness(lang, {}, 'google')
    form.field(lang === 'ru' ? 'Протокол запроса' : 'Request protocol', 'native')
    form.typeURL('https://relay.example/v1beta')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('googleNative', true))
    expect(form.setSetting).toHaveBeenCalledWith('googleEndpoint', 'https://relay.example/v1beta')
    hooks.values = []
    form.expand()
    expect(form.rowText()).toContain('https://example.com/v1beta')
    form.field(lang === 'ru' ? 'Протокол запроса' : 'Request protocol', 'interactions')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('googleNative', false))
  })

  it.each([
    { openaiCompatBaseURL: 'https://token.sensenova.cn/v1', openaiCompatModel: 'sensenova-u1.5-lite' },
    { openaiCompatBaseURL: 'https://workspace-123.cn-beijing.maas.aliyuncs.com/compatible-mode/v1', openaiCompatModel: 'qwen-image-3.0' },
  ])('exposes JSON edit fields for a recognized official endpoint without a manual format switch', async config => {
    const form = formHarness('ru', config)
    expect(form.rowText()).toContain('Авто: JSON-формат официального интерфейса')
    form.field('Дополнительные JSON-поля', '{"watermark":false,"prompt_extend":false}')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatEditExtra', { watermark: false, prompt_extend: false }))
  })
  it('saves independent resolution, quality and generation JSON fields', async () => {
    const form = formHarness()
    form.field('Таблица пользовательских размеров', '{"16:9":{"2K":"2048x1152"}}')
    form.field('Качество генерации по умолчанию', ' high ')
    form.field('Доступные значения качества', 'low, high, high')
    form.field('Дополнительные поля text-to-image', '{"watermark":false,"prompt_extend":false}')
    form.save()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatExtraBody', { watermark: false, prompt_extend: false }))
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatSizes', { '16:9': { '2K': '2048x1152' } })
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatQuality', 'high')
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatQualityOptions', ['low', 'high'])
  })
  it.each(['[]', '{broken'])('rejects invalid generation JSON %s before any settings or key write', async invalid => {
    const form = formHarness()
    form.typeKey('test-draft')
    form.field('Дополнительные поля text-to-image', invalid)
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('корректным JSON-объектом'))
    expect(form.setSetting).not.toHaveBeenCalled()
    expect(form.setKey).not.toHaveBeenCalled()
  })
  it('rejects unsupported official sizes before saving any field', async () => {
    const form = formHarness('ru', { openaiModel: 'gpt-image-2' }, 'openai')
    form.field('Таблица пользовательских размеров', '{"1:1":{"4K":"4096x4096"}}')
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('размер'))
    expect(form.setSetting).not.toHaveBeenCalled()
  })
  it.each(['Получить модели', 'Проверить соединение'])('asks to save before %s without sending a request or storing the draft', async action => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({ ok: true, json: async (): Promise<Record<string, unknown>> => ({ ok: false, reason: 'missing-key' }) }))
    vi.stubGlobal('fetch', fetch)
    const form = formHarness()
    form.typeKey('  sk-draft  ')
    form.click(action)
    await vi.waitFor(() => expect(form.rowText()).toContain('Сначала сохраните API Key'))
    expect(fetch).not.toHaveBeenCalled()
    expect(form.setKey).not.toHaveBeenCalled()
    expect(form.keyValue()).toBe('  sk-draft  ')
  })

  it('also blocks probing a replacement key when a previous key was saved', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const form = formHarness('en')
    form.typeKey('sk-old')
    form.save()
    await vi.waitFor(() => expect(form.keyValue()).toBe(''))
    form.typeKey('sk-replacement')
    form.click('Test connection')
    expect(form.rowText()).toContain('Save the API key first')
    expect(fetch).not.toHaveBeenCalled()
    expect(form.setKey).toHaveBeenCalledTimes(1)
  })

  it('clears old model and connection errors after saving, then allows model fetching', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({ ok: true, json: async (): Promise<Record<string, unknown>> => ({ ok: false, reason: 'missing-key' }) }))
    vi.stubGlobal('fetch', fetch)
    const form = formHarness()
    form.click('Получить модели')
    await vi.waitFor(() => expect(form.rowText()).toContain('Key не настроен'))
    form.click('Проверить соединение')
    await vi.waitFor(() => expect(form.rowText().match(/Key не настроен/g)).toHaveLength(2))
    form.typeKey('  sk-saved  ')
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Сохранено'))
    expect(form.setKey).toHaveBeenCalledWith('DSH_IMAGE_GEN_OPENAI_COMPAT_KEY', 'sk-saved')
    expect(form.keyValue()).toBe('')
    expect(form.rowText()).not.toContain('Key не настроен')
    fetch.mockResolvedValue({ ok: true, json: async () => ({ ok: true, models: ['gpt-image-1'] }) })
    form.click('Получить модели')
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
    expect(JSON.parse(fetch.mock.calls[2]![1].body as string)).toEqual({ provider: 'openai-compat', action: 'models' })
  })

  it.each(['Получить модели', 'Проверить соединение'])('disables saving until the outstanding %s request finishes', async action => {
    let finish!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finish = resolve })))
    const form = formHarness()
    form.click(action)
    expect(form.disabled('Сохранить')).toBe(true)
    finish(new Response(JSON.stringify({ ok: false, reason: 'missing-key' })))
    await vi.waitFor(() => expect(form.disabled('Сохранить')).toBe(false))
  })

  it('disables model fetching and probing while the key is being saved', async () => {
    const form = formHarness()
    let finish!: () => void
    form.setSetting.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    form.typeKey('sk-draft')
    form.save()
    expect(form.disabled('Получить модели')).toBe(true)
    expect(form.disabled('Проверить соединение')).toBe(true)
    finish()
    await vi.waitFor(() => expect(form.disabled('Проверить соединение')).toBe(false))
    expect(form.disabled('Получить модели')).toBe(false)
  })

  it('preserves the draft and earlier model error when saving fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ok: false, reason: 'missing-key' }) })))
    const form = formHarness()
    form.click('Получить модели')
    await vi.waitFor(() => expect(form.rowText()).toContain('Key не настроен'))
    form.typeKey('sk-draft')
    form.setSetting.mockRejectedValueOnce(new Error('Settings unavailable'))
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Settings unavailable'))
    expect(form.rowText()).toContain('Key не настроен')
    expect(form.keyValue()).toBe('sk-draft')
    expect(form.setKey).not.toHaveBeenCalled()
  })
})

describe('settings card compat channels', () => {
  it('places the add button after the default channel disclosure', () => {
    const form = formHarness()
    const children = form.providerHeadChildren()
    expect(children[0]!.props.className).toBe('dsh-ig-provider-head')
    expect(children[1]!.props['aria-label']).toBe('Добавить OpenAI-совместимый канал')
  })

  it('removes an unsaved draft immediately without writing settings', async () => {
    vi.stubGlobal('window', { confirm: vi.fn(() => true) })
    const form = formHarness()
    form.addChannel()
    expect(form.channelExists()).toBe(true)
    form.removeChannel()
    await vi.waitFor(() => expect(form.channelExists()).toBe(false))
    expect(form.setSetting).not.toHaveBeenCalled()
  })

  it('saves a newly added channel with its own endpoint and model', async () => {
    const form = formHarness()
    form.addChannel()
    form.channelField('Адрес интерфейса', 'https://relay-b.example/v1')
    form.channelField('Модель по умолчанию', 'relay-b-model')
    form.saveChannel()
    await vi.waitFor(() => expect(form.setSetting).toHaveBeenCalledWith('openaiCompatChannels', [
      expect.objectContaining({ label: 'OpenAI Compatible 2', baseURL: 'https://relay-b.example/v1', model: 'relay-b-model', models: ['relay-b-model'] }),
    ]))
    expect(form.channelExists()).toBe(true)
  })

  it('removes a persisted channel after the accepted write and resets its active selection', async () => {
    vi.stubGlobal('window', { confirm: vi.fn(() => true) })
    const form = formHarness('ru', {
      openaiCompatActiveChannel: 'relay-b',
      openaiCompatChannels: [{ id: 'relay-b', label: 'Relay B', keyRef: 'DSH_IMAGE_GEN_OPENAI_COMPAT_KEY_RELAY_B', baseURL: 'https://relay-b.example/v1', model: 'relay-b-model' }],
    })
    expect(form.channelExists()).toBe(true)
    form.removeChannel()
    await vi.waitFor(() => expect(form.channelExists()).toBe(false))
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatChannels', [])
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatActiveChannel', 'default')
  })
})

describe('settings card host state', () => {
  it('reads a form that became ready between render and subscription instead of staying disabled', () => {
    const state = { writable: true, status: 'loading' as 'loading' | 'ready', mode: 'host' as const }
    const form = formHarness('en', {}, 'openai-compat', state)
    expect(form.disabled('Save')).toBe(true)
    state.status = 'ready'
    form.syncScope()
    expect(form.disabled('Save')).toBe(false)
    expect(form.cardText()).not.toContain('Settings are loading')
  })
  it('explains remote memory mode instead of telling users to edit a profile file', () => {
    const form = formHarness('ru', {}, 'openai-compat', { writable: false, status: 'unavailable', mode: 'memory' })
    expect(form.cardText()).toContain('не поддерживает сохранение на хост')
    expect(form.cardText()).not.toContain('Настройки заданы файлом конфигурации')
    expect(form.disabled('Сохранить')).toBe(true)
  })

  it('blocks writes while the real host form is loading even when writable is true', async () => {
    const form = formHarness('en', {}, 'openai-compat', { writable: true, status: 'loading', mode: 'host' })
    expect(form.cardText()).toContain('Settings are loading')
    expect(form.disabled('Save')).toBe(true)
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Settings are loading'))
    expect(form.setSetting).not.toHaveBeenCalled()
    expect(form.setKey).not.toHaveBeenCalled()
  })

  it('explains an unavailable namespace and refuses writes without claiming success', async () => {
    const form = formHarness('ru', {}, 'openai-compat', { writable: true, status: 'unavailable', mode: 'host' })
    expect(form.cardText()).toContain('Хост ещё не предоставил настройки генерации изображений')
    expect(form.disabled('Сохранить')).toBe(true)
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Хост ещё не предоставил настройки генерации изображений'))
    expect(form.setSetting).not.toHaveBeenCalled()
  })

  it('keeps an actual read-only document distinct from unavailable services', () => {
    const form = formHarness('ru', {}, 'openai-compat', { writable: false, status: 'ready', mode: 'host' })
    expect(form.cardText()).toContain('Настройки заданы файлом конфигурации')
    expect(form.cardText()).not.toContain('Хост ещё не предоставил настройки генерации изображений')
    expect(form.disabled('Сохранить')).toBe(true)
  })
})

describe('settings card endpoint actions', () => {
  it.each(['Получить модели', 'Проверить соединение'])('asks to save a newly entered relay address before %s', async action => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: false, reason: 'error', message: 'Base URL is not configured' }) }))
    vi.stubGlobal('fetch', fetch)
    const form = formHarness('ru', {})
    form.typeURL('https://relay.example/v1')
    form.click(action)
    expect(form.rowText()).toContain('Адрес интерфейса не сохранён')
    expect(fetch).not.toHaveBeenCalled()
    expect(form.setSetting).not.toHaveBeenCalled()
  })

  it.each(['Получить модели', 'Проверить соединение'])('asks for an empty relay address before %s', action => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const form = formHarness('ru', {})
    form.click(action)
    expect(form.rowText()).toContain('Укажите и сохраните адрес интерфейса')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['Получить модели', 'Проверить соединение'])('allows %s after the edited address is saved', async action => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, models: ['gpt-image-1'] }) }))
    vi.stubGlobal('fetch', fetch)
    const form = formHarness()
    form.typeURL('https://replacement.example/v1')
    form.click(action)
    expect(fetch).not.toHaveBeenCalled()
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Сохранено'))
    expect(form.setSetting).toHaveBeenCalledWith('openaiCompatBaseURL', 'https://replacement.example/v1')
    form.click(action)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  })

  it('keeps blocking requests when the address write is refused', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const form = formHarness()
    form.typeURL('https://replacement.example/v1')
    form.setSetting.mockImplementationOnce(async () => {}).mockResolvedValueOnce(false)
    form.save()
    await vi.waitFor(() => expect(form.rowText()).toContain('Не удалось сохранить один из параметров'))
    form.click('Получить модели')
    expect(form.rowText()).toContain('Адрес интерфейса не сохранён')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['Получить модели', 'Проверить соединение'])('localizes a missing saved address returned by the host during %s', async action => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ ok: false, reason: 'error', message: 'Base URL is not configured' }) })))
    const form = formHarness()
    form.click(action)
    await vi.waitFor(() => expect(form.rowText()).toContain('Сохранённый адрес интерфейса не найден'))
    expect(form.rowText()).not.toContain('Base URL is not configured')
  })

  it('checks edited official addresses too, while allowing unchanged defaults', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }))
    vi.stubGlobal('fetch', fetch)
    const form = formHarness('en', {}, 'openai')
    form.typeURL('https://relay.example/v1')
    form.click('Test connection')
    expect(form.rowText()).toContain('The endpoint address has not been saved')
    expect(fetch).not.toHaveBeenCalled()
    form.typeURL('  https://api.openai.com/v1  ')
    form.click('Test connection')
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  })
})
