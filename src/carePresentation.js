// Async score saving and care rewards may finish within the same round.
// Apply each patch to the latest room so neither can erase the other's fields.
export function mergeRoomPatch(current, patch) {
  return { ...current, ...patch }
}
