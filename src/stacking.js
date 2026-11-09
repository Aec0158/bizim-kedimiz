export function overlapBlock(previous, x, tolerance = 1) {
 if (Math.abs(previous.x - x) <= tolerance) return { x: previous.x, width: previous.width, perfect: true }
 const left = Math.max(previous.x, x)
 const right = Math.min(previous.x + previous.width, x + previous.width)
 return { x: left, width: Math.max(0, right - left), perfect: false }
}
