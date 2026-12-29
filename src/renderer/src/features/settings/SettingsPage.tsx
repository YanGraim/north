import { PageHeader } from '@renderer/components/PageHeader'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { Separator } from '@renderer/components/ui/separator'
import { Switch } from '@renderer/components/ui/switch'
import { OPTIONAL_ROUTES } from '@renderer/features/navigation/nav-items'
import { useAppVersion } from '@renderer/hooks/use-app-version'
import { useLocalProfile } from '@renderer/hooks/use-local-profile'
import { useCurrentWorkspace, useWorkspaceNavigate } from '@renderer/hooks/use-workspaces'
import { APP_FONT_FAMILIES, type AppFontFamily, resolveAppFontStack } from '@renderer/lib/app-font'
import {
  downloadCsvTemplate,
  exportInventory,
  importInventory,
  importInventoryCsv
} from '@renderer/lib/inventory-actions'
import {
  MONO_FONT_FAMILIES,
  type MonoFontFamily,
  resolveMonoFontStack
} from '@renderer/lib/mono-font'
import { queryKeys } from '@renderer/lib/query-keys'
import { SHORTCUTS, shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { toastError } from '@renderer/lib/toast'
import {
  checkForUpdates,
  installAndRestart,
  updatesLikelyDisabledInDev
} from '@renderer/lib/update-actions'
import { cn } from '@renderer/lib/utils'
import { ACCENT_COLORS, type LocaleCode, useUiStore } from '@renderer/stores/ui-store'
import { useWhatsNewStore } from '@renderer/stores/whats-new-store'
import type { CloseToTrayState, WestLinkState } from '@shared/ipc'
import { isThemePreference } from '@shared/lib/theme'
import type { UpdateStatus } from '@shared/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  Upload
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { CopyFromPersonalDialog } from '../workspaces/CopyFromPersonalDialog'
import { ExternalEditorsSection } from './ExternalEditorsSection'

const REPO_URL = 'https://github.com/YanGraim/north'

const PRIMARY_SHORTCUTS = [
  SHORTCUTS.commandPalette,
  SHORTCUTS.toggleSidebar,
  SHORTCUTS.newConnection,
  SHORTCUTS.closeTab
] as const

const LOCALE_OPTIONS: Array<{ value: LocaleCode; label: string }> = [
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' }
]

const MONO_FONT_SIZE_OPTIONS = [11, 12, 12.5, 13, 14, 15, 16] as const
const APP_FONT_FAMILY_LABEL_KEYS: Record<AppFontFamily, string> = {
  inter: 'settings.editor.fontFamilyInter',
  'segoe-ui': 'settings.editor.fontFamilySegoeUi',
  roboto: 'settings.editor.fontFamilyRoboto',
  'open-sans': 'settings.editor.fontFamilyOpenSans',
  outfit: 'settings.editor.fontFamilyOutfit',
  montserrat: 'settings.editor.fontFamilyMontserrat',
  ubuntu: 'settings.editor.fontFamilyUbuntu',
  system: 'settings.editor.fontFamilySystem',
  'jetbrains-mono': 'settings.editor.fontFamilyJetbrainsMono',
  'fira-code': 'settings.editor.fontFamilyFiraCode'
}
const MONO_FONT_FAMILY_LABEL_KEYS: Record<MonoFontFamily, string> = {
  'ibm-plex-mono': 'settings.editor.fontFamilyIbmPlexMono',
  'jetbrains-mono': 'settings.editor.fontFamilyJetbrainsMono',
  'ui-monospace': 'settings.editor.fontFamilyUiMonospace',
  'menlo-consolas': 'settings.editor.fontFamilyMenloConsolas',
  courier: 'settings.editor.fontFamilyCourier',
  'ubuntu-mono': 'settings.editor.fontFamilyUbuntuMono',
  'fira-code': 'settings.editor.fontFamilyFiraCode',
  'source-code-pro': 'settings.editor.fontFamilySourceCodePro',
  cascadia: 'settings.editor.fontFamilyCascadia',
  hack: 'settings.editor.fontFamilyHack',
  inconsolata: 'settings.editor.fontFamilyInconsolata',
  'roboto-mono': 'settings.editor.fontFamilyRobotoMono',
  'space-mono': 'settings.editor.fontFamilySpaceMono',
  'noto-sans-mono': 'settings.editor.fontFamilyNotoSansMono'
}

const SETTINGS_SECTIONS = [
  'profile',
  'appearance',
  'language',
  'startup',
  'terminal',
  'editor',
  'general',
  'inventory',
  'updates',
  'help',
  'about'
] as const

const isLinux = typeof navigator !== 'undefined' && /Linux/.test(navigator.platform)

export function SettingsPage(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const navigate = useWorkspaceNavigate()
  const location = useLocation()
  const { data: version, isLoading: versionLoading } = useAppVersion()
  const accentColor = useUiStore((s) => s.accentColor)
  const setAccentColor = useUiStore((s) => s.setAccentColor)
  const density = useUiStore((s) => s.density)
  const setDensity = useUiStore((s) => s.setDensity)
  const productionBand = useUiStore((s) => s.productionBand)
  const setProductionBand = useUiStore((s) => s.setProductionBand)
  const hideClientsInSessions = useUiStore((s) => s.hideClientsInSessions)
  const setHideClientsInSessions = useUiStore((s) => s.setHideClientsInSessions)
  const hiddenNavItems = useUiStore((s) => s.hiddenNavItems)
  const setNavItemVisible = useUiStore((s) => s.setNavItemVisible)
  const [activeSection, setActiveSection] = useState<string>(SETTINGS_SECTIONS[0])
  const jumpingUntil = useRef(0)
  const onSectionsScroll = (event: React.UIEvent<HTMLElement>): void => {
    if (Date.now() < jumpingUntil.current) return
    const top = (event.target as HTMLElement).getBoundingClientRect().top
    let current: string = SETTINGS_SECTIONS[0]
    for (const id of SETTINGS_SECTIONS) {
      const el = document.getElementById(id)
      if (el && el.getBoundingClientRect().top - top < 120) current = id
    }
    setActiveSection(current)
  }
  const { displayName, profileEmail, setDisplayName, setProfileEmail } = useLocalProfile()
  const queryClient = useQueryClient()
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const terminalCopyOnSelect = useUiStore((s) => s.terminalCopyOnSelect)
  const setTerminalCopyOnSelect = useUiStore((s) => s.setTerminalCopyOnSelect)
  const terminalRightButtonCopies = useUiStore((s) => s.terminalRightButtonCopies)
  const setTerminalRightButtonCopies = useUiStore((s) => s.setTerminalRightButtonCopies)
  const monoFontSize = useUiStore((s) => s.monoFontSize)
  const setMonoFontSize = useUiStore((s) => s.setMonoFontSize)
  const appFontFamily = useUiStore((s) => s.appFontFamily)
  const setAppFontFamily = useUiStore((s) => s.setAppFontFamily)
  const monoFontFamily = useUiStore((s) => s.monoFontFamily)
  const setMonoFontFamily = useUiStore((s) => s.setMonoFontFamily)
  const monoLigatures = useUiStore((s) => s.monoLigatures)
  const setMonoLigatures = useUiStore((s) => s.setMonoLigatures)
  const openWhatsNew = useWhatsNewStore((s) => s.openWhatsNew)
  const [busy, setBusy] = useState<
    'export' | 'import' | 'importCsv' | 'template' | 'check' | 'install' | null
  >(null)
  const [csvSecretsOpen, setCsvSecretsOpen] = useState(false)
  // JSON backup is a personal-workspace tool; an organization takes CSV (servers only).
  const workspace = useCurrentWorkspace()
  const inOrganization = workspace?.kind === 'organization'
  const [copyFromOpen, setCopyFromOpen] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null)
  const updatesDisabled = updatesLikelyDisabledInDev()
  const [launchAtLogin, setLaunchAtLogin] = useState<boolean | null>(null)
  const [closeToTray, setCloseToTray] = useState<CloseToTrayState | null>(null)
  const [vpnNotifications, setVpnNotifications] = useState<boolean | null>(null)
  const [nativeTitleBar, setNativeTitleBar] = useState(false)
  const [westLink, setWestLink] = useState<WestLinkState>({ since: null })

  useEffect(() => {
    void window.north.getLaunchAtLogin().then(setLaunchAtLogin)
    void window.north.getCloseToTray().then(setCloseToTray)
    void window.north.getVpnNotifications().then(setVpnNotifications)
    void window.north.westLink.get().then(setWestLink)
    if (isLinux) void window.north.getNativeTitleBar().then(setNativeTitleBar)
  }, [])

  async function onLaunchAtLogin(enabled: boolean): Promise<void> {
    setLaunchAtLogin(enabled)
    try {
      setLaunchAtLogin(await window.north.setLaunchAtLogin(enabled))
    } catch (error) {
      setLaunchAtLogin(!enabled)
      toastError(error)
    }
  }

  async function onCloseToTray(enabled: boolean): Promise<void> {
    if (closeToTray?.locked) return
    setCloseToTray({ enabled, locked: false })
    try {
      setCloseToTray(await window.north.setCloseToTray(enabled))
    } catch (error) {
      setCloseToTray(closeToTray)
      toastError(error)
    }
  }

  async function onVpnNotifications(enabled: boolean): Promise<void> {
    const previous = vpnNotifications
    setVpnNotifications(enabled)
    try {
      setVpnNotifications(await window.north.setVpnNotifications(enabled))
    } catch (error) {
      setVpnNotifications(previous)
      toastError(error)
    }
  }

  useEffect(() => {
    if (updatesDisabled) return

    void window.north.updates.getStatus().then(setUpdateStatus)
    return window.north.updates.onStatusChanged(setUpdateStatus)
  }, [updatesDisabled])

  useEffect(() => {
    if (location.hash !== '#profile') return
    const node = document.getElementById('profile')
    node?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])

  const availableVersion = updateStatus?.available ? updateStatus.version : null
  const updateReady = updateStatus?.downloaded ?? false
  const updateDownloading = updateStatus?.downloading ?? false
  const updateChecking = updateStatus?.checking ?? false
  const downloadProgress = updateStatus?.progress

  async function onExport(): Promise<void> {
    setBusy('export')
    try {
      await exportInventory()
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  async function onImport(): Promise<void> {
    setBusy('import')
    try {
      await importInventory(queryClient)
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  async function onImportCsv(allowSecrets: boolean): Promise<void> {
    setCsvSecretsOpen(false)
    setBusy('importCsv')
    try {
      await importInventoryCsv(allowSecrets, queryClient)
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  async function onDownloadTemplate(): Promise<void> {
    setBusy('template')
    try {
      await downloadCsvTemplate()
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  async function onCheckUpdates(): Promise<void> {
    setBusy('check')
    try {
      await checkForUpdates()
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  async function onInstall(): Promise<void> {
    setBusy('install')
    try {
      await installAndRestart()
    } catch {
      /* toast já exibido */
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label={t('settings.sectionsNav')}
          className="hidden w-56 shrink-0 flex-col gap-0.5 border-r border-border px-3 py-6 lg:flex"
        >
          {SETTINGS_SECTIONS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveSection(id)
                jumpingUntil.current = Date.now() + 900
                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              className={cn(
                'rounded-md px-3 py-1.5 text-left text-[13px] transition-colors',
                activeSection === id
                  ? 'bg-surface-elevated font-medium text-foreground'
                  : 'text-muted hover:bg-surface-elevated hover:text-foreground'
              )}
              aria-current={activeSection === id ? 'true' : undefined}
            >
              {t(`settings.${id}.title`)}
            </button>
          ))}
          <p className="mt-auto px-3 pt-4 text-[11px] text-faint">North {version}</p>
        </nav>
        <ScrollArea className="min-h-0 flex-1" onScrollCapture={onSectionsScroll}>
          <div className="flex flex-col gap-5 px-8 py-6 pb-10">
            <SettingsSection
              id="profile"
              title={t('settings.profile.title')}
              description={t('settings.profile.description')}
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-display-name">{t('settings.profile.displayName')}</Label>
                  <Input
                    id="profile-display-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder={t('settings.profile.displayNamePlaceholder')}
                    autoComplete="name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-email">{t('settings.profile.email')}</Label>
                  <Input
                    id="profile-email"
                    type="email"
                    value={profileEmail}
                    onChange={(event) => setProfileEmail(event.target.value)}
                    placeholder={t('settings.profile.emailPlaceholder')}
                    autoComplete="email"
                  />
                </div>
                <p className="text-xs text-muted md:col-span-2">
                  {t('settings.profile.localNote')}
                </p>
              </div>
            </SettingsSection>

            {inOrganization ? (
              <>
                <Separator />
                <SettingsSection
                  id="organization-access"
                  title={t('settings.organization.title', { name: workspace?.name ?? '' })}
                  description={t('settings.organization.description')}
                >
                  <OrganizationAccess />
                </SettingsSection>
              </>
            ) : null}

            <SettingsSection
              id="appearance"
              title={t('settings.appearance.title')}
              description={t('settings.appearance.description')}
            >
              <Row label={t('settings.appearance.theme')}>
                <Select
                  value={theme}
                  onValueChange={(value) => {
                    if (isThemePreference(value)) setTheme(value)
                  }}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dark">{t('settings.appearance.dark')}</SelectItem>
                    <SelectItem value="light">{t('settings.appearance.light')}</SelectItem>
                    <SelectItem value="system">{t('settings.appearance.system')}</SelectItem>
                    <SelectItem value="automatic">{t('settings.appearance.automatic')}</SelectItem>
                  </SelectContent>
                </Select>
              </Row>
              <Row label={t('settings.appearance.accent')}>
                <fieldset
                  className="m-0 flex gap-1.5 border-0 p-0"
                  aria-label={t('settings.appearance.accent')}
                >
                  {ACCENT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-pressed={accentColor === color}
                      aria-label={color}
                      onClick={() => setAccentColor(color)}
                      data-testid="settings-accent"
                      className={cn(
                        'size-6 rounded-full ring-offset-2 ring-offset-surface transition-shadow',
                        accentColor === color
                          ? 'ring-2 ring-foreground'
                          : 'hover:ring-2 hover:ring-border-strong'
                      )}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </fieldset>
              </Row>
              <Row label={t('settings.appearance.density')}>
                <fieldset
                  aria-label={t('settings.appearance.density')}
                  className="m-0 flex gap-0.5 rounded-lg border border-border bg-background p-0.5"
                >
                  {(['comfortable', 'compact'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={density === id}
                      onClick={() => setDensity(id)}
                      data-testid={`settings-density-${id}`}
                      className={cn(
                        'h-7 rounded-md px-3 text-xs',
                        density === id
                          ? 'bg-surface-elevated text-foreground'
                          : 'text-muted hover:text-foreground'
                      )}
                    >
                      {t(`settings.appearance.densities.${id}`)}
                    </button>
                  ))}
                </fieldset>
              </Row>
              <Row label={t('settings.appearance.productionBand')}>
                <Switch
                  checked={productionBand}
                  onCheckedChange={setProductionBand}
                  aria-label={t('settings.appearance.productionBand')}
                  data-testid="settings-production-band"
                />
              </Row>
              <Row label={t('settings.appearance.hideClients')}>
                <Switch
                  checked={hideClientsInSessions}
                  onCheckedChange={setHideClientsInSessions}
                  aria-label={t('settings.appearance.hideClients')}
                  data-testid="settings-hide-clients"
                />
              </Row>
              <div className="space-y-3 border-t border-border pt-3">
                <div>
                  <h3 className="text-[13px] font-medium text-foreground">
                    {t('settings.appearance.navItems')}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    {t('settings.appearance.navItemsHint')}
                  </p>
                </div>
                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                  {OPTIONAL_ROUTES.map((route) => {
                    const visible = !hiddenNavItems.includes(route.id)
                    const Icon = route.icon
                    const inputId = `settings-nav-${route.id}`
                    return (
                      <label
                        key={route.id}
                        htmlFor={inputId}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 px-3.5 py-2 text-[13px] transition-colors hover:bg-surface-elevated/50',
                          visible ? 'text-foreground' : 'text-muted'
                        )}
                      >
                        <Icon className="size-[17px] shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{t(route.labelKey)}</span>
                        <Switch
                          id={inputId}
                          checked={visible}
                          onCheckedChange={(checked) => setNavItemVisible(route.id, checked)}
                          aria-label={t(route.labelKey)}
                          data-testid={inputId}
                        />
                      </label>
                    )
                  })}
                </div>
              </div>
            </SettingsSection>

            <SettingsSection
              id="language"
              title={t('settings.language.title')}
              description={t('settings.language.description')}
            >
              <Row label={t('settings.language.label')}>
                <Select value={locale} onValueChange={(value) => setLocale(value as LocaleCode)}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCALE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
            </SettingsSection>

            <SettingsSection
              id="startup"
              title={t('settings.startup.title')}
              description={t('settings.startup.description')}
            >
              <Row label={t('settings.startup.launchAtLogin')}>
                <Switch
                  checked={launchAtLogin ?? false}
                  disabled={launchAtLogin === null}
                  onCheckedChange={(checked) => void onLaunchAtLogin(checked)}
                  aria-label={t('settings.startup.launchAtLogin')}
                  data-testid="settings-launch-at-login"
                />
              </Row>
              <Row label={t('settings.startup.closeToTray')}>
                <Switch
                  checked={closeToTray?.enabled ?? true}
                  disabled={closeToTray === null || closeToTray.locked}
                  onCheckedChange={(checked) => void onCloseToTray(checked)}
                  aria-label={t('settings.startup.closeToTray')}
                  data-testid="settings-close-to-tray"
                />
              </Row>
              {closeToTray?.locked ? (
                <p className="text-xs text-muted">{t('settings.startup.closeToTrayLocked')}</p>
              ) : null}
              <Row label={t('settings.startup.vpnNotifications')}>
                <Switch
                  checked={vpnNotifications ?? true}
                  disabled={vpnNotifications === null}
                  onCheckedChange={(checked) => void onVpnNotifications(checked)}
                  aria-label={t('settings.startup.vpnNotifications')}
                  data-testid="settings-vpn-notifications"
                />
              </Row>
              <p className="text-xs text-muted">{t('settings.startup.vpnNotificationsHint')}</p>
              {westLink.since ? (
                <>
                  <Row label={t('settings.startup.west')}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void window.north.westLink.remove().then(setWestLink).catch(toastError)
                      }
                      data-testid="settings-west-disconnect"
                    >
                      {t('settings.startup.westDisconnect')}
                    </Button>
                  </Row>
                  <p className="text-xs text-muted">
                    {t('settings.startup.westHint', {
                      date: new Date(westLink.since).toLocaleDateString(i18n.language)
                    })}
                  </p>
                </>
              ) : null}
              {isLinux ? (
                <>
                  <Row label={t('settings.startup.nativeTitleBar')}>
                    <Switch
                      checked={nativeTitleBar}
                      onCheckedChange={(checked) => {
                        setNativeTitleBar(checked)
                        void window.north.setNativeTitleBar(checked).catch(toastError)
                      }}
                      aria-label={t('settings.startup.nativeTitleBar')}
                      data-testid="settings-native-title-bar"
                    />
                  </Row>
                  <p className="text-xs text-muted">{t('settings.startup.nativeTitleBarHint')}</p>
                </>
              ) : null}
            </SettingsSection>

            <SettingsSection
              id="terminal"
              title={t('settings.terminal.title')}
              description={t('settings.terminal.description')}
            >
              <Row label={t('settings.terminal.copyOnSelect')}>
                <Switch
                  checked={terminalCopyOnSelect}
                  onCheckedChange={setTerminalCopyOnSelect}
                  aria-label={t('settings.terminal.copyOnSelect')}
                />
              </Row>
              <Row label={t('settings.terminal.rightButtonCopies')}>
                <Switch
                  checked={terminalRightButtonCopies}
                  onCheckedChange={setTerminalRightButtonCopies}
                  aria-label={t('settings.terminal.rightButtonCopies')}
                />
              </Row>
              <p className="text-xs text-muted">{t('settings.terminal.rightButtonCopiesHint')}</p>
            </SettingsSection>

            <ExternalEditorsSection />

            <SettingsSection
              id="editor"
              title={t('settings.editor.title')}
              description={t('settings.editor.description')}
            >
              <Row label={t('settings.editor.appFontFamily')}>
                <Select
                  value={appFontFamily}
                  onValueChange={(value) => setAppFontFamily(value as AppFontFamily)}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APP_FONT_FAMILIES.map((family) => (
                      <SelectItem key={family} value={family}>
                        {t(APP_FONT_FAMILY_LABEL_KEYS[family])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
              <p
                className="mt-3 rounded-md border border-border bg-surface px-3 py-2 text-foreground"
                style={{
                  fontFamily: resolveAppFontStack(appFontFamily),
                  fontSize: `${monoFontSize}px`
                }}
              >
                {t('settings.editor.appFontPreview')}
              </p>
              <Row label={t('settings.editor.fontFamily')}>
                <Select
                  value={monoFontFamily}
                  onValueChange={(value) => setMonoFontFamily(value as MonoFontFamily)}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONO_FONT_FAMILIES.map((family) => (
                      <SelectItem key={family} value={family}>
                        {t(MONO_FONT_FAMILY_LABEL_KEYS[family])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
              <Row label={t('settings.editor.fontSize')}>
                <Select
                  value={String(monoFontSize)}
                  onValueChange={(value) => setMonoFontSize(Number(value))}
                >
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONO_FONT_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}px
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
              <Row label={t('settings.editor.ligatures')}>
                <Switch
                  checked={monoLigatures}
                  onCheckedChange={setMonoLigatures}
                  aria-label={t('settings.editor.ligatures')}
                />
              </Row>
              <p
                className="mt-3 rounded-md border border-border bg-surface px-3 py-2 text-foreground"
                style={{
                  fontFamily: resolveMonoFontStack(monoFontFamily, monoLigatures),
                  fontSize: `${monoFontSize}px`,
                  fontVariantLigatures: 'var(--code-ligatures, none)'
                }}
              >
                {t('settings.editor.preview')}
              </p>
            </SettingsSection>

            <SettingsSection
              id="general"
              title={t('settings.general.title')}
              description={t('settings.general.description')}
            >
              <Row label={t('settings.general.version')}>
                <span className="font-mono text-sm text-foreground">
                  {versionLoading ? '…' : (version ?? '—')}
                </span>
              </Row>
              <div className="mt-3 space-y-1.5">
                <p className="text-xs text-muted">{t('settings.general.shortcuts')}</p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {PRIMARY_SHORTCUTS.map((shortcut) => (
                    <li
                      key={shortcut.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <span className="text-foreground">{shortcut.description}</span>
                      <kbd className="rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-muted">
                        {shortcutDisplayLabel(shortcut.id)}
                      </kbd>
                    </li>
                  ))}
                </ul>
              </div>
            </SettingsSection>

            <SettingsSection
              id="inventory"
              title={t('settings.inventory.title')}
              description={t('settings.inventory.description')}
            >
              {inOrganization ? (
                <p className="mb-2 text-xs text-muted" data-testid="org-csv-hint">
                  {t('settings.inventory.organizationHint')}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {inOrganization ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => setCopyFromOpen(true)}
                    data-testid="copy-from-personal-open"
                  >
                    <Copy className="size-3.5" />
                    {t('settings.inventory.copyFromPersonal')}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void onImport()}
                    >
                      <Upload className="size-3.5" />
                      {busy === 'import'
                        ? t('settings.inventory.importing')
                        : t('settings.inventory.import')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void onExport()}
                    >
                      <Download className="size-3.5" />
                      {busy === 'export'
                        ? t('settings.inventory.exporting')
                        : t('settings.inventory.export')}
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => setCsvSecretsOpen(true)}
                >
                  <FileSpreadsheet className="size-3.5" />
                  {busy === 'importCsv'
                    ? t('settings.inventory.importing')
                    : t('settings.inventory.importCsv')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => void onDownloadTemplate()}
                >
                  <Download className="size-3.5" />
                  {t('settings.inventory.downloadTemplate')}
                </Button>
              </div>
            </SettingsSection>

            <CopyFromPersonalDialog open={copyFromOpen} onOpenChange={setCopyFromOpen} />

            <AlertDialog open={csvSecretsOpen} onOpenChange={setCsvSecretsOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('settings.inventory.csvSecretsTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t(
                      inOrganization
                        ? 'settings.inventory.csvSecretsDescriptionOrganization'
                        : 'settings.inventory.csvSecretsDescription'
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
                  <AlertDialogCancel disabled={busy !== null}>
                    {t('common.cancel')}
                  </AlertDialogCancel>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void onImportCsv(false)}
                  >
                    {t('settings.inventory.csvSecretsWithout')}
                  </Button>
                  <AlertDialogAction
                    disabled={busy !== null}
                    onClick={(event) => {
                      event.preventDefault()
                      void onImportCsv(true)
                    }}
                  >
                    {t('settings.inventory.csvSecretsConfirm')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <SettingsSection
              id="updates"
              title={t('settings.updates.title')}
              description={t('settings.updates.description')}
            >
              {updatesDisabled ? (
                <p className="mb-3 text-xs text-muted">{t('settings.updates.devNote')}</p>
              ) : null}
              <div
                className="mb-4 flex items-center justify-between gap-6 text-sm"
                data-testid="update-channel"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-foreground">{t('settings.updates.channel')}</p>
                  <p className="text-xs text-muted">
                    {updateStatus?.channel === 'beta'
                      ? t('settings.updates.betaHint')
                      : t('settings.updates.stableHint')}
                  </p>
                </div>
                <Select
                  value={updateStatus?.channel ?? 'stable'}
                  onValueChange={(value) => {
                    if (value !== 'stable' && value !== 'beta') return
                    void window.north.updates
                      .setChannel(value)
                      .then(setUpdateStatus)
                      .catch((error: unknown) => toastError(error))
                  }}
                >
                  <SelectTrigger
                    className="w-36 shrink-0"
                    aria-label={t('settings.updates.channel')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stable">{t('settings.updates.stable')}</SelectItem>
                    <SelectItem value="beta">{t('settings.updates.beta')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {availableVersion ? (
                <p className="mb-3 text-sm text-foreground">
                  {updateReady ? t('settings.updates.ready') : t('settings.updates.available')}{' '}
                  <span className="font-mono text-accent">{availableVersion}</span>
                </p>
              ) : null}
              {updateDownloading && downloadProgress != null ? (
                <p className="mb-3 text-xs text-muted">
                  {t('settings.updates.downloading', { percent: Math.round(downloadProgress) })}
                </p>
              ) : null}
              {updateStatus?.error ? (
                <p className="mb-3 text-xs text-destructive">{updateStatus.error}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy !== null || updateChecking}
                  onClick={() => void onCheckUpdates()}
                >
                  <RefreshCw className="size-3.5" />
                  {busy === 'check' || updateChecking
                    ? t('settings.updates.checking')
                    : t('settings.updates.check')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy !== null || !updateReady || updateDownloading}
                  onClick={() => void onInstall()}
                >
                  {busy === 'install'
                    ? t('settings.updates.restarting')
                    : updateDownloading
                      ? t('settings.updates.downloading', {
                          percent: downloadProgress != null ? Math.round(downloadProgress) : 0
                        })
                      : t('settings.updates.install')}
                </Button>
              </div>
            </SettingsSection>

            <SettingsSection
              id="help"
              title={t('settings.help.title')}
              description={t('settings.help.description')}
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/settings/manual')}
                >
                  <BookOpen className="size-3.5" />
                  {t('settings.help.openManual')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openWhatsNew({ force: true })}
                >
                  <Sparkles className="size-3.5" />
                  {t('whatsNew.openFromSettings')}
                </Button>
              </div>
            </SettingsSection>

            <SettingsSection
              id="about"
              title={t('settings.about.title')}
              description={t('settings.about.description')}
            >
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t('settings.about.product')}</dt>
                  <dd className="text-foreground">North</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t('settings.about.version')}</dt>
                  <dd className="font-mono text-foreground">{version ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t('settings.about.repository')}</dt>
                  <dd>
                    <a
                      href={REPO_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-accent hover:underline"
                    >
                      github.com/YanGraim/north
                      <ExternalLink className="size-3" />
                    </a>
                  </dd>
                </div>
              </dl>
            </SettingsSection>
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

function SettingsSection({
  id,
  title,
  description,
  children
}: {
  id?: string
  title: string
  description: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section
      id={id}
      className="scroll-mt-4 space-y-3 rounded-xl border border-border bg-surface p-4"
    >
      <div>
        <h2 className="text-[14px] font-semibold text-foreground">{title}</h2>
        <p className="mt-0.5 text-xs text-muted">{description}</p>
      </div>
      {children}
    </section>
  )
}

/** Role, teams and what is granted in the active organization (REC-024). */
function OrganizationAccess(): React.JSX.Element {
  const { t } = useTranslation()
  const { data: access } = useQuery({
    queryKey: queryKeys.workspaces.access,
    queryFn: () => window.north.workspaces.access(),
    staleTime: 60_000
  })
  if (!access) return <p className="text-xs text-muted">{t('settings.organization.loading')}</p>
  const granted = access.grants.length + access.connectionGrants.length + access.accessGrants.length
  return (
    <div className="space-y-2" data-testid="organization-access">
      <Row label={t('settings.organization.role')}>
        <span className="text-foreground">
          {access.role === 'admin'
            ? t('settings.organization.admin')
            : t('settings.organization.member')}
        </span>
      </Row>
      <Row label={t('settings.organization.teams')}>
        <span className="truncate text-right text-foreground">
          {access.teams.length > 0
            ? access.teams.map((team) => team.name).join(', ')
            : t('settings.organization.noTeams')}
        </span>
      </Row>
      <p className="text-xs text-muted">
        {access.role === 'admin'
          ? t('settings.organization.adminSees')
          : t('settings.organization.memberSees', { count: granted })}
      </p>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </div>
  )
}
