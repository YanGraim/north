import {
  autocompletion,
  type CompletionContext,
  type CompletionResult
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  Compartment,
  EditorState,
  RangeSetBuilder,
  StateEffect,
  StateField
} from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers } from '@codemirror/view'
import { useEffect, useRef } from 'react'
import { sqlEditorTheme } from '../sessions/sql-codemirror-theme'

const setErrorLines = StateEffect.define<number[]>()

const errorLinesField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    let next = deco.map(tr.changes)
    for (const e of tr.effects) {
      if (!e.is(setErrorLines)) continue
      const builder = new RangeSetBuilder<Decoration>()
      const lines = [...new Set(e.value)].sort((a, b) => a - b)
      for (const n of lines) {
        if (n < 1 || n > tr.state.doc.lines) continue
        const line = tr.state.doc.line(n)
        builder.add(line.from, line.from, Decoration.line({ class: 'cm-pipeline-error' }))
      }
      next = builder.finish()
    }
    return next
  },
  provide: (f) => EditorView.decorations.from(f)
})

const pipelineTheme = EditorView.baseTheme({
  '.cm-pipeline-error': {
    backgroundColor: 'color-mix(in oklab, var(--color-destructive, #ef4444) 16%, transparent)'
  },
  '&': { height: '100%' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', fontSize: '12.5px' }
})

const KEYWORDS = [
  'name',
  'on',
  'manual',
  'schedule',
  'cron',
  'poll',
  'env',
  'jobs',
  'runs-on',
  'needs',
  'steps',
  'run',
  'if',
  'timeout-minutes',
  'continue-on-error',
  'auth',
  'interval-minutes',
  'path',
  'branch'
]

type Props = {
  value: string
  onChange: (value: string) => void
  errorLines: number[]
  connections: string[]
  secrets: string[]
}

export function PipelineYamlEditor({
  value,
  onChange,
  errorLines,
  connections,
  secrets
}: Props): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const sources = useRef({ connections, secrets })
  sources.current = { connections, secrets }
  const completion = useRef(new Compartment())

  // biome-ignore lint/correctness/useExhaustiveDependencies: the editor is created once
  useEffect(() => {
    if (!host.current) return
    const complete = (ctx: CompletionContext): CompletionResult | null => {
      const line = ctx.state.doc.lineAt(ctx.pos)
      const before = line.text.slice(0, ctx.pos - line.from)
      const secret = before.match(/secrets\.([\w-]*)$/)
      if (secret) {
        return {
          from: ctx.pos - (secret[1]?.length ?? 0),
          options: sources.current.secrets.map((s) => ({ label: s, type: 'variable' }))
        }
      }
      const target = before.match(/runs-on:\s*\[?(?:[^,\]]*,\s*)*([^,\]\s]*)$/)
      if (target) {
        return {
          from: ctx.pos - (target[1]?.length ?? 0),
          options: sources.current.connections.map((c) => ({ label: c, type: 'constant' }))
        }
      }
      const key = before.match(/^\s*(?:-\s*)?([\w-]*)$/)
      if (key && (ctx.explicit || (key[1]?.length ?? 0) > 0)) {
        return {
          from: ctx.pos - (key[1]?.length ?? 0),
          options: KEYWORDS.map((k) => ({ label: k, apply: `${k}: `, type: 'keyword' }))
        }
      }
      return null
    }
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          EditorState.tabSize.of(2),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          completion.current.of(autocompletion({ override: [complete] })),
          errorLinesField,
          pipelineTheme,
          sqlEditorTheme,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current(u.state.doc.toString())
          })
        ]
      })
    })
    view.current = v
    return () => v.destroy()
  }, [])

  useEffect(() => {
    const v = view.current
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
    }
  }, [value])

  useEffect(() => {
    view.current?.dispatch({ effects: setErrorLines.of(errorLines) })
  }, [errorLines])

  return (
    <div
      ref={host}
      className="h-full min-h-0 overflow-hidden rounded-lg border border-border bg-background"
      data-testid="pipeline-yaml-editor"
    />
  )
}
