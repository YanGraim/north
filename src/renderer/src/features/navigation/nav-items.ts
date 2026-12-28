import type { OptionalNavItem } from '@renderer/lib/hidden-nav-items'
import {
  Bot,
  Box,
  Braces,
  History,
  type LucideIcon,
  ShieldCheck,
  Users,
  Workflow
} from 'lucide-react'

export type RailRoute = { to: string; labelKey: string; icon: LucideIcon; match: RegExp }

/** Home of the app: always on the rail, like Settings. */
export const CLIENTS_ROUTE: RailRoute = {
  to: '/connections',
  labelKey: 'rail.clients',
  icon: Users,
  match: /\/(dashboard|connections|favorites|recents|clients|tags)(\/|$)/
}

/** Sections the user can take off the rail (Settings → Appearance). */
export const OPTIONAL_ROUTES: ReadonlyArray<RailRoute & { id: OptionalNavItem }> = [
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
  {
    id: 'history',
    to: '/history',
    labelKey: 'rail.history',
    icon: History,
    match: /\/history(\/|$)/
  }
]
