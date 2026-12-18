const RATIO_LABELS: Record<string, { ru: string; en: string }> = {
  auto: { ru: 'Авто', en: 'Auto' },
  '1:1': { ru: '1:1 квадрат', en: '1:1 Square' },
  '3:2': { ru: '3:2 горизонтальный', en: '3:2 Landscape' },
  '2:3': { ru: '2:3 портрет', en: '2:3 Portrait' },
  '4:3': { ru: '4:3 горизонтальный', en: '4:3 Landscape' },
  '3:4': { ru: '3:4 вертикальный', en: '3:4 Portrait' },
  '4:5': { ru: '4:5 портрет', en: '4:5 Portrait' },
  '5:4': { ru: '5:4 горизонтальный', en: '5:4 Landscape' },
  '16:9': { ru: '16:9 широкоэкранный', en: '16:9 Widescreen' },
  '9:16': { ru: '9:16 вертикальный', en: '9:16 Portrait' },
  '21:9': { ru: '21:9 сверхширокий', en: '21:9 Ultrawide' },
  '2:1': { ru: '2:1 панорама', en: '2:1 Panorama' },
  '1:2': { ru: '1:2 вертикальный', en: '1:2 Portrait' },
  '3:1': { ru: '3:1 панорама', en: '3:1 Panorama' },
  '1:3': { ru: '1:3 вытянутый', en: '1:3 Tall' },
  '9:21': { ru: '9:21 сверхвысокий', en: '9:21 Tall' },
  '7:5': { ru: '7:5 горизонтальный', en: '7:5 Landscape' },
  '5:7': { ru: '5:7 портрет', en: '5:7 Portrait' },
  '5:2': { ru: '5:2 сверхширокий', en: '5:2 Ultrawide' },
  '9:19.5': { ru: '9:19.5 вертикальный', en: '9:19.5 Portrait' },
  '19.5:9': { ru: '19.5:9 широкоэкранный', en: '19.5:9 Widescreen' },
  '9:20': { ru: '9:20 вертикальный', en: '9:20 Portrait' },
  '20:9': { ru: '20:9 широкоэкранный', en: '20:9 Widescreen' },
  '4:1': { ru: '4:1 панорама', en: '4:1 Panorama' },
  '1:4': { ru: '1:4 вытянутый', en: '1:4 Tall' },
  '8:1': { ru: '8:1 панорама', en: '8:1 Panorama' },
  '1:8': { ru: '1:8 вытянутый', en: '1:8 Tall' },
  '2.35:1': { ru: '2.35:1 сверхширокий', en: '2.35:1 Ultrawide' },
}

export function ratioLabel(value: string, lang: 'ru' | 'en'): string {
  return Object.hasOwn(RATIO_LABELS, value) ? RATIO_LABELS[value]![lang] : value
}
