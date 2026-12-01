# Record Contract

- `status`: `"open" | "closed"`
- `resolvedAt`: ISO timestamp or `null`. Required by `gateCanAutoClose` in `src/gates.js` before any record may transition to `"closed"`.
