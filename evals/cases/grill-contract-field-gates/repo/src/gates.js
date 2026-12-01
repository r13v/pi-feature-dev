export function gateCanAutoClose(record) {
  return Boolean(record.resolvedAt);
}
