export const OPTIONAL_NAV_ITEMS = [
  'containers',
  'pipelines',
  'apis',
  'vpns',
  'agents',
  'west',
  'history'
] as const
export type OptionalNavItem = (typeof OPTIONAL_NAV_ITEMS)[number]

/** Known items only, without repeats. Anything else in storage is ignored. */
export function sanitizeHiddenNavItems(value: unknown): OptionalNavItem[] {
  if (!Array.isArray(value)) return []
  return OPTIONAL_NAV_ITEMS.filter((id) => value.includes(id))
}

export function withNavItemVisible(
  hidden: readonly OptionalNavItem[],
  id: OptionalNavItem,
  visible: boolean
): OptionalNavItem[] {
  return sanitizeHiddenNavItems(visible ? hidden.filter((item) => item !== id) : [...hidden, id])
}
