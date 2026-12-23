import { jsonResponse, getPolymarket } from "./_lib.js";
export default { async fetch(request) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return jsonResponse(405, { error: "method_not_allowed" });
  return jsonResponse(200, await getPolymarket());
} };
