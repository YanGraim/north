import type { OptionalNavItem } from '@renderer/lib/hidden-nav-items'
import {
  Bot,
  Box,
  Braces,
  CodeXml,
  History,
  type LucideIcon,
  ShieldCheck,
  Users,
  Workflow
} from 'lucide-react'

export type RailRoute = { to: string; labelKey: string; icon: LucideIcon; match: RegExp }
type OptionalRoute = RailRoute & { id: Exclude<OptionalNavItem, 'west'> }
/** The West IDE is another app: its button opens it instead of a page. */
type WestItem = { id: 'west'; labelKey: string; icon: LucideIcon }

/** Home of the app: always on the rail, like Settings. */
export const CLIENTS_ROUTE: RailRoute = {
  to: '/connections',
  labelKey: 'rail.clients',
  icon: Users,
  match: /\/(dashboard|connections|favorites|recents|clients|tags)(\/|$)/
}

/** Sections the user can take off the rail (Settings → Appearance). */
export const OPTIONAL_ROUTES: ReadonlyArray<OptionalRoute | WestItem> = [
  {
    id: 'containers',
    to: '/containers',
    labelKey: 'rail.containers',
    icon: Box,
    match: /\/containers(\/|$)/
  },
  {
    id: 'pipelines',
    to: '/pipelines',
    labelKey: 'rail.pipelines',
    icon: Workflow,
    match: /\/pipelines(\/|$)/
  },
  { id: 'apis', to: '/apis', labelKey: 'rail.apis', icon: Braces, match: /\/apis(\/|$)/ },
  { id: 'vpns', to: '/vpns', labelKey: 'rail.vpns', icon: ShieldCheck, match: /\/vpns(\/|$)/ },
  { id: 'agents', to: '/agents', labelKey: 'rail.agents', icon: Bot, match: /\/agents(\/|$)/ },
  { id: 'west', labelKey: 'rail.west', icon: CodeXml },
  {
    id: 'history',
    to: '/history',
    labelKey: 'rail.history',
    icon: History,
    match: /\/history(\/|$)/
  }
]
