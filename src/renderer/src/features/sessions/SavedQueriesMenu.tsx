import { NameDialog } from '@renderer/components/NameDialog'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { useSavedQueriesStore } from '@renderer/stores/saved-queries-store'
import { Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const EMPTY: never[] = []

/** Saved queries of this database: open one in a new tab, or save the current SQL. */
export function SavedQueriesMenu({
  database,
  currentSql,
  onOpen
}: {
  database: string
  currentSql: string | null
  onOpen: (sql: string) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const queries = useSavedQueriesStore((s) => s.byDatabase[database] ?? EMPTY)
  const save = useSavedQueriesStore((s) => s.save)
  const remove = useSavedQueriesStore((s) => s.remove)
  const [naming, setNaming] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="xs" data-testid="studio-saved-queries">
            <Star className="size-3" />
            {t('database.saved.title')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {queries.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted">{t('database.saved.empty')}</p>
          ) : (
            queries.map((q) => (
              <DropdownMenuItem key={q.id} onSelect={() => onOpen(q.sql)} className="group">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{q.name}</span>
                  <span className="block truncate font-mono text-[11px] text-faint">{q.sql}</span>
                </span>
                <button
                  type="button"
                  aria-label={t('common.delete')}
                  className="rounded p-1 text-muted opacity-0 hover:text-destructive group-hover:opacity-100"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    remove(database, q.id)
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!currentSql?.trim()} onSelect={() => setNaming(true)}>
            {t('database.saved.saveCurrent')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NameDialog
        open={naming}
        onOpenChange={setNaming}
        title={t('database.saved.saveCurrent')}
        confirmLabel={t('common.save')}
        onSubmit={(input) => {
          if (currentSql?.trim()) save(database, input.name, currentSql)
        }}
      />
    </>
  )
}
