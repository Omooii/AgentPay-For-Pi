import { checkInvoice, jsonResponse, readJson } from "../../_lib.js";

export async function onRequest({ request }) {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  const payload = await readJson(request);
  if (payload === null) return jsonResponse(400, { error: "invalid_json" });
  const [status, result] = checkInvoice(payload);
  return jsonResponse(status, result);
}
