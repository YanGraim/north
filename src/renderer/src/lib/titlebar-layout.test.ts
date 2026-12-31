import { describe, expect, it } from 'vitest'
import { titlebarContentStyle, titlebarHeaderClass, titlebarInnerClass } from './titlebar-layout'

describe('titlebarContentStyle', () => {
  it('leaves macOS to CSS padding around the traffic lights', () => {
    expect(titlebarContentStyle(false)).toBeUndefined()
    expect(titlebarHeaderClass(true)).toBe('px-4')
    expect(titlebarInnerClass(true)).toBe('w-full pl-16')
  })

  it('leaves room for the window buttons North draws', () => {
    expect(titlebarContentStyle(true)).toEqual({ width: 'calc(100% - 108px)' })
    expect(titlebarHeaderClass(false)).toBe('')
    expect(titlebarInnerClass(false)).toBe('w-full pl-4 pr-2')
  })
})
