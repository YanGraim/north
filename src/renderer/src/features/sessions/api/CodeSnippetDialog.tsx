import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import { copyToClipboard } from '@renderer/lib/clipboard'
import { cn } from '@renderer/lib/utils'
import type { ApiHttpMethod, ApiRequestDefinition } from '@shared/types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type CodeLanguage, codeSnippet } from './code-snippets'

const LANGUAGES: Array<{ id: CodeLanguage; label: string }> = [
  { id: 'curl', label: 'cURL' },
  { id: 'fetch', label: 'JavaScript' },
  { id: 'python', label: 'Python' }
]

export function CodeSnippetDialog({
  open,
  onOpenChange,
  method,
  url,
  definition
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  method: ApiHttpMethod
  url: string
  definition: ApiRequestDefinition
}): React.JSX.Element {
  const { t } = useTranslation()
  const [language, setLanguage] = useState<CodeLanguage>('curl')
  const code = codeSnippet(language, method, url, definition)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" data-testid="api-code-dialog">
        <DialogHeader>
          <DialogTitle>{t('api.code.title')}</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <fieldset
            aria-label={t('api.code.language')}
            className="m-0 flex gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            {LANGUAGES.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={language === l.id}
                onClick={() => setLanguage(l.id)}
                className={cn(
                  'h-7 rounded-md px-3 text-xs',
                  language === l.id
                    ? 'bg-surface-elevated text-foreground'
                    : 'text-muted hover:text-foreground'
                )}
              >
                {l.label}
              </button>
            ))}
          </fieldset>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => void copyToClipboard(code, t('api.code.title'))}
          >
            {t('api.code.copy')}
          </Button>
        </div>
        <pre className="max-h-[50vh] overflow-auto rounded-lg border border-border bg-deep p-3 font-mono text-[12px] leading-5 text-foreground">
          {code}
        </pre>
        <p className="text-xs text-muted">{t('api.code.secretsHint')}</p>
      </DialogContent>
    </Dialog>
  )
}
