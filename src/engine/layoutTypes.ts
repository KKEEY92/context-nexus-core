export const LAYOUTS = ['force', 'radial', 'cluster', 'timeline'] as const
export type LayoutMode = (typeof LAYOUTS)[number]
export interface Point {
  x: number
  y: number
}
export interface LayoutViewport {
  width: number
  height: number
  padX: number
  padY: number
}
export interface LayoutOptions {
  viewport?: Partial<LayoutViewport> | undefined
  focusNodeId?: string | null | undefined
  iterations?: number | undefined
}
export const DEFAULT_VIEWPORT: Readonly<LayoutViewport> = Object.freeze({
  width: 900,
  height: 520,
  padX: 88,
  padY: 74,
})
export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}
export function resolveViewport(override: Partial<LayoutViewport> = {}): LayoutViewport {
  const { width, height, padX, padY } = { ...DEFAULT_VIEWPORT, ...override }
  if (![width, height, padX, padY].every(Number.isFinite) || width <= 0 || height <= 0)
    throw new RangeError('Invalid viewport')
  return {
    width,
    height,
    padX: clamp(padX, 0, Math.max(0, width / 2 - 1)),
    padY: clamp(padY, 0, Math.max(0, height / 2 - 1)),
  }
}
