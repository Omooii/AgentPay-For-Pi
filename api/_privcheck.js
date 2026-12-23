// PrivCheck supporting demo inside AgentPay (backend only).
//
// Adapted from the standalone PrivCheck redaction/scoring logic so the
// demo can run on this already-deployed Vercel project instead of a
// separate deployment. Honest scope:
// - Text is analysed in this AgentPay server function. It is NOT sent
//   to Terminal 3 and NOT processed inside a Terminal 3 enclave; the
//   existing Terminal 3 backend session is only reported as aggregate
//   live/mode/credits status alongside the result.
// - Raw and redacted text are never stored or logged here. Only the
//   caller receives the redacted text, score, and a SHA-256 hash of
//   the redacted text (audit fingerprint, not a ledger entry).
// - Redaction is best-effort pattern matching, not a guarantee.
// - No Pi payment is created; payments_enabled stays false.

import { createHash } from "node:crypto";

export const PRIVCHECK_MAX_CHARS = 8000;
export const PRIVCHECK_RATE_LIMIT = 10;
export const PRIVCHECK_RATE_WINDOW_MS = 60_000;

const RULES = [
  {
    type: "secret_key",
    pattern:
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    replacement: "[REDACTED_SECRET]",
  },
  {
    type: "secret_key",
    pattern:
      /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|0x[a-fA-F0-9]{64})\b/g,
    replacement: "[REDACTED_SECRET]",
  },
  {
    type: "secret_key",
    pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
    replacement: "Bearer [REDACTED_SECRET]",
  },
  {
    type: "secret_key",
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    replacement: "[REDACTED_SECRET]",
  },
  {
    type: "secret_key",
    pattern: /\b(?:password|passwd|api[_-]?key|secret|token|passphrase|seed phrase)\s*[:=]\s*\S+/gi,
    replacement: "[REDACTED_SECRET]",
  },
  {
    type: "id_number",
    pattern: /\b(?:\d{4}[ -]){3}\d{4}\b|\b\d{4}[ -]\d{6}[ -]\d{5}\b/g,
    replacement: "[REDACTED_ID]",
  },
  {
    type: "email",
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: "[REDACTED_EMAIL]",
  },
  {
    type: "id_number",
    pattern: /\b(?:\d{16}|\d{3}-\d{2}-\d{4})\b/g,
    replacement: "[REDACTED_ID]",
  },
  {
    type: "phone",
    pattern: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,5}\b/g,
    replacement: "[REDACTED_PHONE]",
  },
  {
    type: "address",
    pattern:
      /\b(?:Jl\.|Jalan|Street|St\.|Ave\.|Avenue|Blvd\.|Road|Rd\.)\s+(?:No\.\s*\d+|[A-Za-z0-9,\s#-]{4,40})(?=[.\n]|$)/gi,
    replacement: "[REDACTED_ADDRESS]",
  },
];

export function redactPii(input) {
  let redactedText = input;
  const redactions = [];
  let totalRedacted = 0;
  for (const rule of RULES) {
    let count = 0;
    redactedText = redactedText.replace(rule.pattern, (match) => {
      // Avoid matching short 4-digit years like "2024" as phone numbers.
      if (rule.type === "phone" && match.replace(/\D/g, "").length < 8) {
        return match;
      }
      count += 1;
      return rule.replacement;
    });
    if (count > 0) {
      redactions.push({ type: rule.type, count });
      totalRedacted += count;
    }
  }
  return { redactedText, redactions, totalRedacted };
}

const ACTION_VERBS = [
  "built", "designed", "launched", "led", "reduced", "increased", "improved",
  "deployed", "automated", "architected", "shipped", "managed", "created",
  "mengembangkan", "membangun", "merancang", "meningkatkan", "mengurangi",
  "memimpin",
];

export function analyzeDocument(redactedText, docType, totalRedacted) {
  const words = redactedText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lower = redactedText.toLowerCase();
  const sectionChecks = [];
  const strengths = [];
  const improvements = [];
  let score = 0;

  if (docType === "resume") {
    const hasMetrics =
      /\b\d+(?:\.\d+)?%|\$\d+|\b\d+\s*(?:users|ms|x|hours|days|projects|k|m)\b/i.test(redactedText);
    const verbHits = ACTION_VERBS.filter((v) => lower.includes(v)).length;
    const hasSkills =
      /\b(skills|keahlian|technologies|stack|typescript|python|react|solidity|sql|aws)\b/i.test(redactedText);
    const hasExperience =
      /\b(experience|pengalaman|work|engineer|developer|manager|intern|project)\b/i.test(redactedText);
    const goodLength = wordCount >= 80 && wordCount <= 900;

    sectionChecks.push({
      name: "Experience & Role Clarity",
      status: hasExperience ? "pass" : "fail",
      detail: hasExperience
        ? "Clear work/project experience section detected."
        : "Add a dedicated Experience or Projects section.",
    });
    if (hasExperience) { score += 25; strengths.push("Clear work or project experience structure."); }
    else improvements.push("Add an Experience or Projects heading with role titles and dates.");

    sectionChecks.push({
      name: "Quantified Impact",
      status: hasMetrics ? "pass" : "warn",
      detail: hasMetrics
        ? "Measurable outcomes (%, latency, users, or revenue) found."
        : "No numbers or percentage outcomes found.",
    });
    if (hasMetrics) { score += 25; strengths.push("Includes measurable numbers/metrics to prove impact."); }
    else improvements.push("Add concrete metrics (e.g., 'Reduced latency by 35%' or 'Served 1,200 users').");

    sectionChecks.push({
      name: "Action-Oriented Language",
      status: verbHits >= 3 ? "pass" : verbHits >= 1 ? "warn" : "fail",
      detail: `${verbHits} strong action verb(s) detected.`,
    });
    if (verbHits >= 3) { score += 20; strengths.push("Uses strong action verbs across bullet points."); }
    else {
      score += verbHits >= 1 ? 10 : 0;
      improvements.push("Start bullet points with strong verbs like Built, Designed, or Reduced.");
    }

    sectionChecks.push({
      name: "Skills & Stack Discoverability",
      status: hasSkills ? "pass" : "warn",
      detail: hasSkills
        ? "Technical or domain skills are scannable."
        : "Skills list is missing or hard for ATS to parse.",
    });
    if (hasSkills) { score += 15; strengths.push("Skills are clearly listed for ATS scanning."); }
    else improvements.push("Add a concise Skills section listing core tools and languages.");

    sectionChecks.push({
      name: "Length & Readability",
      status: goodLength ? "pass" : "warn",
      detail: `${wordCount} words (recommended 80-900 words).`,
    });
    if (goodLength) score += 15;
    else {
      score += 5;
      improvements.push(
        wordCount < 80
          ? "Expand with 2-3 concrete project achievements."
          : "Trim older details to keep the resume concise."
      );
    }
  } else {
    const hasParties = /\b(between|party|parties|client|vendor|provider|pihak)\b/i.test(redactedText);
    const hasPayment = /\b(payment|fee|price|invoice|usd|idr|rp|\$|pembayaran|biaya)\b/i.test(redactedText);
    const hasTimeline =
      /\b(deadline|term|terminate|termination|notice|days|weeks|months|tanggal|jangka)\b/i.test(redactedText);
    const hasLiability =
      /\b(liability|indemnity|confidential|privacy|warranty|ip|intellectual property|kerahasiaan)\b/i.test(redactedText);
    const goodLength = wordCount >= 40;

    sectionChecks.push({
      name: "Parties & Scope",
      status: hasParties ? "pass" : "warn",
      detail: hasParties
        ? "Parties and obligations are referenced."
        : "Explicit party names/roles are missing.",
    });
    if (hasParties) { score += 25; strengths.push("Identifies the parties or roles involved."); }
    else improvements.push("Explicitly state who the agreement or document applies to.");

    sectionChecks.push({
      name: "Financial / Payment Terms",
      status: hasPayment ? "pass" : "warn",
      detail: hasPayment
        ? "Payment, pricing, or fee terms found."
        : "No payment or fee terms detected.",
    });
    if (hasPayment) { score += 25; strengths.push("Contains explicit fee or payment terms."); }
    else improvements.push("Specify payment amounts, currency, and due schedule if applicable.");

    sectionChecks.push({
      name: "Timeline & Termination",
      status: hasTimeline ? "pass" : "fail",
      detail: hasTimeline
        ? "Timeframes or termination conditions present."
        : "Missing duration, deadline, or termination clause.",
    });
    if (hasTimeline) { score += 25; strengths.push("Includes timeline or termination conditions."); }
    else improvements.push("Add clear start/end dates and notice period for cancellation.");

    sectionChecks.push({
      name: "Confidentiality & Liability",
      status: hasLiability ? "pass" : "warn",
      detail: hasLiability
        ? "Confidentiality, IP, or liability language detected."
        : "No confidentiality or liability clause found.",
    });
    if (hasLiability) { score += 15; strengths.push("Addresses confidentiality, IP, or liability."); }
    else improvements.push("Include a confidentiality and liability limitation clause.");

    sectionChecks.push({
      name: "Document Completeness",
      status: goodLength ? "pass" : "warn",
      detail: `${wordCount} words analyzed.`,
    });
    if (goodLength) score += 10;
    else improvements.push("Document is very short; verify no sections were omitted.");
  }

  sectionChecks.push({
    name: "PII Redaction (best-effort)",
    status: "pass",
    detail:
      totalRedacted > 0
        ? `${totalRedacted} sensitive item(s) masked before hashing; raw text is not stored.`
        : "No known PII pattern detected; redaction is best-effort, not a guarantee.",
  });

  const clamped = Math.max(0, Math.min(100, score));
  const grade = clamped >= 85 ? "A" : clamped >= 70 ? "B" : clamped >= 50 ? "C" : "D";
  return { docType, score: clamped, grade, wordCount, strengths, improvements, sectionChecks };
}

// Pure analysis step (no Terminal 3, no storage). Returns [status, body]
// without the terminal3 aggregate; the route adds that separately.
export function analyzePrivCheck(payload) {
  const text = payload && typeof payload.text === "string" ? payload.text : null;
  if (text === null || !text.trim()) {
    return [400, { ok: false, error: "text_required", payments_enabled: false }];
  }
  if (text.length > PRIVCHECK_MAX_CHARS) {
    return [
      413,
      {
        ok: false,
        error: "text_too_long",
        max_chars: PRIVCHECK_MAX_CHARS,
        payments_enabled: false,
      },
    ];
  }
  const docType = payload.docType === "resume" ? "resume" : "document";
  const { redactedText, redactions, totalRedacted } = redactPii(text);
  const analysis = analyzeDocument(redactedText, docType, totalRedacted);
  const auditHash = createHash("sha256").update(redactedText, "utf8").digest("hex");
  return [
    200,
    {
      ok: true,
      product: "AgentPay",
      feature: "PrivCheck supporting demo",
      mode: "agentpay-server-analysis",
      stored: false,
      sent_to_terminal3: false,
      payments_enabled: false,
      redactedText,
      redactions,
      totalRedacted,
      analysis,
      auditHash,
    },
  ];
}

// Best-effort per-instance rate limit (same honesty level as the
// invoice nonce store): 10 analyses/minute/IP on a warm instance.
const rateBuckets = new Map();
const MAX_RATE_BUCKETS = 5000;

export function checkPrivCheckRateLimit(ip, now = Date.now()) {
  const key = typeof ip === "string" && ip ? ip.slice(0, 64) : "unknown";
  const cutoff = now - PRIVCHECK_RATE_WINDOW_MS;
  const hits = (rateBuckets.get(key) || []).filter((t) => t > cutoff);
  if (hits.length >= PRIVCHECK_RATE_LIMIT) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  if (!rateBuckets.has(key) && rateBuckets.size >= MAX_RATE_BUCKETS) {
    rateBuckets.delete(rateBuckets.keys().next().value);
  }
  rateBuckets.set(key, hits);
  return true;
}

export function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0].trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

// Test-only helper so node --test can isolate rate-limit cases.
export function __resetPrivCheckRateLimit() {
  rateBuckets.clear();
}
