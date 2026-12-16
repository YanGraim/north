import { StatusPill } from '@renderer/components/StatusPill'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { toast } from '@renderer/components/ui/sonner'
import { ServerCard } from '@renderer/features/connections/ServerOverview'
import {
  useConnectionSecrets,
  useDeleteConnectionSecret,
  useSetConnectionSecret
} from '@renderer/hooks/use-workflows'
import { WORKFLOW_SECRET_KINDS } from '@shared/types'
import { FileKey, GitBranch, KeyRound, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const SECRET_FIELDS = [
  { kind: WORKFLOW_SECRET_KINDS.gitUsername, id: 'gitUser', icon: GitBranch, password: false },
  { kind: WORKFLOW_SECRET_KINDS.git, id: 'gitPassword', icon: KeyRound, password: true },
  { kind: WORKFLOW_SECRET_KINDS.gitKey, id: 'gitKey', icon: FileKey, password: true, file: true },
  { kind: WORKFLOW_SECRET_KINDS.sudo, id: 'sudo', icon: ShieldCheck, password: true }
] as const

/** A private key file (OpenSSH/PEM); refuses public keys and anything else. */
function looksLikePrivateKey(text: string): boolean {
  return /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+-----END [A-Z ]*PRIVATE KEY-----/.test(text)
}

/** Git and sudo credentials that workflows use on this server, kept in the vault. */
export function ConnectionSecretsSection({
  connectionId
}: {
  connectionId: string
}): React.JSX.Element {
  const { t } = useTranslation()
  const { data: secrets = [] } = useConnectionSecrets(connectionId)
  const setSecret = useSetConnectionSecret()
  const deleteSecret = useDeleteConnectionSecret()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const fileInput = useRef<HTMLInputElement>(null)

  const uploadKey = async (file: File | undefined): Promise<void> => {
    if (!file) return
    const text = (await file.text()).trim()
    if (!looksLikePrivateKey(text)) {
      toast.error(t('server.secrets.gitKey.invalid'))
      return
    }
    await setSecret.mutateAsync({
      connectionId,
      kind: WORKFLOW_SECRET_KINDS.gitKey,
      secret: `${text}\n`
    })
    toast.success(t('server.secrets.gitKey.saved'))
  }

  return (
    <ServerCard title={t('server.secrets.title')}>
      <p className="-mt-1 mb-2 text-[13px] text-muted">{t('server.secrets.description')}</p>
      <ul className="divide-y divide-border" data-testid="connection-secrets-section">
        {SECRET_FIELDS.map((field) => {
          const defined = secrets.some((s) => s.kind === field.kind)
          const draft = drafts[field.kind] ?? ''
          const Icon = field.icon
          const save = (): void => {
            if (!draft) return
            void setSecret.mutateAsync({ connectionId, kind: field.kind, secret: draft }).then(() =>
              setDrafts((prev) => {
                const next = { ...prev }
                delete next[field.kind]
                return next
              })
            )
          }
          return (
            <li key={field.kind} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-elevated text-muted">
                <Icon className="size-4" />
              </span>
              <div className="min-w-40 flex-1">
                <label
                  htmlFor={`secret-${field.kind}`}
                  className="block text-[13px] font-medium text-foreground"
                >
                  {t(`server.secrets.${field.id}.label`)}
                </label>
                <p className="text-xs text-muted">{t(`server.secrets.${field.id}.hint`)}</p>
              </div>
              <StatusPill tone={defined ? 'success' : 'neutral'}>
                {defined ? t('server.secrets.saved') : t('server.secrets.notSet')}
              </StatusPill>
              {'file' in field ? (
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <input
                    ref={fileInput}
                    type="file"
                    className="hidden"
                    data-testid="connection-secret-file-git_key"
                    onChange={(e) => {
                      void uploadKey(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    className="sm:w-[19.5rem]"
                    onClick={() => fileInput.current?.click()}
                    data-testid={`connection-secret-upload-${field.kind}`}
                  >
                    <Upload />{' '}
                    {defined
                      ? t('server.secrets.gitKey.replace')
                      : t('server.secrets.gitKey.choose')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={defined ? 'text-muted hover:text-destructive' : 'invisible'}
                    aria-label={t('server.secrets.remove', {
                      name: t(`server.secrets.${field.id}.label`)
                    })}
                    onClick={() =>
                      void deleteSecret.mutateAsync({ connectionId, kind: field.kind })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ) : (
                <form
                  className="flex w-full items-center gap-2 sm:w-auto"
                  onSubmit={(event) => {
                    event.preventDefault()
                    save()
                  }}
                >
                  <Input
                    id={`secret-${field.kind}`}
                    type={field.password ? 'password' : 'text'}
                    autoComplete="off"
                    className="sm:w-56"
                    placeholder={defined ? t('server.secrets.replace') : t('server.secrets.type')}
                    value={draft}
                    data-testid={`connection-secret-value-${field.kind}`}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [field.kind]: e.target.value }))
                    }
                  />
                  <Button
                    type="submit"
                    variant={draft ? 'default' : 'secondary'}
                    disabled={!draft}
                    data-testid={`connection-secret-save-${field.kind}`}
                  >
                    {t('common.save')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={defined ? 'text-muted hover:text-destructive' : 'invisible'}
                    aria-label={t('server.secrets.remove', {
                      name: t(`server.secrets.${field.id}.label`)
                    })}
                    data-testid={`connection-secret-delete-${field.kind}`}
                    onClick={() =>
                      void deleteSecret.mutateAsync({ connectionId, kind: field.kind })
                    }
                  >
                    <Trash2 />
                  </Button>
                </form>
              )}
            </li>
          )
        })}
      </ul>
    </ServerCard>
  )
}
