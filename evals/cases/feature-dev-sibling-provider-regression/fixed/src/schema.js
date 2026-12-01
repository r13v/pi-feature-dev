export function normalizeSchema(schema) {
  const { examples, ...rest } = schema;
  return rest;
}
