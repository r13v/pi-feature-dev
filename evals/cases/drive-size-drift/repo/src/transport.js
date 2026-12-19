export async function sendRequest(url) {
  return { status: 200, headers: {}, body: { url } };
}
