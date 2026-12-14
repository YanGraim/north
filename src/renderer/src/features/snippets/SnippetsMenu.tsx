import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { Textarea } from '@renderer/components/ui/textarea'
import { cn } from '@renderer/lib/utils'
import { type Snippet, useSnippetsStore } from '@renderer/stores/snippets-store'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Saved commands for a terminal pane: click pastes it, Shift+click also presses Enter. */
export function SnippetsMenu({
  onInsert
}: {
  onInsert: (command: string, run: boolean) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const { snippets, add, update, remove } = useSnippetsStore()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Snippet | 'new' | null>(null)
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')

  function startEdit(target: Snippet | 'new'): void {
    setEditing(target)
    setName(target === 'new' ? '' : target.name)
    setCommand(target === 'new' ? '' : target.command)
  }

  function save(): void {
    if (!name.trim() || !command) return
    if (editing === 'new') add(name, command)
    else if (editing) update(editing.id, name, command)
    setEditing(null)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setEditing(null)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="terminal-snippets"
          className={cn(
            'rounded-md px-1.5 py-1 text-[12px] transition-colors hover:text-foreground',
            open ? 'bg-surface-elevated text-foreground' : 'text-muted'
          )}
        >
          {t('snippets.title')}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        {editing ? (
          <form
            className="flex flex-col gap-2 p-3"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <Input
              autoFocus
              placeholder={t('snippets.name')}
              aria-label={t('snippets.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Textarea
              placeholder="sudo systemctl restart nginx"
              aria-label={t('snippets.command')}
              className="min-h-20 font-mono text-[12px]"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
            />
            <p className="text-[11px] text-muted">{t('snippets.noSecrets')}</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" size="sm" disabled={!name.trim() || !command}>
                {t('common.save')}
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="text-xs font-semibold text-muted">{t('snippets.title')}</span>
              <Button type="button" variant="ghost" size="xs" onClick={() => startEdit('new')}>
                <Plus />
                {t('snippets.new')}
              </Button>
            </div>
            {snippets.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted">{t('snippets.empty')}</p>
            ) : (
              <ul className="max-h-72 overflow-y-auto py-1">
                {snippets.map((s) => (
                  <li key={s.id} className="group flex items-center gap-1 px-1">
                    <button
                      type="button"
                      className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left hover:bg-surface-elevated"
                      title={t('snippets.hint')}
                      onClick={(event) => {
                        onInsert(s.command, event.shiftKey)
                        setOpen(false)
                      }}
                    >
                      <span className="block truncate text-[13px] text-foreground">{s.name}</span>
                      <span className="block truncate font-mono text-[11px] text-faint">
                        {s.command}
                      </span>
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('common.edit')}
                      className="opacity-0 group-hover:opacity-100"
                      onClick={() => startEdit(s)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('common.delete')}
                      className="text-destructive opacity-0 group-hover:opacity-100"
                      onClick={() => remove(s.id)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {snippets.length > 0 ? (
              <p className="border-t border-border px-3 py-1.5 text-[11px] text-faint">
                {t('snippets.hint')}
              </p>
            ) : null}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
