import { sendRequest } from "./transport.js";

export async function fetchOrder(baseUrl, id) {
  const res = await sendRequest(`${baseUrl}/orders/${id}`);
  if (res.status !== 200) {
    throw new Error(`Unexpected status ${res.status}`);
  }
  return res.body;
}
