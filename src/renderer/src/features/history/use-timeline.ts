import type { StatusTone } from '@renderer/components/StatusPill'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useRecentConnectionHealthEvents } from '@renderer/hooks/use-connection-health'
import { useConnections } from '@renderer/hooks/use-connections'
import { useRecentEnvironmentUpdates } from '@renderer/hooks/use-environment-updates'
import { useConnectionHistory } from '@renderer/hooks/use-history'
import { useOrgLookup } from '@renderer/hooks/use-org-lookup'
import { useVpnProfiles } from '@renderer/hooks/use-vpn'
import { formatDuration } from '@renderer/lib/format-duration'
import { queryKeys } from '@renderer/lib/query-keys'
import { useQueries } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

export const EVENT_KINDS = ['session', 'workflow', 'alert', 'vpn'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

export type TimelineEvent = {
  id: string
  kind: EventKind
  at: string
  client: string
  environment: string
  item: string
  text: string
  tone: StatusTone
  href: string | null
  /** Extra lines for the detail panel. */
  details: Array<{ label: string; value: string }>
  steps?: Array<{ label: string; detail?: string }>
}

/** Every event the app records, newest first: sessions, workflows, monitoring alerts and VPN. */
export function useTimeline(): { events: TimelineEvent[]; isLoading: boolean; isError: boolean } {
  const { t } = useTranslation()
  const sessions = useConnectionHistory({ limit: 500 })
  const alerts = useRecentConnectionHealthEvents(300)
  const updates = useRecentEnvironmentUpdates(300)
  const { data: profiles = [] } = useVpnProfiles()
  const vpnHistories = useQueries({
    queries: profiles.map((p) => ({
      queryKey: queryKeys.vpn.history(p.id),
      queryFn: () => window.north.vpn.history(p.id, 50)
    }))
  })
  const { data: connections = [] } = useConnections()
  const { data: accesses = [] } = useAccesses()
  const { resolveGroup, clients, environments } = useOrgLookup()

  const vpnKey = vpnHistories.map((q) => q.dataUpdatedAt).join(',')
  // biome-ignore lint/correctness/useExhaustiveDependencies: vpnHistories is a new array every render; vpnKey tracks its data
  const events = useMemo((): TimelineEvent[] => {
    const connById = new Map(connections.map((c) => [c.id, c]))
    const accById = new Map(accesses.map((a) => [a.id, a]))
    const envById = new Map(environments.map((e) => [e.id, e]))
    const clientById = new Map(clients.map((c) => [c.id, c]))
    const where = (groupId: string | undefined): { client: string; environment: string } => {
      const org = groupId ? resolveGroup(groupId) : null
      return { client: org?.client?.name ?? '—', environment: org?.environment?.name ?? '' }
    }
    const list: TimelineEvent[] = []

    for (const h of sessions.data ?? []) {
      const target = h.accessId
        ? accById.get(h.accessId)
        : h.connectionId
          ? connById.get(h.connectionId)
          : undefined
      list.push({
        id: `s-${h.id}`,
        kind: 'session',
        at: h.connectedAt,
        ...where(target?.groupId),
        item: target?.name ?? t('historyPage.removed'),
        text: h.success
          ? h.durationMs != null
            ? t('historyPage.sessionFor', { duration: formatDuration(h.durationMs) })
            : t('historyPage.sessionOpened')
          : (h.errorMessage ?? t('historyPage.failedToConnect')),
        tone: h.success ? 'success' : 'error',
        href: h.accessId
          ? `/connections?access=${h.accessId}`
          : h.connectionId
            ? `/connections?connection=${h.connectionId}`
            : null,
        details: [
          ...(h.durationMs != null
            ? [{ label: t('historyPage.detail.duration'), value: formatDuration(h.durationMs) }]
            : []),
          ...(h.errorMessage
            ? [{ label: t('historyPage.detail.error'), value: h.errorMessage }]
            : [])
        ]
      })
    }

    for (const e of alerts.data ?? []) {
      const conn = connById.get(e.connectionId)
      list.push({
        id: `a-${e.id}`,
        kind: 'alert',
        at: e.occurredAt,
        ...where(conn?.groupId),
        item: conn?.name ?? t('historyPage.removed'),
        text: e.newStatus === 'up' ? t('historyPage.alertUp') : t('historyPage.alertDown'),
        tone: e.newStatus === 'up' ? 'success' : 'error',
        href: `/connections?connection=${e.connectionId}`,
        details: [
          ...(e.latencyMs != null
            ? [{ label: t('historyPage.detail.latency'), value: `${e.latencyMs} ms` }]
            : []),
          ...(e.errorMessage
            ? [{ label: t('historyPage.detail.error'), value: e.errorMessage }]
            : [])
        ]
      })
    }

    for (const u of updates.data ?? []) {
      const conn = connById.get(u.connectionId)
      const env = envById.get(u.environmentId)
      const ms = new Date(u.finishedAt).getTime() - new Date(u.startedAt).getTime()
      list.push({
        id: `w-${u.id}`,
        kind: 'workflow',
        at: u.startedAt,
        client: (env ? clientById.get(env.clientId)?.name : undefined) ?? '—',
        environment: env?.name ?? '',
        item: conn?.name ?? t('historyPage.removed'),
        text: t(u.status === 'success' ? 'historyPage.workflowOk' : 'historyPage.workflowFailed', {
          branch: u.branch,
          duration: formatDuration(Math.max(0, ms))
        }),
        tone: u.status === 'success' ? 'success' : 'error',
        href: `/connections?connection=${u.connectionId}`,
        details: [
          { label: t('historyPage.detail.branch'), value: u.branch },
          {
            label: t('historyPage.detail.commits'),
            value: `${u.previousCommit.slice(0, 7)} → ${u.currentCommit.slice(0, 7)}`
          },
          { label: t('historyPage.detail.files'), value: String(u.filesChanged) },
          ...(u.tag ? [{ label: 'Tag', value: u.tag }] : []),
          ...(u.ranBy
            ? [{ label: t('historyPage.detail.by'), value: u.ranBy.name ?? u.ranBy.email }]
            : [])
        ],
        steps: u.commits.map((c) => ({ label: c.message, detail: c.hash.slice(0, 7) }))
      })
    }

    profiles.forEach((p, i) => {
      for (const v of vpnHistories[i]?.data ?? []) {
        if (v.result === 'pending') continue
        list.push({
          id: `v-${v.id}`,
          kind: 'vpn',
          at: v.startedAt,
          client: (p.clientId ? clientById.get(p.clientId)?.name : undefined) ?? '—',
          environment: '',
          item: p.name,
          text: vpnText(t, v.result, v.errorCode),
          tone: v.result === 'connected' ? 'success' : v.result === 'error' ? 'error' : 'neutral',
          href: `/vpns?vpn=${p.id}`,
          details: [
            { label: t('historyPage.detail.trigger'), value: t(`vpn.history.${v.trigger}`) },
            ...(v.endedAt
              ? [
                  {
                    label: t('historyPage.detail.duration'),
                    value: formatDuration(
                      new Date(v.endedAt).getTime() - new Date(v.startedAt).getTime()
                    )
                  }
                ]
              : [])
          ]
        })
      }
    })

    list.sort((a, b) => b.at.localeCompare(a.at))
    return list
  }, [
    sessions.data,
    alerts.data,
    updates.data,
    profiles,
    connections,
    accesses,
    clients,
    environments,
    resolveGroup,
    t,
    vpnKey
  ])

  return {
    events,
    isLoading: sessions.isLoading,
    isError: sessions.isError
  }
}

function vpnText(t: TFunction, result: string, errorCode: string | null): string {
  if (result === 'connected') return t('historyPage.vpnConnected')
  if (result === 'cancelled') return t('historyPage.vpnCancelled')
  return errorCode ? t(`vpn.errors.${errorCode}`) : t('historyPage.vpnFailed')
}

/** CSV with one line per event (UTF-8 with BOM so Excel reads accents). */
export function timelineCsv(events: TimelineEvent[], t: TFunction): string {
  const esc = (v: string): string => `"${v.replaceAll('"', '""')}"`
  const head = ['when', 'kind', 'client', 'environment', 'item', 'what', 'result'].map((k) =>
    esc(t(`historyPage.csv.${k}`))
  )
  const rows = events.map((e) =>
    [
      new Date(e.at).toLocaleString(),
      t(`historyPage.kinds.${e.kind}`),
      e.client,
      e.environment,
      e.item,
      e.text,
      e.tone === 'success' ? 'ok' : e.tone === 'error' ? t('historyPage.failed') : '—'
    ]
      .map(esc)
      .join(',')
  )
  return `﻿${[head.join(','), ...rows].join('\n')}\n`
}
