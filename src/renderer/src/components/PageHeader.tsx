type PageHeaderProps = {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}

/** Top of a full page (VPN, History, Agents, Settings): one title, one line of context, actions. */
export function PageHeader({ title, subtitle, actions }: PageHeaderProps): React.JSX.Element {
  return (
    <header className="flex shrink-0 flex-wrap items-end gap-3 border-b border-border px-6 pt-5 pb-4">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[20px] font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}
