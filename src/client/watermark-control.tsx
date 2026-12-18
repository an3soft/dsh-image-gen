import { useId, type FC } from 'react'
import type { StudioWatermark, StudioWatermarkCapability } from '../shared.js'

const REASONS = {
  'channel-unconfirmed': { ru: 'Поддержка водяного знака для этого канала не подтверждена; настройте соответствующее поле операции по документации интерфейса.', en: 'Watermark support is unconfirmed. Configure the matching operation using the channel documentation.' },
  'model-unconfirmed': { ru: 'Поддержка водяного знака для текущей модели не подтверждена.', en: 'Watermark support is unconfirmed for this model.' },
  'account-unconfirmed': { ru: 'Параметры водяного знака и условия открытия аккаунта для этого интерфейса не подтверждены.', en: 'The watermark parameter and account requirements are unconfirmed for this API.' },
  'edit-format': { ru: 'Текущий формат запроса image-to-image не поддерживает настроенное поле водяного знака.', en: 'The configured watermark field is unavailable in this editing format.' },
  'no-api-control': { ru: 'Для этого интерфейса не подтверждён переключатель видимого водяного знака.', en: 'No visible-watermark control has been confirmed for this API.' },
}

/** Keep the control discoverable while clearly distinguishing confirmed and unknown contracts. */
export const WatermarkControl: FC<{
  capability: StudioWatermarkCapability
  value: StudioWatermark
  onChange(value: StudioWatermark): void
  lang: 'ru' | 'en'
}> = ({ capability, value, onChange, lang }) => {
  const noteId = useId()
  const supported = capability.status === 'supported'
  const reason = REASONS[capability.reason ?? 'channel-unconfirmed'][lang]
  return <label className="dsh-ig-field-select">
    <span id={`${noteId}-label`}>{lang === 'en' ? 'Visible watermark' : 'Видимый водяной знак'}</span>
    <select value={supported ? value : 'default'} disabled={!supported} aria-labelledby={`${noteId}-label`} aria-describedby={supported ? undefined : noteId}
      title={supported ? (lang === 'en' ? 'Controls the visible watermark added during generation.' : 'Управляет видимым водяным знаком, добавляемым при генерации.') : reason}
      onChange={event => onChange(event.target.value as StudioWatermark)}>
      {supported ? <>
        <option value="default">{lang === 'en' ? 'Channel default' : 'По умолчанию канала'}</option>
        <option value="off">{lang === 'en' ? 'Off' : 'Выкл'}</option>
        <option value="on">{lang === 'en' ? 'On' : 'Вкл'}</option>
      </> : <option value="default">{capability.status === 'unknown'
        ? (lang === 'en' ? 'Support unconfirmed' : 'Поддержка не подтверждена')
        : (lang === 'en' ? 'No confirmed control' : 'Подтверждённый переключатель отсутствует')}</option>}
    </select>
    {!supported ? <small id={noteId} className="dsh-ig-inline-note is-info">{reason}</small> : null}
  </label>
}
