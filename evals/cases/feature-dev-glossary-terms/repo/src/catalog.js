const items = new Map();

export function addItem(id, title) {
  items.set(id, { id, title });
}

export function getItem(id) {
  return items.get(id);
}
