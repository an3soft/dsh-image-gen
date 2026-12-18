import { useEffect, useMemo, useRef, useState, type FC } from 'react'
import { AlertTriangle, Check, Clipboard, ExternalLink, ImageIcon, ImagePlus, LoaderCircle, Maximize2, Search, Shuffle, Sparkles, Star, Trash2, X } from 'lucide-react'
import { INSPIRATION_ROUTE } from '../shared.js'
import type { InspirationCase, InspirationCatalog, InspirationSource } from '../inspiration.js'
import { clearInspirationImageCache, evictInspirationImage, fetchInspirationImage } from './inspiration-image-cache.js'
import { loadCachedInspirationCatalog, saveCachedInspirationCatalog } from './inspiration-catalog-cache.js'
import {
  BAOYU_COMPOSER_SOURCE_ID,
  BAOYU_DEFAULT_SELECTION,
  BAOYU_LABELS_RU,
  BAOYU_MOODS,
  BAOYU_PALETTES,
  BAOYU_RENDERINGS,
  BAOYU_TEXT_LEVELS,
  BAOYU_TYPES,
  composeBaoyuPrompt,
  randomBaoyuSelection,
  type BaoyuSelection,
} from '../baoyu-compose.js'
import type { LocaleService } from './gallery-view.js'

type Language = 'ru' | 'en'

const FAVORITES_STORAGE_KEY = 'dsh-ig-inspiration-favorites'

function loadInspirationFavorites(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return new Set(parsed)
    }
  } catch { /* best effort */ }
  return new Set()
}

function saveInspirationFavorites(favorites: Set<string>): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(favorites)))
  } catch { /* best effort */ }
}

const TAG_MAP_RU: Record<string, string> = {
  // ── Все категории (Categories) ──────────────────────────
  'Architecture & Spaces': 'Архитектура и пространства',
  'Brand & Logos': 'Бренды и логотипы',
  'Characters & People': 'Персонажи и люди',
  'Charts & Infographics': 'Диаграммы и инфографика',
  'Documents & Publishing': 'Документы и издательство',
  'History & Classical Themes': 'История и классика',
  'Illustration & Art': 'Иллюстрация и искусство',
  'Other Use Cases': 'Прочие кейсы',
  'Photography & Realism': 'Фотография и реализм',
  'Posters & Typography': 'Постеры и типографика',
  'Products & E-commerce': 'Продукты и e-commerce',
  'Scenes & Storytelling': 'Сцены и сторителлинг',
  'UI & Interfaces': 'UI-интерфейсы',

  // ── Все стили (Styles) ──────────────────────────────
  '3D': '3D-рендер',
  'Architecture': 'Архитектура',
  'Brand': 'Бренд-визуал',
  'Character': 'Персонажи',
  'Characters': 'Группы персонажей',
  'Charts': 'Диаграммы',
  'Classical': 'Классическое искусство',
  'Documents': 'Документы и издательство',
  'History': 'История и культура',
  'Illustration': 'Иллюстрация от руки',
  'Infographic': 'Инфографика',
  'Photography': 'Фотография и реализм',
  'Poster': 'Постеры и обложки',
  'Product': 'Продуктовый дизайн',
  'Products': 'Коммерческие продукты',
  'Realistic': 'Реализм',
  'Scenes': 'Концепт-сцены',
  'UI': 'UI-интерфейсы',

  // ── Все сцены (Scenes) ──────────────────────────────
  'Commerce': 'Коммерция и e-commerce',
  'Creative': 'Креативный дизайн',
  'Education': 'Образование и популяризация',
  'Fashion': 'Мода и тренды',
  'Food': 'Еда и рестораны',
  'Social': 'Соцсети',
  'Story': 'Сюжет и история',
  'Tech': 'Технологии и будущее',
  'Travel': 'Путешествия',

  // ── Прочие частые теги и тестовые случаи ────────────────────────
  'Art': 'Художественное творчество',
  'Minimalist': 'Минимализм',
  'Vintage': 'Винтажная плёнка',
  'Cyberpunk': 'Киберпанк',
  'Anime': 'Аниме',
  'Watercolor': 'Акварель',
  'Oil Painting': 'Масляная живопись',
}

function translateTag(name: string, lang: Language): string {
  if (lang !== 'ru') return name
  return TAG_MAP_RU[name] ?? name
}

const COPY = {
  ru: {
    kicker: 'Вдохновение Prompt', title: 'Материалы для вдохновения', subtitle: 'Ищите композицию, фактуру и работу с текстом в публичных кейсах, а затем возвращайте идею в Studio для доработки.',
    refresh: 'Проверить обновления', refreshing: 'Обновление…', clearCache: 'Очистить кэш', clearingCache: 'Очистка…', cacheCleared: 'Локальный кэш изображений очищен', cacheClearFailed: 'Не удалось очистить кэш', clearCacheRestart: 'Бэкенд не готов, перезапустите DSH',
    clearModalTitle: 'Очистить локальный кэш изображений?', clearModalDesc: 'Локально сохранённые изображения вдохновения будут удалены для освобождения места. Список кейсов, Prompt и ваши закладки не затронуты; при следующем просмотре изображения загрузятся заново.', cancel: 'Отмена', confirmClear: 'Очистить',
    allCategories: 'Все категории', allStyles: 'Все стили', allScenes: 'Все сцены', categoryNav: 'Навигация по категориям',
    search: 'Поиск кейсов, Prompt, стилей…', results: 'Найдено кейсов: {count}', noResults: 'Подходящих материалов нет. Попробуйте другое слово или фильтр.',
    selectHint: 'Выберите материал, чтобы увидеть полный Prompt и перенести его в Studio.', prompt: 'Полный Prompt', copy: 'Копировать Prompt', copied: 'Скопировано', use: 'Использовать этот Prompt', source: 'Открыть источник',
    useReference: 'Промпт + референс', referenceLoading: 'Загрузка референса…', referenceFailed: 'Не удалось загрузить референс; повторите попытку',
    loading: 'Загрузка библиотеки…', loadFailed: 'Не удалось загрузить библиотеку; повторите позже.', copyFailed: 'Не удалось скопировать', retry: 'Перезагрузить', imageFailed: 'Изображение временно недоступно', featured: 'Избранное', updated: 'Библиотека обновлена (записей: {count})', updateFailed: 'Обновление не удалось; используется встроенная библиотека.',
    allLoaded: 'Показаны все кейсы ({count})', onlyFavorites: 'Только избранное', noFavorites: 'Пока нет избранных кейсов; нажмите звёздочку при просмотре, чтобы сохранить.',
    favorite: 'В Избранное', favorited: 'В Избранном', zoomHint: 'Нажмите, чтобы увеличить', close: 'Закрыть',
    composeTab: 'Композитор Baoyu',
    composeHint: 'Свободная комбинация пяти измерений для создания Prompt обложки; данные из навыка обложек Baoyu (JimLiu/baoyu-skills, MIT).',
    composeType: 'Тип', composePalette: 'Палитра', composeRendering: 'Рендеринг', composeText: 'Текст', composeMood: 'Настроение',
    composeTitleLabel: 'Заголовок', composeTitlePlaceholder: 'Введите заголовок обложки (обязателен, если уровень текста содержит заголовок)', composeTitleRequired: 'Для этого уровня текста сначала введите заголовок.',
    composeRandomize: 'Случайная комбинация', composeUse: 'Сгенерировать с этим Prompt', composeCombos: 'Комбинаций: {count}', composePreview: 'Предпросмотр собранного Prompt',
  },
  en: {
    kicker: 'Prompt inspiration', title: 'Inspiration', subtitle: 'Explore public examples, then bring a prompt back to Studio to make it your own.',
    refresh: 'Check updates', refreshing: 'Updating…', clearCache: 'Clear cache', clearingCache: 'Clearing…', cacheCleared: 'Local image cache cleared', cacheClearFailed: 'Failed to clear cache', clearCacheRestart: 'Backend not ready, please restart DSH',
    clearModalTitle: 'Clear local image cache?', clearModalDesc: 'This will delete locally cached inspiration images to free up disk space. The catalog, prompts, and your bookmarks will remain intact. Images will be re-fetched on demand.', cancel: 'Cancel', confirmClear: 'Clear Cache',
    allCategories: 'All categories', allStyles: 'All styles', allScenes: 'All scenes', categoryNav: 'Categories',
    search: 'Search examples, prompts, styles…', results: '{count} examples', noResults: 'No matching examples. Try another keyword or filter.',
    selectHint: 'Choose an example to read its full prompt and use it in Studio.', prompt: 'Full prompt', copy: 'Copy prompt', copied: 'Copied', use: 'Use this prompt', source: 'View source',
    useReference: 'Prompt + reference', referenceLoading: 'Fetching image…', referenceFailed: 'Failed to load the reference image',
    loading: 'Loading inspiration…', loadFailed: 'Could not load the inspiration library.', copyFailed: 'Failed to copy', retry: 'Retry', imageFailed: 'Image is temporarily unavailable', featured: 'Featured', updated: 'Updated ({count} examples)', updateFailed: 'Update failed. The current bundled library is still available.',
    allLoaded: 'All {count} examples displayed', onlyFavorites: 'Favorites only', noFavorites: 'No favorited examples yet. Click the star icon on any card to save.',
    favorite: 'Favorite', favorited: 'Favorited', zoomHint: 'Click to zoom in', close: 'Close',
    composeTab: 'Baoyu Composer',
    composeHint: 'Stitch a cover prompt from five dimensions, based on the baoyu cover-image skill (JimLiu/baoyu-skills, MIT).',
    composeType: 'Type', composePalette: 'Palette', composeRendering: 'Rendering', composeText: 'Text', composeMood: 'Mood',
    composeTitleLabel: 'Title text', composeTitlePlaceholder: 'Cover title (required when the text level includes a title)', composeTitleRequired: 'This text level needs a title first.',
    composeRandomize: 'Randomize', composeUse: 'Generate with this prompt', composeCombos: '{count} combinations', composePreview: 'Composed prompt preview',
  },
} as const

type CopyKey = keyof typeof COPY.ru

export const InspirationView: FC<{ locale?: LocaleService | undefined; onUsePrompt(prompt: string): void; onUseReference?: ((file: File, prompt: string) => void) | undefined }> = ({ locale, onUsePrompt, onUseReference }) => {
  const [language, setLanguage] = useState<Language>(() => locale?.getSnapshot?.().active?.startsWith('ru') ? 'ru' : 'en')
  const [catalog, setCatalog] = useState<InspirationCatalog | null>(null)
  const [activeSourceId, setActiveSourceId] = useState('')
  const [baoyuSelection, setBaoyuSelection] = useState<BaoyuSelection>(BAOYU_DEFAULT_SELECTION)
  const [catalogError, setCatalogError] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [style, setStyle] = useState('')
  const [scene, setScene] = useState('')
  const [visibleLimit, setVisibleLimit] = useState(60)
  const [selected, setSelected] = useState<InspirationCase | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [clearingCache, setClearingCache] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [favorites, setFavorites] = useState<Set<string>>(() => loadInspirationFavorites())
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [lightboxCase, setLightboxCase] = useState<{ sourceId: string; caseId: string; revision: string; title: string; alt: string } | null>(null)
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null)
  const [referenceBusy, setReferenceBusy] = useState(false)
  const [pendingJump, setPendingJump] = useState('')
  const [activeCategory, setActiveCategory] = useState('')
  const toastTimerRef = useRef<number | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!locale?.subscribe) return
    return locale.subscribe(() => setLanguage(locale.getSnapshot?.().active?.startsWith('ru') ? 'ru' : 'en'))
  }, [locale])

  const t = (key: CopyKey, values?: Record<string, string>) => {
    let value: string = COPY[language][key] ?? COPY.ru[key]
    for (const [name, replacement] of Object.entries(values ?? {})) value = value.replace(`{${name}}`, replacement)
    return value
  }

  const showToast = (text: string, isError = false) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    setToast({ text, isError })
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 2400)
  }

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      saveInspirationFavorites(next)
      return next
    })
  }

  const loadCatalog = async (method: 'GET' | 'POST' = 'GET') => {
    const response = await fetch(`${INSPIRATION_ROUTE}/${method === 'GET' ? 'catalog' : 'refresh'}`, {
      method,
      credentials: 'same-origin',
    })
    const payload = (await response.json().catch(() => null)) as InspirationCatalog | { error?: string } | null
    if (!response.ok || payload === null || !('schemaVersion' in payload) || payload.schemaVersion !== 1) {
      throw new Error(payload && 'error' in payload && payload.error ? payload.error : t('loadFailed'))
    }
    return payload
  }

  const retryCatalog = async () => {
    setCatalogError(false)
    try {
      const data = await loadCatalog('GET')
      setCatalog(data)
      setSelected(previous => previous === null ? data.sources[0]?.cases.find(item => item.featured) ?? data.sources[0]?.cases[0] ?? null : previous)
    } catch {
      setCatalogError(true)
      showToast(t('loadFailed'), true)
    }
  }

  useEffect(() => {
    let mounted = true
    setCatalogError(false)
    void Promise.allSettled([loadCatalog(), loadCachedInspirationCatalog()]).then(([server, cache]) => {
      if (!mounted) return
      const cached = cache.status === 'fulfilled' ? cache.value : undefined
      const bundled = server.status === 'fulfilled' ? server.value : undefined
      const next = resolveActiveCatalog(bundled, cached)
      if (next === undefined) {
        setCatalogError(true)
        showToast(t('loadFailed'), true)
        return
      }
      setCatalogError(false)
      setCatalog(next)
      setSelected(previous => previous === null ? next.sources[0]?.cases.find(item => item.featured) ?? next.sources[0]?.cases[0] ?? null : previous)
    })
    return () => { mounted = false }
  }, [])

  const source = catalog?.sources.find(candidate => candidate.id === activeSourceId) ?? catalog?.sources[0] ?? null
  const composerActive = activeSourceId === BAOYU_COMPOSER_SOURCE_ID

  /** Switch the active library; each source owns its own category/style/scene vocabularies. */
  const switchSource = (id: string) => {
    if (id === activeSourceId) return
    setActiveSourceId(id)
    setCategory('')
    setStyle('')
    setScene('')
    setOnlyFavorites(false)
    setSelected(null)
    setPendingJump('')
    setActiveCategory('')
  }

  const useSelectedReference = async () => {
    if (selected === null || source === null || onUseReference === undefined) return
    setReferenceBusy(true)
    try {
      const blob = await fetchInspirationImage(source.id, selected.id, source.imageRevision ?? source.version)
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'
      onUseReference(new File([blob], `inspiration-${selected.id}.${ext}`, { type: blob.type.startsWith('image/') ? blob.type : 'image/webp' }), selected.prompt)
    } catch {
      showToast(t('referenceFailed'), true)
    } finally {
      setReferenceBusy(false)
    }
  }

  const matchingCases = useMemo(() => {
    if (source === null) return []
    const query = search.trim().toLowerCase()
    return source.cases.filter(item => {
      if (onlyFavorites && !favorites.has(item.id)) return false
      if (category && item.category !== category) return false
      if (style && !item.styles.includes(style)) return false
      if (scene && !item.scenes.includes(scene)) return false
      if (!query) return true
      const translatedCat = translateTag(item.category, language)
      const translatedStyles = item.styles.map(s => translateTag(s, language))
      const translatedScenes = item.scenes.map(s => translateTag(s, language))
      return [item.title, item.prompt, item.category, translatedCat, ...item.styles, ...translatedStyles, ...item.scenes, ...translatedScenes].some(value => value.toLowerCase().includes(query))
    })
  }, [source, search, category, style, scene, onlyFavorites, favorites, language])

  useEffect(() => setVisibleLimit(60), [search, category, style, scene, onlyFavorites])
  const visibleCases = matchingCases.slice(0, visibleLimit)

  // Число совпадений каждой категории при текущем фильтре: используется для счётчиков и доступности навигационных чипов.
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of matchingCases) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    return counts
  }, [matchingCases])

  // Видимые кейсы сгруппированы по категориям (в порядке категорий библиотеки) и отрисованы как «секции примеров» с закреплёнными заголовками.
  const visibleGroups = useMemo(() => {
    if (source === null) return []
    const byCategory = new Map<string, InspirationCase[]>()
    for (const item of visibleCases) {
      const bucket = byCategory.get(item.category)
      if (bucket !== undefined) bucket.push(item)
      else byCategory.set(item.category, [item])
    }
    return source.categories.flatMap(name => {
      const items = byCategory.get(name)
      return items !== undefined ? [{ name, items }] : []
    })
  }, [source, visibleCases])
  const visibleGroupSignature = visibleGroups.map(group => group.name).join('\u0000')

  // Клик по навигации: сбрасываем выпадающий фильтр одной категории (чтобы целевая секция была видна) и после заполнения фильтра и виртуального списка плавно прокручиваем.
  const jumpToCategory = (name: string) => {
    if (category !== '') setCategory('')
    setPendingJump(name)
  }

  useEffect(() => {
    if (pendingJump === '') return
    const index = matchingCases.findIndex(item => item.category === pendingJump)
    if (index < 0) return
    if (index >= visibleLimit) {
      setVisibleLimit(index + 60)
      return
    }
    const raf = requestAnimationFrame(() => {
      document.getElementById(`dsh-ig-cat-${encodeURIComponent(pendingJump)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setPendingJump('')
    })
    return () => cancelAnimationFrame(raf)
  }, [pendingJump, matchingCases, visibleLimit])

  // Отслеживание прокрутки: секция примера в верхней части окна становится активным пунктом навигации.
  useEffect(() => {
    const root = listRef.current
    if (root === null) return
    const headers = Array.from(root.querySelectorAll<HTMLElement>('.dsh-ig-inspiration-group-head'))
    if (headers.length === 0) return
    const categoryByTarget = new Map<Element, string>()
    for (const header of headers) categoryByTarget.set(header, header.dataset.category ?? '')
    const observer = new IntersectionObserver(entries => {
      const visible = entries.find(entry => entry.isIntersecting)
      if (visible !== undefined) setActiveCategory(categoryByTarget.get(visible.target) ?? '')
    }, { rootMargin: '0px 0px -75% 0px' })
    for (const header of headers) observer.observe(header)
    return () => observer.disconnect()
  }, [visibleGroupSignature])

  // Современная бесконечная прокрутка: при приближении к низу автоматически добавляется очередная порция.
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setVisibleLimit(limit => Math.min(limit + 48, matchingCases.length))
        }
      },
      { rootMargin: '360px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [matchingCases.length, visibleCases.length])

  // ESC закрывает увеличенный просмотр.
  useEffect(() => {
    if (lightboxCase === null) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxCase(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxCase])

  const refresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      const next = await loadCatalog('POST')
      setCatalog(next)
      void saveCachedInspirationCatalog(next)
      setSelected(previous => previous === null ? next.sources[0]?.cases[0] ?? null : next.sources[0]?.cases.find(item => item.id === previous.id) ?? next.sources[0]?.cases[0] ?? null)
      showToast(t('updated', { count: String(next.sources[0]?.cases.length ?? 0) }))
    } catch {
      showToast(t('updateFailed'), true)
    } finally {
      setRefreshing(false)
    }
  }

  const clearCache = async () => {
    if (clearingCache) return
    setClearingCache(true)
    setConfirmClearOpen(false)
    try {
      await clearInspirationImageCache()
      const res = await fetch(`${INSPIRATION_ROUTE}/cache/clear`, { method: 'POST', credentials: 'same-origin' })
      if (!res.ok) {
        if (res.status === 404) throw new Error(t('clearCacheRestart'))
        throw new Error(`HTTP ${res.status}`)
      }
      showToast(t('cacheCleared'))
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message ? err.message : t('cacheClearFailed')
      showToast(msg, true)
    } finally {
      setClearingCache(false)
    }
  }

  const copyPrompt = async () => {
    if (selected === null) return
    try {
      await copyText(selected.prompt)
      setCopied(true)
      showToast(t('copied'))
      window.setTimeout(() => setCopied(false), 1_800)
    } catch {
      showToast(t('copyFailed'), true)
    }
  }

  return <section className="dsh-ig-inspiration" aria-label={t('title')}>
    <header className="dsh-ig-inspiration-head">
      <div><p className="dsh-ig-inspiration-kicker">{t('kicker')}</p><h1>{t('title')}</h1><p className="dsh-ig-inspiration-subtitle">{t('subtitle')}</p></div>
      <div className="dsh-ig-inspiration-head-actions">
        <button
          type="button"
          className="dsh-ig-inspiration-clear-cache"
          onClick={() => setConfirmClearOpen(true)}
          disabled={clearingCache}
          title={t('clearCache')}
        >
          {clearingCache ? <LoaderCircle className="dsh-ig-spin" size={13} /> : <Trash2 size={13} />}
          {clearingCache ? t('clearingCache') : t('clearCache')}
        </button>
        <button
          type="button"
          className="dsh-ig-inspiration-refresh"
          onClick={() => void refresh()}
          disabled={refreshing}
          title={t('refresh')}
        >
          {refreshing ? <LoaderCircle className="dsh-ig-spin" size={13} /> : <Sparkles size={13} />}
          {refreshing ? t('refreshing') : t('refresh')}
        </button>
      </div>
    </header>
    {catalogError ? (
      <div className="dsh-ig-inspiration-empty is-catalog-error">
        <AlertTriangle size={28} />
        <p>{t('loadFailed')}</p>
        <button type="button" className="dsh-ig-inspiration-retry-btn" onClick={() => void retryCatalog()}>
          {t('retry')}
        </button>
      </div>
    ) : source === null ? (
      <div className="dsh-ig-inspiration-empty"><LoaderCircle className="dsh-ig-spin" size={23} /><span>{t('loading')}</span></div>
    ) : <>
      {catalog !== null ? (
        <div className="dsh-ig-inspiration-sources" role="tablist">
          {catalog.sources.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={!composerActive && item.id === source?.id}
              className={`dsh-ig-inspiration-source-chip ${!composerActive && item.id === source?.id ? 'is-active' : ''}`}
              onClick={() => switchSource(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={composerActive}
            className={`dsh-ig-inspiration-source-chip ${composerActive ? 'is-active' : ''}`}
            onClick={() => switchSource(BAOYU_COMPOSER_SOURCE_ID)}
          >
            <Sparkles size={11} />
            {t('composeTab')}
          </button>
        </div>
      ) : null}
      {composerActive ? (
        <BaoyuComposerPanel
          language={language}
          selection={baoyuSelection}
          onChange={setBaoyuSelection}
          onUsePrompt={onUsePrompt}
        />
      ) : <>
      <div className="dsh-ig-inspiration-toolbar">
        <label className="dsh-ig-inspiration-search"><Search size={15} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder={t('search')} /></label>
        <button
          type="button"
          className={`dsh-ig-inspiration-fav-filter ${onlyFavorites ? 'is-active' : ''}`}
          onClick={() => setOnlyFavorites(prev => !prev)}
          title={t('onlyFavorites')}
        >
          <Star size={14} className={onlyFavorites ? 'fill-star' : ''} />
          <span>{t('onlyFavorites')}{favorites.size > 0 ? ` (${favorites.size})` : ''}</span>
        </button>
        <select value={category} onChange={event => setCategory(event.target.value)} aria-label={t('allCategories')}>
          <option value="">{t('allCategories')}</option>
          {source.categories.map(item => <option key={item} value={item}>{translateTag(item, language)}</option>)}
        </select>
        <select value={style} onChange={event => setStyle(event.target.value)} aria-label={t('allStyles')}>
          <option value="">{t('allStyles')}</option>
          {source.styles.map(item => <option key={item} value={item}>{translateTag(item, language)}</option>)}
        </select>
        <select value={scene} onChange={event => setScene(event.target.value)} aria-label={t('allScenes')}>
          <option value="">{t('allScenes')}</option>
          {source.scenes.map(item => <option key={item} value={item}>{translateTag(item, language)}</option>)}
        </select>
      </div>
      <nav className="dsh-ig-inspiration-catnav" aria-label={t('categoryNav')}>
        <button
          type="button"
          className={`dsh-ig-inspiration-catnav-chip ${category === '' && activeCategory === '' ? 'is-active' : ''}`}
          onClick={() => {
            if (category !== '') setCategory('')
            listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        >
          <span>{t('allCategories')}</span>
          <em>{matchingCases.length}</em>
        </button>
        {source.categories.map(name => {
          const count = categoryCounts.get(name) ?? 0
          const isActive = category === name || (category === '' && activeCategory === name)
          return (
            <button
              key={name}
              type="button"
              disabled={count === 0}
              aria-current={isActive || undefined}
              className={`dsh-ig-inspiration-catnav-chip ${isActive ? 'is-active' : ''}`}
              onClick={() => jumpToCategory(name)}
            >
              <span>{translateTag(name, language)}</span>
              <em>{count}</em>
            </button>
          )
        })}
      </nav>
      <div className="dsh-ig-inspiration-layout">
        <div>
          <div className="dsh-ig-inspiration-summary">
            <strong>{t('results', { count: String(matchingCases.length) })}</strong>
            <span>{source.version.slice(0, 8)}</span>
          </div>
          {matchingCases.length === 0 ? (
            <div className="dsh-ig-inspiration-empty">{onlyFavorites ? t('noFavorites') : t('noResults')}</div>
          ) : (
            <>
              <div ref={listRef} className="dsh-ig-inspiration-list">
                {visibleGroups.map(group => (
                  <section key={group.name} className="dsh-ig-inspiration-group">
                    <h3
                      id={`dsh-ig-cat-${encodeURIComponent(group.name)}`}
                      data-category={group.name}
                      className="dsh-ig-inspiration-group-head"
                    >
                      <span>{translateTag(group.name, language)}</span>
                      <em>{categoryCounts.get(group.name) ?? group.items.length}</em>
                    </h3>
                    <div className="dsh-ig-inspiration-grid">
                      {group.items.map(item => (
                        <InspirationCard
                          key={item.id}
                          item={item}
                          sourceId={source.id}
                          sourceRevision={source.imageRevision ?? source.version}
                          selected={selected?.id === item.id}
                          isFavorited={favorites.has(item.id)}
                          language={language}
                          featuredLabel={t('featured')}
                          retryLabel={t('retry')}
                          onSelect={() => { setSelected(item); setCopied(false) }}
                          onToggleFavorite={() => toggleFavorite(item.id)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
              {visibleCases.length < matchingCases.length ? (
                <div ref={sentinelRef} style={{ height: 32, margin: '16px 0' }} />
              ) : (
                <div className="dsh-ig-inspiration-end-hint">{t('allLoaded', { count: String(matchingCases.length) })}</div>
              )}
            </>
          )}
        </div>
        <aside className="dsh-ig-inspiration-inspector">
          {selected === null ? (
            <div className="dsh-ig-inspiration-inspector-empty"><ImageIcon size={28} /><span>{t('selectHint')}</span></div>
          ) : (
            <>
              <div
                className="dsh-ig-inspiration-inspector-image"
                onClick={() => setLightboxCase({ sourceId: source.id, caseId: selected.id, revision: source.imageRevision ?? source.version, title: selected.title, alt: selected.imageAlt })}
                title={t('zoomHint')}
              >
                <InspirationImage sourceId={source.id} caseId={selected.id} revision={source.imageRevision ?? source.version} alt={selected.imageAlt} retryLabel={t('retry')} />
                <span className="dsh-ig-inspiration-inspector-zoom-hint">
                  <Maximize2 size={11} />
                  {t('zoomHint')}
                </span>
              </div>
              <div className="dsh-ig-inspiration-inspector-body">
                <div className="dsh-ig-inspiration-inspector-head">
                  <h2>{selected.title}</h2>
                  <button
                    type="button"
                    className={`dsh-ig-inspiration-inspector-fav ${favorites.has(selected.id) ? 'is-favorited' : ''}`}
                    onClick={() => toggleFavorite(selected.id)}
                    title={favorites.has(selected.id) ? t('favorited') : t('favorite')}
                  >
                    <Star size={15} className={favorites.has(selected.id) ? 'fill-star' : ''} />
                  </button>
                </div>
                {selected.sourceLabel && <p className="dsh-ig-inspiration-origin">{selected.sourceLabel}</p>}
                <div className="dsh-ig-inspiration-tags">
                  <span>{translateTag(selected.category, language)}</span>
                  {selected.styles.slice(0, 3).map(item => <span key={item}>{translateTag(item, language)}</span>)}
                </div>
                <div className="dsh-ig-inspiration-prompt-label"><span>{t('prompt')}</span><span>{selected.prompt.length}</span></div>
                <p className="dsh-ig-inspiration-prompt">{selected.prompt}</p>
                <div className="dsh-ig-inspiration-actions">
                  <button type="button" onClick={() => void copyPrompt()}>{copied ? <Check size={14} /> : <Clipboard size={14} />}{copied ? t('copied') : t('copy')}</button>
                  {selected.sourceUrl ?? selected.githubUrl ? <a className="dsh-ig-inspiration-source-link" href={selected.sourceUrl ?? selected.githubUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('source')}</a> : <span /> }
                  <button type="button" className="dsh-ig-inspiration-use" onClick={() => onUsePrompt(selected.prompt)}><Sparkles size={14} />{t('use')}</button>
                  {onUseReference !== undefined ? (
                    <button type="button" className="dsh-ig-inspiration-use is-secondary" disabled={referenceBusy} onClick={() => { void useSelectedReference() }}>
                      <ImagePlus size={14} />{referenceBusy ? t('referenceLoading') : t('useReference')}
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
      </>}
    </>}

    {/* Полноэкранный просмотр изображения (Lightbox Modal) */}
    {lightboxCase !== null && (
      <div className="dsh-ig-inspiration-lightbox" onClick={() => setLightboxCase(null)}>
        <div className="dsh-ig-inspiration-lightbox-content" onClick={e => e.stopPropagation()}>
          <button type="button" className="dsh-ig-inspiration-lightbox-close" onClick={() => setLightboxCase(null)} aria-label={t('close')}>
            <X size={18} />
          </button>
          <div className="dsh-ig-inspiration-lightbox-img-wrap">
            <InspirationImage sourceId={lightboxCase.sourceId} caseId={lightboxCase.caseId} revision={lightboxCase.revision} alt={lightboxCase.alt} retryLabel={t('retry')} />
          </div>
          <div className="dsh-ig-inspiration-lightbox-caption">{lightboxCase.title}</div>
        </div>
      </div>
    )}

    {/* Окно подтверждения очистки кэша */}
    {confirmClearOpen && (
      <div className="dsh-ig-inspiration-modal-backdrop" onClick={() => setConfirmClearOpen(false)}>
        <div className="dsh-ig-inspiration-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
          <h3>{t('clearModalTitle')}</h3>
          <p>{t('clearModalDesc')}</p>
          <div className="dsh-ig-inspiration-modal-actions">
            <button
              type="button"
              className="dsh-ig-inspiration-modal-btn"
              onClick={() => setConfirmClearOpen(false)}
              disabled={clearingCache}
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              className="dsh-ig-inspiration-modal-btn is-danger"
              onClick={() => void clearCache()}
              disabled={clearingCache}
            >
              {clearingCache ? <LoaderCircle className="dsh-ig-spin" size={13} /> : null}
              {t('confirmClear')}
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Глобальное всплывающее уведомление Toast (исчезает через 2,4 секунды) */}
    {toast !== null && (
      <div className={`dsh-ig-inspiration-toast ${toast.isError ? 'is-error' : 'is-success'}`} role="status">
        {toast.isError ? <X size={14} /> : <Check size={14} />}
        <span>{toast.text}</span>
      </div>
    )}
  </section>
}

const BaoyuComposerPanel: FC<{
  language: Language
  selection: BaoyuSelection
  onChange(next: BaoyuSelection): void
  onUsePrompt(prompt: string): void
}> = ({ language, selection, onChange, onUsePrompt }) => {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const tr = (key: CopyKey, params?: Record<string, string>): string => {
    let text: string = COPY[language][key] ?? COPY.ru[key]
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(`{${k}}`, v)
      }
    }
    return text
  }
  const label = (id: string): string => (language === 'ru' ? BAOYU_LABELS_RU[id] ?? id : id)
  const needsTitle = selection.text !== 'none'
  const titleReady = !needsTitle || selection.title.trim() !== ''
  let prompt = ''
  if (titleReady) {
    try {
      prompt = composeBaoyuPrompt(selection)
    } catch {
      prompt = ''
    }
  }
  const combos = BAOYU_TYPES.length * BAOYU_PALETTES.length * BAOYU_RENDERINGS.length * BAOYU_TEXT_LEVELS.length * BAOYU_MOODS.length

  const dimension = (name: string, key: 'type' | 'palette' | 'rendering' | 'text' | 'mood', options: { id: string }[]) => (
    <div className="dsh-ig-baoyu-dim" key={name}>
      <div className="dsh-ig-baoyu-dim-head">{name}</div>
      <div className="dsh-ig-baoyu-chips">
        {options.map(option => {
          const palette = key === 'palette' ? BAOYU_PALETTES.find(item => item.id === option.id) : undefined
          return (
            <button
              key={option.id}
              type="button"
              className={`dsh-ig-baoyu-chip ${selection[key] === option.id ? 'is-active' : ''}`}
              onClick={() => {
                onChange({ ...selection, [key]: option.id })
                setCopied(false)
              }}
              title={language === 'ru' ? (palette?.tagline ?? option.id) : option.id}
            >
              <span>{label(option.id)}</span>
              {palette !== undefined ? (
                <span className="dsh-ig-baoyu-swatch">
                  {[palette.colors[0], palette.colors.find(color => color.role === 'Background'), palette.colors.find(color => color.role === 'Accent 1')].map((color, index) =>
                    color === undefined ? null : <i key={index} style={{ background: color.hex }} />,
                  )}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )

  const copyPrompt = async (): Promise<void> => {
    if (prompt === '') return
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setCopyFailed(false)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <div className="dsh-ig-baoyu-panel">
      <div className="dsh-ig-baoyu-intro">
        <strong className="dsh-ig-baoyu-combos">{tr('composeCombos', { count: String(combos) })}</strong>
        <span className="dsh-ig-baoyu-hint">{tr('composeHint')}</span>
      </div>
      {dimension(tr('composeType'), 'type', BAOYU_TYPES)}
      {dimension(tr('composePalette'), 'palette', BAOYU_PALETTES)}
      {dimension(tr('composeRendering'), 'rendering', BAOYU_RENDERINGS)}
      {dimension(tr('composeText'), 'text', BAOYU_TEXT_LEVELS)}
      {dimension(tr('composeMood'), 'mood', BAOYU_MOODS)}
      <div className="dsh-ig-baoyu-dim">
        <div className="dsh-ig-baoyu-dim-head">{tr('composeTitleLabel')}</div>
        <input
          className="dsh-ig-baoyu-title-input"
          value={selection.title}
          placeholder={tr('composeTitlePlaceholder')}
          disabled={selection.text === 'none'}
          onChange={event => {
            onChange({ ...selection, title: event.target.value })
            setCopied(false)
          }}
        />
        {needsTitle && !titleReady ? <div className="dsh-ig-baoyu-required">{tr('composeTitleRequired')}</div> : null}
      </div>
      <div className="dsh-ig-baoyu-actions">
        <button type="button" className="dsh-ig-baoyu-btn" onClick={() => onChange(randomBaoyuSelection(selection))}>
          <Shuffle size={13} />
          <span>{tr('composeRandomize')}</span>
        </button>
        <button type="button" className="dsh-ig-baoyu-btn" disabled={prompt === ''} onClick={() => { void copyPrompt() }}>
          {copied ? <Check size={13} /> : <Clipboard size={13} />}
          <span>{copied ? tr('copied') : tr('copy')}</span>
        </button>
        <button type="button" className="dsh-ig-baoyu-btn is-primary" disabled={prompt === ''} onClick={() => onUsePrompt(prompt)}>
          <Sparkles size={13} />
          <span>{tr('composeUse')}</span>
        </button>
        {copyFailed ? <span className="dsh-ig-baoyu-required">{tr('copyFailed')}</span> : null}
      </div>
      {prompt !== '' ? (
        <div className="dsh-ig-baoyu-preview-block">
          <div className="dsh-ig-baoyu-preview-head">{tr('composePreview')}</div>
          <pre className="dsh-ig-baoyu-preview">{prompt}</pre>
        </div>
      ) : null}
    </div>
  )
}

const InspirationCard: FC<{
  item: InspirationCase
  sourceId: string
  sourceRevision: string
  selected: boolean
  isFavorited: boolean
  language: Language
  featuredLabel: string
  retryLabel?: string | undefined
  onSelect(): void
  onToggleFavorite(): void
}> = ({ item, sourceId, sourceRevision, selected, isFavorited, language, featuredLabel, retryLabel, onSelect, onToggleFavorite }) => (
  <button type="button" className={`dsh-ig-inspiration-card ${selected ? 'is-selected' : ''}`} onClick={onSelect}>
    <div className="dsh-ig-inspiration-visual">
      {item.featured && <span className="dsh-ig-inspiration-featured"><Sparkles size={10} />{featuredLabel}</span>}
      <button
        type="button"
        className={`dsh-ig-inspiration-card-star ${isFavorited ? 'is-favorited' : ''}`}
        onClick={e => {
          e.stopPropagation()
          onToggleFavorite()
        }}
        aria-label="Добавить в Избранное"
      >
        <Star size={13} className={isFavorited ? 'fill-star' : ''} />
      </button>
      <InspirationImage sourceId={sourceId} caseId={item.id} revision={sourceRevision} alt={item.imageAlt} retryLabel={retryLabel} />
    </div>
    <div className="dsh-ig-inspiration-card-copy">
      <strong>{item.title}</strong>
      <span>{translateTag(item.category, language)}</span>
    </div>
  </button>
)

const InspirationImage: FC<{ sourceId: string; caseId: string; revision: string; alt: string; retryLabel?: string | undefined }> = ({ sourceId, caseId, revision, alt, retryLabel = 'Retry' }) => {
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const urlRef = useRef<string | null>(null)

  useEffect(() => {
    if (node === null) return
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)), { rootMargin: '320px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  useEffect(() => {
    if (!visible) return
    let active = true
    setFailed(false)
    if (urlRef.current !== null) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
    setUrl(null)
    void fetchInspirationImage(sourceId, caseId, revision).then(blob => {
      if (!active) return
      const next = URL.createObjectURL(blob)
      if (urlRef.current !== null) {
        URL.revokeObjectURL(urlRef.current)
      }
      urlRef.current = next
      setUrl(next)
    }).catch(() => { if (active) setFailed(true) })
    return () => {
      active = false
    }
  }, [visible, sourceId, caseId, revision])

  useEffect(() => {
    return () => {
      if (urlRef.current !== null) {
        URL.revokeObjectURL(urlRef.current)
        urlRef.current = null
      }
    }
  }, [])

  return (
    <div ref={setNode} style={{ width: '100%', height: '100%' }}>
      {url !== null && !failed ? (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onError={() => {
            setFailed(true)
            void evictInspirationImage(sourceId, caseId)
          }}
        />
      ) : (
        <div className={`dsh-ig-inspiration-image-placeholder ${failed ? 'is-error' : ''}`}>
          {failed ? (
            <button
              type="button"
              className="dsh-ig-inspiration-retry-btn"
              onClick={e => {
                e.stopPropagation()
                setFailed(false)
                if (urlRef.current !== null) {
                  URL.revokeObjectURL(urlRef.current)
                  urlRef.current = null
                }
                setUrl(null)
                void evictInspirationImage(sourceId, caseId, revision)
                  .then(() => fetchInspirationImage(sourceId, caseId, revision))
                  .then(blob => {
                    const next = URL.createObjectURL(blob)
                    if (urlRef.current !== null) {
                      URL.revokeObjectURL(urlRef.current)
                    }
                    urlRef.current = next
                    setUrl(next)
                  })
                  .catch(() => setFailed(true))
              }}
            >
              {retryLabel}
            </button>
          ) : (
            <LoaderCircle className="dsh-ig-spin" size={18} />
          )}
        </div>
      )}
    </div>
  )
}

async function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value)
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  if (!copied) throw new Error('copy-failed')
}

export function resolveActiveCatalog(bundled?: InspirationCatalog, cached?: InspirationCatalog): InspirationCatalog | undefined {
  if (!bundled) return cached
  if (!cached) return bundled

  const bundledSource = bundled.sources[0]
  const cachedSource = cached.sources[0]
  if (!bundledSource) return cached
  if (!cachedSource) return bundled

  // 1. При совпадении версий предпочитаем bundled (встроенный объект пакета).
  if (bundledSource.version === cachedSource.version) {
    return bundled
  }

  // 2. При наличии отметок времени берём более новую (например, при выпуске новой версии плагина новее bundled; при успешном обновлении пользователем — cached).
  const bundledTime = bundledSource.updatedAt ? Date.parse(bundledSource.updatedAt) : NaN
  const cachedTime = cachedSource.updatedAt ? Date.parse(cachedSource.updatedAt) : NaN
  if (Number.isFinite(bundledTime) && Number.isFinite(cachedTime)) {
    return cachedTime > bundledTime ? cached : bundled
  }

  // 3. Без корректных отметок времени: если в кэше больше кейсов, это вручную полученный новый снапшот — сохраняем кэш; иначе предпочитаем bundled из версии плагина.
  return cachedSource.cases.length > bundledSource.cases.length ? cached : bundled
}
