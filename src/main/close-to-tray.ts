import type { AppLocale } from '@shared/ipc'

const LOCALES: readonly AppLocale[] = ['pt-BR', 'en', 'es']

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/**
 * Quit always closes. A saved VPN always hides. Otherwise the preference decides.
 * macOS still does not call `app.quit` when this returns false: the window just closes.
 */
export function shouldHideOnClose(input: {
  quitting: boolean
  hasVpnProfiles: boolean
  closeToTray: boolean
  /** Scheduled/polled pipelines or a run in progress need the app open (REC-029). */
  hasPipelineActivity?: boolean
}): boolean {
  if (input.quitting) return false
  return input.hasVpnProfiles || input.closeToTray || input.hasPipelineActivity === true
}

const TRAY_HINT: Record<AppLocale, { title: string; darwin: string; other: string }> = {
  'pt-BR': {
    title: 'O North continua aberto',
    darwin: 'O North fica no ícone da barra de menus.',
    other: 'O North fica no ícone da bandeja, perto do relógio.'
  },
  en: {
    title: 'North is still open',
    darwin: 'North stays in the menu bar icon.',
    other: 'North stays in the tray icon, next to the clock.'
  },
  es: {
    title: 'North sigue abierto',
    darwin: 'North queda en el icono de la barra de menús.',
    other: 'North queda en el icono de la bandeja, junto al reloj.'
  }
}

export function trayHintCopy(
  locale: AppLocale,
  platform: NodeJS.Platform
): { title: string; body: string } {
  const copy = TRAY_HINT[locale]
  return { title: copy.title, body: platform === 'darwin' ? copy.darwin : copy.other }
}

const PIPELINE_QUIT: Record<
  AppLocale,
  { title: string; running: string; triggers: string; quit: string; stay: string }
> = {
  'pt-BR': {
    title: 'Pipelines param se o North fechar',
    running: 'Há pipeline rodando agora: ele será cancelado.',
    triggers:
      'Pipelines agendados ou que acompanham o repositório só disparam com o North aberto (pode ficar na bandeja).',
    quit: 'Sair mesmo assim',
    stay: 'Cancelar'
  },
  en: {
    title: 'Pipelines stop if North closes',
    running: 'A pipeline is running now: it will be cancelled.',
    triggers:
      'Scheduled or repository-watching pipelines only fire while North is open (it can stay in the tray).',
    quit: 'Quit anyway',
    stay: 'Cancel'
  },
  es: {
    title: 'Los pipelines se detienen si North se cierra',
    running: 'Hay un pipeline en ejecución: se cancelará.',
    triggers:
      'Los pipelines programados o que siguen el repositorio solo se disparan con North abierto (puede quedar en la bandeja).',
    quit: 'Salir de todos modos',
    stay: 'Cancelar'
  }
}

/** Quit warning when pipelines would stop; null when nothing is at stake. */
export function pipelineQuitCopy(
  locale: AppLocale,
  activity: { running: number; activeTriggers: number }
): { title: string; detail: string; quit: string; stay: string } | null {
  if (activity.running === 0 && activity.activeTriggers === 0) return null
  const c = PIPELINE_QUIT[locale]
  const detail = [
    activity.running > 0 ? c.running : '',
    activity.activeTriggers > 0 ? c.triggers : ''
  ]
    .filter(Boolean)
    .join('\n\n')
  return { title: c.title, detail, quit: c.quit, stay: c.stay }
}
