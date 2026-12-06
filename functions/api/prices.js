import { jsonResponse, getPrices } from "../_lib.js";

export async function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  return jsonResponse(200, await getPrices());
}
