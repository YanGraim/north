import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog'
import { Button } from '@renderer/components/ui/button'
import type { WestInstallFailure, WestOffer } from '@shared/ipc'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const RELEASES = 'https://github.com/Kompass-Inc/west-releases/releases/latest'

type Step =
  | { kind: 'ask' }
  | { kind: 'working'; percent: number }
  | { kind: 'failed'; reason: WestInstallFailure }

/** Installs West without leaving North, only after the person says so (ADR 0027). */
export function WestInstallDialog({
  offer,
  onClose
}: {
  offer: WestOffer
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>({ kind: 'ask' })
  const downloaded = step.kind === 'working' && step.percent >= 100

  useEffect(() => {
    const stop = window.north.onWestProgress((percent) => setStep({ kind: 'working', percent }))
    return () => {
      stop()
      void window.north.cancelWest()
    }
  }, [])

  const install = async (): Promise<void> => {
    setStep({ kind: 'working', percent: 0 })
    const result = await window.north
      .installWest()
      .catch(() => ({ ok: false, reason: 'install' }) as const)
    if (result.ok || result.reason === 'cancelled') onClose()
    else setStep({ kind: 'failed', reason: result.reason })
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        // Once it is being installed, stopping halfway would leave a broken app.
        if (!open && !downloaded) onClose()
      }}
    >
      <AlertDialogContent data-testid="west-install">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('west.install.title', { version: offer.version })}</AlertDialogTitle>
          <AlertDialogDescription>
            {step.kind === 'failed'
              ? t(`west.install.failed.${step.reason}`)
              : t('west.install.description', { size: Math.round(offer.size / 1_000_000) })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {step.kind === 'working' ? (
          <div className="flex flex-col gap-2 text-sm text-muted">
            <span role="status">
              {downloaded ? t('west.install.installing') : t('west.install.downloading')}
              {downloaded ? null : ` ${step.percent}%`}
            </span>
            <div
              role="progressbar"
              aria-label={t('west.install.downloading')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={step.percent}
              className="h-1.5 overflow-hidden rounded-full bg-surface-elevated"
            >
              <div className="h-full bg-accent" style={{ width: `${step.percent}%` }} />
            </div>
          </div>
        ) : null}
        {step.kind === 'failed' ? (
          <a
            href={RELEASES}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-accent hover:underline"
          >
            {t('west.install.page')}
          </a>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={downloaded}>{t('west.install.cancel')}</AlertDialogCancel>
          <Button disabled={step.kind === 'working'} onClick={() => void install()}>
            {step.kind === 'failed' ? t('west.install.retry') : t('west.install.confirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
