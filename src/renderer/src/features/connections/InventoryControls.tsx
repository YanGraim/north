import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { type ListSort, useUiStore } from '@renderer/stores/ui-store'
import type { AccessType } from '@shared/types'
import { Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/** Filter box; pressing F anywhere on the page focuses it. */
export function FilterInput({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}): React.JSX.Element {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key.toLowerCase() !== 'f' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
        return
      }
      // Hidden while a session tab is on screen.
      if (!ref.current?.offsetParent) return
      event.preventDefault()
      ref.current.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <label className="flex h-8 w-[260px] min-w-0 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-[13px] text-faint focus-within:border-accent">
      <input
        ref={ref}
        value={value}
        aria-label={placeholder}
        placeholder={placeholder}
        data-testid="inventory-filter"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          onChange('')
          event.currentTarget.blur()
        }}
        className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-faint"
      />
      <span className="text-[11px]" aria-hidden>
        F
      </span>
    </label>
  )
}

export function SortSelect(): React.JSX.Element {
  const { t } = useTranslation()
  const sort = useUiStore((s) => s.listSort)
  const setSort = useUiStore((s) => s.setListSort)
  return (
    <span className="flex items-center gap-2">
      {t('inventory.sort.label')}
      <Select value={sort} onValueChange={(value) => setSort(value as ListSort)}>
        <SelectTrigger
          aria-label={t('inventory.sort.label')}
          className="h-[26px] w-auto gap-1.5 rounded-md bg-surface-elevated px-2 text-[12px]"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="lastAccess">{t('inventory.sort.lastAccess')}</SelectItem>
          <SelectItem value="name">{t('inventory.sort.name')}</SelectItem>
        </SelectContent>
      </Select>
    </span>
  )
}

export function AddMenu({
  onCreate,
  children
}: {
  onCreate: (type: 'connection' | AccessType) => void
  /** Extra entries (environment, group) after the item types. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 rounded-[10px] border-border-strong bg-surface-elevated px-3.5 text-[13px]"
          title={`${t('inventory.addItem')} (${shortcutDisplayLabel('newConnection')})`}
          data-testid="inventory-add"
        >
          <Plus className="size-3.5" />
          {t('inventory.addItem')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(['connection', 'database', 'api', 'login', 'other'] as const).map((type) => (
          <DropdownMenuItem key={type} onSelect={() => onCreate(type)}>
            {t(`inventory.create.${type}`)}
          </DropdownMenuItem>
        ))}
        {children ? <DropdownMenuSeparator /> : null}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
