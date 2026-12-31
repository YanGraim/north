import type { ManualChapterId } from '@renderer/content/manual'
import type { LocaleCode } from '@renderer/stores/ui-store'
import { isNewerVersion } from '@shared/lib/semver'
import notes013En from './0.1.13/en.md?raw'
import notes013Es from './0.1.13/es.md?raw'
import notes013Pt from './0.1.13/pt-BR.md?raw'
import notes014En from './0.1.14/en.md?raw'
import notes014Es from './0.1.14/es.md?raw'
import notes014Pt from './0.1.14/pt-BR.md?raw'
import notes015En from './0.1.15/en.md?raw'
import notes015Es from './0.1.15/es.md?raw'
import notes015Pt from './0.1.15/pt-BR.md?raw'
import notes016En from './0.1.16/en.md?raw'
import notes016Es from './0.1.16/es.md?raw'
import notes016Pt from './0.1.16/pt-BR.md?raw'
import notes017En from './0.1.17/en.md?raw'
import notes017Es from './0.1.17/es.md?raw'
import notes017Pt from './0.1.17/pt-BR.md?raw'
import notes018En from './0.1.18/en.md?raw'
import notes018Es from './0.1.18/es.md?raw'
import notes018Pt from './0.1.18/pt-BR.md?raw'
import notes019En from './0.1.19/en.md?raw'
import notes019Es from './0.1.19/es.md?raw'
import notes019Pt from './0.1.19/pt-BR.md?raw'
import notes020En from './0.1.20/en.md?raw'
import notes020Es from './0.1.20/es.md?raw'
import notes020Pt from './0.1.20/pt-BR.md?raw'
import notes021En from './0.1.21/en.md?raw'
import notes021Es from './0.1.21/es.md?raw'
import notes021Pt from './0.1.21/pt-BR.md?raw'
import notes022En from './0.1.22/en.md?raw'
import notes022Es from './0.1.22/es.md?raw'
import notes022Pt from './0.1.22/pt-BR.md?raw'
import notes024En from './0.1.24/en.md?raw'
import notes024Es from './0.1.24/es.md?raw'
import notes024Pt from './0.1.24/pt-BR.md?raw'
import notes025En from './0.1.25/en.md?raw'
import notes025Es from './0.1.25/es.md?raw'
import notes025Pt from './0.1.25/pt-BR.md?raw'
import notes026En from './0.1.26/en.md?raw'
import notes026Es from './0.1.26/es.md?raw'
import notes026Pt from './0.1.26/pt-BR.md?raw'
import notes027En from './0.1.27/en.md?raw'
import notes027Es from './0.1.27/es.md?raw'
import notes027Pt from './0.1.27/pt-BR.md?raw'
import notes028En from './0.1.28/en.md?raw'
import notes028Es from './0.1.28/es.md?raw'
import notes028Pt from './0.1.28/pt-BR.md?raw'
import notes029En from './0.1.29/en.md?raw'
import notes029Es from './0.1.29/es.md?raw'
import notes029Pt from './0.1.29/pt-BR.md?raw'
import notes030En from './0.1.30/en.md?raw'
import notes030Es from './0.1.30/es.md?raw'
import notes030Pt from './0.1.30/pt-BR.md?raw'
import notes031En from './0.1.31/en.md?raw'
import notes031Es from './0.1.31/es.md?raw'
import notes031Pt from './0.1.31/pt-BR.md?raw'
import notes038En from './0.1.38/en.md?raw'
import notes038Es from './0.1.38/es.md?raw'
import notes038Pt from './0.1.38/pt-BR.md?raw'
import notes039En from './0.1.39/en.md?raw'
import notes039Es from './0.1.39/es.md?raw'
import notes039Pt from './0.1.39/pt-BR.md?raw'
import notes040En from './0.1.40/en.md?raw'
import notes040Es from './0.1.40/es.md?raw'
import notes040Pt from './0.1.40/pt-BR.md?raw'
import notes041En from './0.1.41/en.md?raw'
import notes041Es from './0.1.41/es.md?raw'
import notes041Pt from './0.1.41/pt-BR.md?raw'
import notes042En from './0.1.42/en.md?raw'
import notes042Es from './0.1.42/es.md?raw'
import notes042Pt from './0.1.42/pt-BR.md?raw'
import notes043En from './0.1.43/en.md?raw'
import notes043Es from './0.1.43/es.md?raw'
import notes043Pt from './0.1.43/pt-BR.md?raw'
import notes044En from './0.1.44/en.md?raw'
import notes044Es from './0.1.44/es.md?raw'
import notes044Pt from './0.1.44/pt-BR.md?raw'
import notes045En from './0.1.45/en.md?raw'
import notes045Es from './0.1.45/es.md?raw'
import notes045Pt from './0.1.45/pt-BR.md?raw'
import notes046En from './0.1.46/en.md?raw'
import notes046Es from './0.1.46/es.md?raw'
import notes046Pt from './0.1.46/pt-BR.md?raw'
import notes047En from './0.1.47/en.md?raw'
import notes047Es from './0.1.47/es.md?raw'
import notes047Pt from './0.1.47/pt-BR.md?raw'
import notes048En from './0.1.48/en.md?raw'
import notes048Es from './0.1.48/es.md?raw'
import notes048Pt from './0.1.48/pt-BR.md?raw'
import notes049En from './0.1.49/en.md?raw'
import notes049Es from './0.1.49/es.md?raw'
import notes049Pt from './0.1.49/pt-BR.md?raw'
import notes051En from './0.1.51/en.md?raw'
import notes051Es from './0.1.51/es.md?raw'
import notes051Pt from './0.1.51/pt-BR.md?raw'
import notes052En from './0.1.52/en.md?raw'
import notes052Es from './0.1.52/es.md?raw'
import notes052Pt from './0.1.52/pt-BR.md?raw'
import notes053En from './0.1.53/en.md?raw'
import notes053Es from './0.1.53/es.md?raw'
import notes053Pt from './0.1.53/pt-BR.md?raw'
import notes054En from './0.1.54/en.md?raw'
import notes054Es from './0.1.54/es.md?raw'
import notes054Pt from './0.1.54/pt-BR.md?raw'
import notes055En from './0.1.55/en.md?raw'
import notes055Es from './0.1.55/es.md?raw'
import notes055Pt from './0.1.55/pt-BR.md?raw'
import notes056En from './0.1.56/en.md?raw'
import notes056Es from './0.1.56/es.md?raw'
import notes056Pt from './0.1.56/pt-BR.md?raw'
import notes057En from './0.1.57/en.md?raw'
import notes057Es from './0.1.57/es.md?raw'
import notes057Pt from './0.1.57/pt-BR.md?raw'
import notes058En from './0.1.58/en.md?raw'
import notes058Es from './0.1.58/es.md?raw'
import notes058Pt from './0.1.58/pt-BR.md?raw'
import notes059En from './0.1.59/en.md?raw'
import notes059Es from './0.1.59/es.md?raw'
import notes059Pt from './0.1.59/pt-BR.md?raw'
import notes060En from './0.1.60/en.md?raw'
import notes060Es from './0.1.60/es.md?raw'
import notes060Pt from './0.1.60/pt-BR.md?raw'
import notes061En from './0.1.61/en.md?raw'
import notes061Es from './0.1.61/es.md?raw'
import notes061Pt from './0.1.61/pt-BR.md?raw'
import notes062En from './0.1.62/en.md?raw'
import notes062Es from './0.1.62/es.md?raw'
import notes062Pt from './0.1.62/pt-BR.md?raw'
import notes063En from './0.1.63/en.md?raw'
import notes063Es from './0.1.63/es.md?raw'
import notes063Pt from './0.1.63/pt-BR.md?raw'
import notes064En from './0.1.64/en.md?raw'
import notes064Es from './0.1.64/es.md?raw'
import notes064Pt from './0.1.64/pt-BR.md?raw'
import notes065En from './0.1.65/en.md?raw'
import notes065Es from './0.1.65/es.md?raw'
import notes065Pt from './0.1.65/pt-BR.md?raw'
import notes066En from './0.1.66/en.md?raw'
import notes066Es from './0.1.66/es.md?raw'
import notes066Pt from './0.1.66/pt-BR.md?raw'
import notes068En from './0.1.68/en.md?raw'
import notes068Es from './0.1.68/es.md?raw'
import notes068Pt from './0.1.68/pt-BR.md?raw'
import notes070En from './0.1.70/en.md?raw'
import notes070Es from './0.1.70/es.md?raw'
import notes070Pt from './0.1.70/pt-BR.md?raw'
import notes071En from './0.1.71/en.md?raw'
import notes071Es from './0.1.71/es.md?raw'
import notes071Pt from './0.1.71/pt-BR.md?raw'
import notes072En from './0.1.72/en.md?raw'
import notes072Es from './0.1.72/es.md?raw'
import notes072Pt from './0.1.72/pt-BR.md?raw'
import notes073En from './0.1.73/en.md?raw'
import notes073Es from './0.1.73/es.md?raw'
import notes073Pt from './0.1.73/pt-BR.md?raw'
import notes074En from './0.1.74/en.md?raw'
import notes074Es from './0.1.74/es.md?raw'
import notes074Pt from './0.1.74/pt-BR.md?raw'
import notes075En from './0.1.75/en.md?raw'
import notes075Es from './0.1.75/es.md?raw'
import notes075Pt from './0.1.75/pt-BR.md?raw'
import { filterWhatsNewEntries } from './filter'

export type WhatsNewEntry = {
  version: string
  /** Optional deep-link into the in-app manual */
  chapter?: ManualChapterId
  bodies: Record<LocaleCode, string>
}

/** Newest last — order used when accumulating skipped versions. */
export const WHATS_NEW_ENTRIES: readonly WhatsNewEntry[] = [
  {
    version: '0.1.13',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes013Pt,
      en: notes013En,
      es: notes013Es
    }
  },
  {
    version: '0.1.14',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes014Pt,
      en: notes014En,
      es: notes014Es
    }
  },
  {
    version: '0.1.15',
    chapter: 'database',
    bodies: {
      'pt-BR': notes015Pt,
      en: notes015En,
      es: notes015Es
    }
  },
  {
    version: '0.1.16',
    chapter: 'organization',
    bodies: {
      'pt-BR': notes016Pt,
      en: notes016En,
      es: notes016Es
    }
  },
  {
    version: '0.1.17',
    chapter: 'database',
    bodies: {
      'pt-BR': notes017Pt,
      en: notes017En,
      es: notes017Es
    }
  },
  {
    version: '0.1.18',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes018Pt,
      en: notes018En,
      es: notes018Es
    }
  },
  {
    version: '0.1.19',
    chapter: 'api',
    bodies: {
      'pt-BR': notes019Pt,
      en: notes019En,
      es: notes019Es
    }
  },
  {
    version: '0.1.20',
    chapter: 'database',
    bodies: {
      'pt-BR': notes020Pt,
      en: notes020En,
      es: notes020Es
    }
  },
  {
    version: '0.1.21',
    chapter: 'database',
    bodies: {
      'pt-BR': notes021Pt,
      en: notes021En,
      es: notes021Es
    }
  },
  {
    version: '0.1.22',
    chapter: 'api',
    bodies: {
      'pt-BR': notes022Pt,
      en: notes022En,
      es: notes022Es
    }
  },
  {
    version: '0.1.24',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes024Pt,
      en: notes024En,
      es: notes024Es
    }
  },
  {
    version: '0.1.25',
    chapter: 'agents',
    bodies: {
      'pt-BR': notes025Pt,
      en: notes025En,
      es: notes025Es
    }
  },
  {
    version: '0.1.26',
    chapter: 'api',
    bodies: {
      'pt-BR': notes026Pt,
      en: notes026En,
      es: notes026Es
    }
  },
  {
    version: '0.1.27',
    chapter: 'agents',
    bodies: {
      'pt-BR': notes027Pt,
      en: notes027En,
      es: notes027Es
    }
  },
  {
    version: '0.1.28',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes028Pt,
      en: notes028En,
      es: notes028Es
    }
  },
  {
    version: '0.1.29',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes029Pt,
      en: notes029En,
      es: notes029Es
    }
  },
  {
    version: '0.1.30',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes030Pt,
      en: notes030En,
      es: notes030Es
    }
  },
  {
    version: '0.1.31',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes031Pt,
      en: notes031En,
      es: notes031Es
    }
  },
  {
    version: '0.1.38',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes038Pt,
      en: notes038En,
      es: notes038Es
    }
  },
  {
    version: '0.1.39',
    chapter: 'import-export',
    bodies: {
      'pt-BR': notes039Pt,
      en: notes039En,
      es: notes039Es
    }
  },
  {
    version: '0.1.40',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes040Pt,
      en: notes040En,
      es: notes040Es
    }
  },
  {
    version: '0.1.41',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes041Pt,
      en: notes041En,
      es: notes041Es
    }
  },
  {
    version: '0.1.42',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes042Pt,
      en: notes042En,
      es: notes042Es
    }
  },
  {
    version: '0.1.43',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes043Pt,
      en: notes043En,
      es: notes043Es
    }
  },
  {
    version: '0.1.44',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes044Pt,
      en: notes044En,
      es: notes044Es
    }
  },
  {
    version: '0.1.45',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes045Pt,
      en: notes045En,
      es: notes045Es
    }
  },
  {
    version: '0.1.46',
    chapter: 'api',
    bodies: {
      'pt-BR': notes046Pt,
      en: notes046En,
      es: notes046Es
    }
  },
  {
    version: '0.1.47',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes047Pt,
      en: notes047En,
      es: notes047Es
    }
  },
  {
    version: '0.1.48',
    chapter: 'connect',
    bodies: {
      'pt-BR': notes048Pt,
      en: notes048En,
      es: notes048Es
    }
  },
  {
    version: '0.1.49',
    chapter: 'overview',
    bodies: {
      'pt-BR': notes049Pt,
      en: notes049En,
      es: notes049Es
    }
  },
  {
    version: '0.1.51',
    chapter: 'vpns',
    bodies: {
      'pt-BR': notes051Pt,
      en: notes051En,
      es: notes051Es
    }
  },
  {
    version: '0.1.52',
    chapter: 'workflows',
    bodies: {
      'pt-BR': notes052Pt,
      en: notes052En,
      es: notes052Es
    }
  },
  {
    version: '0.1.53',
    chapter: 'vpns',
    bodies: { 'pt-BR': notes053Pt, en: notes053En, es: notes053Es }
  },
  {
    version: '0.1.54',
    chapter: 'vpns',
    bodies: { 'pt-BR': notes054Pt, en: notes054En, es: notes054Es }
  },
  {
    version: '0.1.55',
    chapter: 'workflows',
    bodies: { 'pt-BR': notes055Pt, en: notes055En, es: notes055Es }
  },
  {
    version: '0.1.56',
    chapter: 'workflows',
    bodies: { 'pt-BR': notes056Pt, en: notes056En, es: notes056Es }
  },
  {
    version: '0.1.57',
    chapter: 'vpns',
    bodies: { 'pt-BR': notes057Pt, en: notes057En, es: notes057Es }
  },
  {
    version: '0.1.58',
    chapter: 'vpns',
    bodies: { 'pt-BR': notes058Pt, en: notes058En, es: notes058Es }
  },
  {
    version: '0.1.59',
    chapter: 'overview',
    bodies: { 'pt-BR': notes059Pt, en: notes059En, es: notes059Es }
  },
  {
    version: '0.1.60',
    chapter: 'overview',
    bodies: { 'pt-BR': notes060Pt, en: notes060En, es: notes060Es }
  },
  {
    version: '0.1.61',
    chapter: 'overview',
    bodies: { 'pt-BR': notes061Pt, en: notes061En, es: notes061Es }
  },
  {
    version: '0.1.62',
    chapter: 'overview',
    bodies: { 'pt-BR': notes062Pt, en: notes062En, es: notes062Es }
  },
  {
    version: '0.1.63',
    chapter: 'connect',
    bodies: { 'pt-BR': notes063Pt, en: notes063En, es: notes063Es }
  },
  {
    version: '0.1.64',
    bodies: { 'pt-BR': notes064Pt, en: notes064En, es: notes064Es }
  },
  {
    version: '0.1.65',
    chapter: 'pipelines',
    bodies: { 'pt-BR': notes065Pt, en: notes065En, es: notes065Es }
  },
  {
    version: '0.1.66',
    chapter: 'overview',
    bodies: { 'pt-BR': notes066Pt, en: notes066En, es: notes066Es }
  },
  {
    version: '0.1.68',
    chapter: 'api',
    bodies: { 'pt-BR': notes068Pt, en: notes068En, es: notes068Es }
  },
  {
    version: '0.1.70',
    chapter: 'overview',
    bodies: { 'pt-BR': notes070Pt, en: notes070En, es: notes070Es }
  },
  {
    version: '0.1.71',
    chapter: 'connect',
    bodies: { 'pt-BR': notes071Pt, en: notes071En, es: notes071Es }
  },
  {
    version: '0.1.72',
    chapter: 'overview',
    bodies: { 'pt-BR': notes072Pt, en: notes072En, es: notes072Es }
  },
  {
    version: '0.1.73',
    chapter: 'overview',
    bodies: { 'pt-BR': notes073Pt, en: notes073En, es: notes073Es }
  },
  {
    version: '0.1.74',
    chapter: 'overview',
    bodies: { 'pt-BR': notes074Pt, en: notes074En, es: notes074Es }
  },
  {
    version: '0.1.75',
    bodies: { 'pt-BR': notes075Pt, en: notes075En, es: notes075Es }
  }
]

/**
 * Entries strictly newer than `afterVersion` and up to `currentVersion` (inclusive).
 * If `afterVersion` is null/undefined, returns nothing (first boot should not show notes).
 */
export function getWhatsNewSince(
  afterVersion: string | null | undefined,
  currentVersion: string
): WhatsNewEntry[] {
  return filterWhatsNewEntries(WHATS_NEW_ENTRIES, afterVersion, currentVersion)
}

/** All notes for versions up to `currentVersion` (Settings / palette reopen). */
export function getWhatsNewUpTo(currentVersion: string): WhatsNewEntry[] {
  return WHATS_NEW_ENTRIES.filter((entry) => !isNewerVersion(entry.version, currentVersion))
}

export function getWhatsNewBody(entry: WhatsNewEntry, locale: LocaleCode): string {
  return entry.bodies[locale] ?? entry.bodies['pt-BR']
}

export function hasWhatsNewSince(
  afterVersion: string | null | undefined,
  currentVersion: string
): boolean {
  return getWhatsNewSince(afterVersion, currentVersion).length > 0
}
