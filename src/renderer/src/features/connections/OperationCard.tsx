import { Button } from '@renderer/components/ui/button'
import { ServerCard } from '@renderer/features/connections/ServerOverview'
import { toastError } from '@renderer/lib/toast'
import type { Connection } from '@shared/types'
import { CheckSquare, ExternalLink, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Links, checklist, log files and startup details of a server. */
export function OperationCard({ connection }: { connection: Connection }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <ServerCard title={t('server.operation')}>
      <div className="grid gap-5 @3xl:grid-cols-3">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs text-muted">{t('server.links')}</p>
          {connection.links.length === 0 ? (
            <p className="text-[13px] text-faint">—</p>
          ) : (
            connection.links.map((link) => (
              <a
                key={`${link.label}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="flex min-w-0 items-center gap-1.5 text-[13px] text-accent hover:underline"
              >
                <ExternalLink className="size-3.5 shrink-0" />
                <span className="truncate">{link.label}</span>
              </a>
            ))
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs text-muted">{t('server.checklist')}</p>
          {connection.checklist.length === 0 ? (
            <p className="text-[13px] text-faint">—</p>
          ) : (
            connection.checklist.map((item) => (
              <div key={item.id} className="flex min-w-0 items-start gap-2 text-[13px]">
                {item.done ? (
                  <CheckSquare className="mt-0.5 size-3.5 shrink-0 text-accent" />
                ) : (
                  <Square className="mt-0.5 size-3.5 shrink-0 text-muted" />
                )}
                <span className={item.done ? 'text-muted line-through' : 'text-foreground'}>
                  {item.text}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs text-muted">{t('connection.details.logFiles')}</p>
          {connection.protocol === 'ssh' && connection.logFiles.length > 0 ? (
            connection.logFiles.map((file) => (
              <div key={file.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs" title={file.path}>
                  {file.label?.trim() || file.path}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    void window.north.logFollows
                      .start({ connectionId: connection.id, logFileId: file.id })
                      .then((result) => {
                        if (!result.ok) toastError(t(`connection.logFollow.errors.${result.code}`))
                      })
                  }}
                >
                  {t('connection.details.follow')}
                </Button>
              </div>
            ))
          ) : (
            <p className="text-[13px] text-faint">—</p>
          )}
          {connection.startupDirectory ? (
            <p className="pt-1 text-xs text-muted">
              {t('connection.details.startupDirectory')}:{' '}
              <span className="font-mono text-foreground">{connection.startupDirectory}</span>
            </p>
          ) : null}
        </div>
      </div>
    </ServerCard>
  )
}
