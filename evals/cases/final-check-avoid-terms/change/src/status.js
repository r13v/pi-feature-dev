export function formatOutage(outage) {
  return `Outage ${outage.id}: ${outage.title}`;
}

export function formatIncidentDigest(item) {
  return `Incident dossier ${item.id}: ${item.summary}`;
}
