import type { LocaleCode } from '@renderer/stores/ui-store'

import accessesEn from './en/accesses.md?raw'
import agentsEn from './en/agents.md?raw'
import apiEn from './en/api.md?raw'
import commandPaletteEn from './en/command-palette.md?raw'
import connectEn from './en/connect.md?raw'
import containersEn from './en/containers.md?raw'
import databaseEn from './en/database.md?raw'
import gettingStartedEn from './en/getting-started.md?raw'
import importExportEn from './en/import-export.md?raw'
import organizationEn from './en/organization.md?raw'
import overviewEn from './en/overview.md?raw'
import pipelinesEn from './en/pipelines.md?raw'
import securityEn from './en/security.md?raw'
import troubleshootingEn from './en/troubleshooting.md?raw'
import vpnsEn from './en/vpns.md?raw'
import workflowsEn from './en/workflows.md?raw'

import accessesEs from './es/accesses.md?raw'
import agentsEs from './es/agents.md?raw'
import apiEs from './es/api.md?raw'
import commandPaletteEs from './es/command-palette.md?raw'
import connectEs from './es/connect.md?raw'
import containersEs from './es/containers.md?raw'
import databaseEs from './es/database.md?raw'
import gettingStartedEs from './es/getting-started.md?raw'
import importExportEs from './es/import-export.md?raw'
import organizationEs from './es/organization.md?raw'
import overviewEs from './es/overview.md?raw'
import pipelinesEs from './es/pipelines.md?raw'
import securityEs from './es/security.md?raw'
import troubleshootingEs from './es/troubleshooting.md?raw'
import vpnsEs from './es/vpns.md?raw'
import workflowsEs from './es/workflows.md?raw'

import accessesPt from './pt-BR/accesses.md?raw'
import agentsPt from './pt-BR/agents.md?raw'
import apiPt from './pt-BR/api.md?raw'
import commandPalettePt from './pt-BR/command-palette.md?raw'
import connectPt from './pt-BR/connect.md?raw'
import containersPt from './pt-BR/containers.md?raw'
import databasePt from './pt-BR/database.md?raw'
import gettingStartedPt from './pt-BR/getting-started.md?raw'
import importExportPt from './pt-BR/import-export.md?raw'
import organizationPt from './pt-BR/organization.md?raw'
import overviewPt from './pt-BR/overview.md?raw'
import pipelinesPt from './pt-BR/pipelines.md?raw'
import securityPt from './pt-BR/security.md?raw'
import troubleshootingPt from './pt-BR/troubleshooting.md?raw'
import vpnsPt from './pt-BR/vpns.md?raw'
import workflowsPt from './pt-BR/workflows.md?raw'

export const MANUAL_CHAPTER_IDS = [
  'overview',
  'organization',
  'getting-started',
  'connect',
  'accesses',
  'database',
  'api',
  'workflows',
  'command-palette',
  'import-export',
  'security',
  'agents',
  'containers',
  'pipelines',
  'vpns',
  'troubleshooting'
] as const

export type ManualChapterId = (typeof MANUAL_CHAPTER_IDS)[number]

export type ManualChapter = {
  id: ManualChapterId
  order: number
  titleKey: `help.chapters.${ManualChapterId}`
  body: string
}

const BODIES: Record<LocaleCode, Record<ManualChapterId, string>> = {
  'pt-BR': {
    overview: overviewPt,
    organization: organizationPt,
    'getting-started': gettingStartedPt,
    connect: connectPt,
    accesses: accessesPt,
    database: databasePt,
    api: apiPt,
    workflows: workflowsPt,
    'command-palette': commandPalettePt,
    'import-export': importExportPt,
    security: securityPt,
    agents: agentsPt,
    vpns: vpnsPt,
    containers: containersPt,
    pipelines: pipelinesPt,
    troubleshooting: troubleshootingPt
  },
  en: {
    overview: overviewEn,
    organization: organizationEn,
    'getting-started': gettingStartedEn,
    connect: connectEn,
    accesses: accessesEn,
    database: databaseEn,
    api: apiEn,
    workflows: workflowsEn,
    'command-palette': commandPaletteEn,
    'import-export': importExportEn,
    security: securityEn,
    agents: agentsEn,
    vpns: vpnsEn,
    containers: containersEn,
    pipelines: pipelinesEn,
    troubleshooting: troubleshootingEn
  },
  es: {
    overview: overviewEs,
    organization: organizationEs,
    'getting-started': gettingStartedEs,
    connect: connectEs,
    accesses: accessesEs,
    database: databaseEs,
    api: apiEs,
    workflows: workflowsEs,
    'command-palette': commandPaletteEs,
    'import-export': importExportEs,
    security: securityEs,
    agents: agentsEs,
    vpns: vpnsEs,
    containers: containersEs,
    pipelines: pipelinesEs,
    troubleshooting: troubleshootingEs
  }
}

export function isManualChapterId(value: string): value is ManualChapterId {
  return (MANUAL_CHAPTER_IDS as readonly string[]).includes(value)
}

export function getManualChapters(locale: LocaleCode): ManualChapter[] {
  const bodies = BODIES[locale] ?? BODIES['pt-BR']
  return MANUAL_CHAPTER_IDS.map((id, index) => ({
    id,
    order: index,
    titleKey: `help.chapters.${id}`,
    body: bodies[id]
  }))
}

export function getManualChapter(
  locale: LocaleCode,
  id: ManualChapterId
): ManualChapter | undefined {
  return getManualChapters(locale).find((chapter) => chapter.id === id)
}
