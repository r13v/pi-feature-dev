export function recordStop(batchId, hub) {
  return { batchId, hub, kind: "arrival" };
}
