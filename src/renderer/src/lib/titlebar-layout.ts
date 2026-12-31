import type { CSSProperties } from 'react'

/** Room for the three window buttons (WindowControls), including the right margin. */
export const WINDOW_CONTROLS_WIDTH = 108

/** Keeps the titlebar content clear of the window buttons when North draws them. */
export function titlebarContentStyle(customControls: boolean): CSSProperties | undefined {
  return customControls ? { width: `calc(100% - ${WINDOW_CONTROLS_WIDTH}px)` } : undefined
}

export function titlebarHeaderClass(isMac: boolean): string {
  return isMac ? 'px-4' : ''
}

export function titlebarInnerClass(isMac: boolean): string {
  return isMac ? 'w-full pl-16' : 'w-full pl-4 pr-2'
}
