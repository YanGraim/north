import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Plus, Trash2 } from 'lucide-react'

export type VariableRow = { key: string; value: string }

/**
 * The workflow's own variables with their default values (e.g.
 * API_DIR=/var/www/html/wms-api). A group variable with the same key
 * replaces the default on that group's servers.
 */
export function WorkflowVariablesEditor({
  rows,
  onChange
}: {
  rows: VariableRow[]
  onChange: (rows: VariableRow[]) => void
}): React.JSX.Element {
  const update = (index: number, patch: Partial<VariableRow>): void =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  return (
    <fieldset
      className="space-y-2 rounded-md border border-border px-3 py-2"
      data-testid="workflow-variables"
    >
      <legend className="px-1 text-xs font-medium text-foreground">
        Variáveis do workflow (valor padrão)
      </legend>
      <p className="text-xs text-muted">
        Use {'{{CHAVE}}'} nos comandos e nos caminhos. Uma variável do grupo com a mesma chave troca
        o padrão só naquele grupo (ex.: um cliente com outra pasta).
      </p>
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place, keys may repeat while typing
        <div key={index} className="flex items-center gap-2">
          <Input
            aria-label="Chave"
            placeholder="API_DIR"
            value={row.key}
            onChange={(e) => update(index, { key: e.target.value.toUpperCase() })}
            className="w-36 font-mono text-xs"
            data-testid={`workflow-variable-key-${index}`}
          />
          <Input
            aria-label="Valor padrão"
            placeholder="/var/www/html/wms-api"
            value={row.value}
            onChange={(e) => update(index, { value: e.target.value })}
            className="flex-1 font-mono text-xs"
            data-testid={`workflow-variable-value-${index}`}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remover variável"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onChange([...rows, { key: '', value: '' }])}
        data-testid="workflow-variable-add"
      >
        <Plus /> Variável
      </Button>
    </fieldset>
  )
}

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/

export function variablesFromRows(rows: VariableRow[]): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  for (const row of rows) {
    const key = row.key.trim()
    if (KEY.test(key)) out[key] = row.value
  }
  return Object.keys(out).length > 0 ? out : undefined
}

export function rowsFromVariables(vars: Record<string, string> | undefined): VariableRow[] {
  return Object.entries(vars ?? {}).map(([key, value]) => ({ key, value }))
}
