import { jsonResponse, getPiTestnet } from "./_lib.js";
export default { async fetch(request) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return jsonResponse(405, { error: "method_not_allowed" });
  const p = await getPiTestnet(new URL(request.url).searchParams.get("account"));
  return jsonResponse(p.ok === false && p.error ? 400 : 200, p);
} };
