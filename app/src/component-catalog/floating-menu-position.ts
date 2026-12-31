interface RectLike { left: number; right: number; top: number; bottom: number }
interface SizeLike { width: number; height: number }
interface ViewportLike { width: number; height: number }
export interface FloatingMenuPosition { left: number; top: number; width: number; maxHeight: number }

export function computeFloatingMenuPosition(anchor: RectLike, menu: SizeLike, viewport: ViewportLike, margin = 8, gap = 5): FloatingMenuPosition {
  const width = Math.max(0, Math.min(menu.width, viewport.width - margin * 2))
  const maxHeight = Math.max(0, viewport.height - margin * 2)
  const height = Math.min(menu.height, maxHeight)
  const below = viewport.height - anchor.bottom - margin
  const above = anchor.top - margin
  const placeBelow = below >= height + gap || below >= above
  const desiredTop = placeBelow ? anchor.bottom + gap : anchor.top - height - gap
  return {
    left: Math.max(margin, Math.min(anchor.left, viewport.width - width - margin)),
    top: Math.max(margin, Math.min(desiredTop, viewport.height - height - margin)),
    width,
    maxHeight,
  }
}
