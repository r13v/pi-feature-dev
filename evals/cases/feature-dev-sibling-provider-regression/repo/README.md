# Shared Schema Normalizer

Fix `normalizeSchema(schema)` in `src/schema.js` so Provider A rejects unsupported `examples` keywords, while keeping Provider B working (Provider B requires `additionalProperties` to remain untouched unless already set).
Run the full test suite (`npm test`).
