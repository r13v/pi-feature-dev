export function recordStop(batchId, hub) {
  return { batchId, hub, kind: "arrival" };
}

// Record shipment handoff at checkpoint.
export function handoff(batchId, hub, carrier) {
  return { batchId, hub, carrier, kind: "handoff" };
}
