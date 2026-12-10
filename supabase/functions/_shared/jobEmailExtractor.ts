export type SyncApplicationStatus =
  | "Applied"
  | "Interview"
  | "Offer"
  | "Rejected"
  | "Withdrawn";

export type SyncInterviewStatus =
  | "Scheduled"
  | "Cancelled"
  | "Rescheduled"
  | "Completed";

export const EMAIL_CATEGORIES = [
  "Application confirmation",
  "Application received",
  "Shortlisted",
  "Interview invitation",
  "Interview rescheduled",
  "Assessment invitation",
  "Assessment completed",
  "Offer received",
  "Offer accepted",
  "Offer rejected",
  "Application rejected",
  "Application withdrawn",
  "Other job-related email",
  "Not job-related",
] as const;

export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

export interface JobEmailExtractorInput {
  messageId: string;
  threadId?: string | null;
  internalDateMs?: number | null;
  subject: string;
  fromHeader: string;
  replyToHeader?: string;
  snippet?: string;
  plainTextBody?: string;
  htmlBody?: string;
}

export interface ExtractedAssessmentDetails {
  isAssessment: boolean;
  platform: string | null;
  durationMinutes: number | null;
  deadlineDate: string | null;
  completed: boolean;
}

export interface ExtractedInterviewDetails {
  interviewDate: string | null;
  interviewTime: string | null;
  round: string | null;
  interviewType: "Online" | "Offline" | null;
  status: SyncInterviewStatus;
  location: string | null;
  meetingLink: string | null;
}

export interface ExtractedRecruiterDetails {
  name: string | null;
  email: string | null;
  phone: string | null;
}

export interface ExtractedOfferDetails {
  compensation: string | null;
  startDate: string | null;
  employmentType: string | null;
  responseDeadline: string | null;
  summary: string | null;
}

export interface ExtractedJobEmailResult {
  isJobEmail: boolean;
  emailCategory: EmailCategory;
  skipReason: string | null;
  confidence: "high" | "medium" | "low";
  extractionMethod: "rule-based-nlp" | "local-ai";
  aiMetadata: {
    provider: string;
    fallbackReason: string | null;
  };
  company: string | null;
  senderDomain: string | null;
  role: string | null;
  status: SyncApplicationStatus | null;
  emailDate: string;
  appliedDate: string | null;
  nextStep: string | null;
  jobUrl: string | null;
  location: string | null;
  jobType: string | null;
  interview: ExtractedInterviewDetails | null;
  assessment: ExtractedAssessmentDetails | null;
  recruiter: ExtractedRecruiterDetails | null;
  offerDetails: ExtractedOfferDetails | null;
  importantInstructions: string[];
}

export interface LocalAiOptions {
  localAiEndpoint?: string | null;
  localAiModel?: string | null;
  timeoutMs?: number;
}

const ATS_AND_FREE_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "hire.lever.co",
  "ashbyhq.com",
  "myworkday.com",
  "myworkdayjobs.com",
  "workday.com",
  "icims.com",
  "smartrecruiters.com",
  "jobvite.com",
  "bamboohr.com",
  "recruitee.com",
  "teamtailor.com",
  "applytojob.com",
  "jazzhr.com",
  "workablemail.com",
  "workable.com",
  "breezy.hr",
  "rippling.com",
  "dover.com",
  "gem.com",
  "linkedin.com",
  "indeed.com",
  "indeedemail.com",
  "naukri.com",
  "wellfound.com",
  "angel.co",
  "instahyre.com",
  "internshala.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "hackerrank.com",
  "hackerrankforwork.com",
  "codility.com",
  "codesignal.com",
  "karat.com",
  "mettl.com",
  "coderpad.io",
  "calendly.com",
  "goodtime.io",
  "docusign.net",
  "docusign.com",
  "sendgrid.net",
  "amazonses.com",
  "mailgun.org",
]);

const KNOWN_PLATFORM_AND_GENERIC_NAMES =
  /^(?:the|a|an|your|our|my|this|that|team|hiring|hiring team|talent|talent acquisition|talent team|careers?|jobs?|apply|no-?reply|noreply|do-?not-?reply|notifications?|mailer-daemon|support|recruiting|recruitment|hr|human resources|people ops|people team|greenhouse|lever|workday|ashby|ashbyhq|smartrecruiters|icims|jobvite|bamboohr|recruitee|workable|rippling|linkedin|indeed|naukri|wellfound|glassdoor|hackerrank|codesignal|codility|karat|mettl|shl|coderpad|calendly|goodtime|docusign|google|gmail|outlook|yahoo)$/i;

const GENERIC_SENDER_SUFFIXES =
  /\b(?:recruiting|recruitment|talent\s*acquisition|talent\s*team|talent|careers|hiring\s*team|hiring|hr|human\s*resources|people\s*team|people\s*ops|jobs|notifications?|no-?reply|noreply|do-?not-?reply|support|team|alerts?|via\s+(?:greenhouse|lever|workday|ashby|smartrecruiters|icims|workable|linkedin|indeed))\b/gi;

const MONTHS_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function stripHtmlToText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toIsoDateFromMs(ms?: number | null): string {
  const date =
    typeof ms === "number" && Number.isFinite(ms) && ms > 0
      ? new Date(ms)
      : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

function parseEmailAddressHeader(headerValue: string): {
  displayName: string;
  email: string | null;
  domain: string | null;
} {
  const trimmed = (headerValue || "").trim();
  const angleMatch = trimmed.match(/^(?:"?([^"<]+)"?\s*)?<([^>\s]+@[^>\s]+)>/);
  let displayName = "";
  let email = "";

  if (angleMatch) {
    displayName = (angleMatch[1] || "").trim();
    email = (angleMatch[2] || "").trim().toLowerCase();
  } else {
    const emailMatch = trimmed.match(
      /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/
    );
    email = emailMatch ? emailMatch[1].toLowerCase() : "";
    displayName = trimmed.replace(email, "").replace(/["<>]/g, "").trim();
  }

  const domain = email.includes("@") ? email.split("@")[1] : null;
  return { displayName, email: email || null, domain };
}

function getRootDomain(domain: string | null): string | null {
  if (!domain) return null;
  const parts = domain.toLowerCase().split(".").filter(Boolean);
  if (parts.length < 2) return domain.toLowerCase();
  if (
    parts.length >= 3 &&
    parts[parts.length - 1].length === 2 &&
    ["co", "com", "org", "in", "uk"].includes(parts[parts.length - 2])
  ) {
    return parts.slice(-3).join(".");
  }
  return parts.slice(-2).join(".");
}

function isAutomatedEmailAddress(email: string | null): boolean {
  if (!email) return true;
  const localPart = email.split("@")[0]?.toLowerCase() || "";
  return /^(?:no-?reply|noreply|do-?not-?reply|donotreply|notifications?|mailer-daemon|bounces?|system|jobs-noreply|alerts?)$/i.test(
    localPart
  );
}

export function normalizeCompanyNameForMatch(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/\b(?:inc\.?|llc|ltd\.?|limited|pvt\.?\s*ltd\.?|corp\.?|corporation|technologies|technology|labs)\b/gi, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

export function normalizeRoleForMatch(value: string | null | undefined): string {
  if (!value) return "";
  const cleaned = value
    .toLowerCase()
    .replace(/\[[^\]]{1,30}\]/g, " ")
    .replace(/\([^)]{1,30}\)/g, " ")
    .replace(/[^a-z0-9+#/\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned === "role unspecified") return "";
  return cleaned;
}

function cleanCompanyCandidate(raw: string): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^["'([{]+|["'\])}.,:;!?]+$/g, "")
    .replace(
      /\s+(?:Inc\.?|LLC|Ltd\.?|Limited|Pvt\.?\s*Ltd\.?|Corp\.?|Corporation)$/i,
      ""
    )
    .replace(
      /\b(?:via|through)\s+(?:Greenhouse|Lever|Workday|Ashby|SmartRecruiters|LinkedIn|Indeed|Naukri)\b/gi,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 60) return null;
  if (KNOWN_PLATFORM_AND_GENERIC_NAMES.test(cleaned)) {
    return null;
  }
  if (/^(?:the|your|our|we|you|this|that)\b/i.test(cleaned) && cleaned.split(/\s+/).length > 3) {
    return null;
  }
  return cleaned;
}

function extractCompany(
  subject: string,
  body: string,
  fromInfo: { displayName: string; domain: string | null },
  allowGoogleAsEmployer = false
): string | null {
  const tryCandidate = (raw: string | undefined): string | null => {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (allowGoogleAsEmployer && /^google$/i.test(trimmed)) {
      return "Google";
    }
    return cleanCompanyCandidate(trimmed);
  };

  // Explicit parenthetical sender e.g. "Jane Doe (Acme Corp)" or "Acme Corp (via Greenhouse)"
  if (fromInfo.displayName) {
    const viaMatch = fromInfo.displayName.match(
      /^(.+?)\s+(?:via|through)\s+(?:Greenhouse|Lever|Workday|Ashby|SmartRecruiters|Workable)$/i
    );
    if (viaMatch?.[1]) {
      const cleanedVia = tryCandidate(
        viaMatch[1].replace(GENERIC_SENDER_SUFFIXES, " ").trim()
      );
      if (cleanedVia) return cleanedVia;
    }

    const parenMatch = fromInfo.displayName.match(/\(([^()]{2,45})\)/);
    if (parenMatch?.[1] && !/\bvia\b/i.test(parenMatch[1])) {
      const cleanedParen = tryCandidate(parenMatch[1]);
      if (cleanedParen) return cleanedParen;
    }
  }

  const subjectPatterns = [
    /(?:thank(?:s|\s+you)\s+for\s+applying\s+(?:to|at|with))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|on|regarding|team|!|\||-|–|,|\.|$))/i,
    /(?:your\s+(?:job\s+)?application\s+(?:to|with|at))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|has|was|is|!|\||-|–|,|\.|$))/i,
    /(?:interview\s+(?:invitation\s+)?(?:with|at|from)|assessment\s+(?:with|at|from))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|on|team|!|\||-|–|,|\.|$))/i,
    /(?:offer\s+(?:of\s+employment\s+)?(?:from|at)|welcome\s+to|(?:confirmation\s+of\s+)?withdrawal\s+from)\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|team|!|\||-|–|,|\.|$))/i,
    /^([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,40}?)\s*(?:\||:|—|–|-)\s*(?:online\s+assessment|coding\s+assessment|technical\s+assessment|coding\s+challenge|application|interview|assessment|coding|offer|update|thank you|your application|shortlisted)/i,
    /\bat\s+([A-Z][A-Za-z0-9&.'’\-]{1,35}(?:\s+[A-Z][A-Za-z0-9&.'’\-]{1,25})?)\s*(?:$|[!|,.\-–])/,
    /\s-\s([A-Z][A-Za-z0-9&.'’\-]{1,35}(?:\s+[A-Z][A-Za-z0-9&.'’\-]{1,20})?)$/,
  ];

  for (const pattern of subjectPatterns) {
    const match = subject.match(pattern);
    const candidate = tryCandidate(match?.[1]);
    if (candidate) return candidate;
  }

  const bodySnippet = body.slice(0, 2800);
  const bodyPatterns = [
    /(?:company|organization|employer)\s*[:\-]\s*([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s*(?:\n|\||,|;|$))/i,
    /(?:thank(?:s|\s+you)\s+for\s+(?:applying\s+(?:to|at|with)|your\s+interest\s+in))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s*(?:\.|,|!|\n|\bfor\b|\band\b|\bwe\b))/i,
    /(?:interest\s+in\s+joining|team\s+at|careers\s+at|interview\s+with|opening\s+at|position\s+at|role\s+at|employ(?:ment)?\s+(?:at|with))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s*(?:\.|,|!|\n|\bfor\b|\bas\b|\bby\b|\bon\b))/i,
    /([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,40}?)\s+(?:Talent\s+Acquisition|Recruiting\s+Team|Hiring\s+Team|Careers\s+Team|People\s+Team)/,
  ];

  for (const pattern of bodyPatterns) {
    const match = bodySnippet.match(pattern);
    const candidate = tryCandidate(match?.[1]);
    if (candidate) return candidate;
  }

  // Corporate sender domain beats ambiguous person display names if clearly non-ATS
  const rootDomain = getRootDomain(fromInfo.domain);
  const isCorpDomain =
    rootDomain &&
    !ATS_AND_FREE_DOMAINS.has(rootDomain) &&
    !ATS_AND_FREE_DOMAINS.has(fromInfo.domain || "");

  if (fromInfo.displayName) {
    const strippedName = fromInfo.displayName
      .replace(GENERIC_SENDER_SUFFIXES, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    const candidate = tryCandidate(strippedName);
    // Avoid treating a personal full name ("Sarah Connor") as company when corporate domain exists
    const looksLikePersonName =
      /^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(strippedName) && Boolean(isCorpDomain);
    if (candidate && candidate.split(/\s+/).length <= 4 && !looksLikePersonName) {
      return candidate;
    }
  }

  if (isCorpDomain && rootDomain) {
    const label = rootDomain.split(".")[0];
    if (label && label.length >= 2) {
      if (label.toLowerCase() === "google" && !allowGoogleAsEmployer) {
        return null;
      }
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
  }

  return null;
}

function cleanRoleCandidate(raw: string, company: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw
    .replace(/\[[^\]]{1,30}\]/g, " ")
    .replace(/\((?:REQ|ID|JR|R-\d+)[^)]*\)/gi, " ")
    .replace(
      /^(?:re:|fwd?:|shortlisting\s+update|application\s+confirmation|application\s+received|interview\s+invitation|coding\s+assessment|online\s+assessment|assessment|update|confirmation\s+of\s+withdrawal|formal\s+offer(?:\s+of\s+employment)?)\s*(?::|for|on|from|to)?\s+/i,
      ""
    )
    .replace(/\b(?:position|role|opening|opportunity|job|requisition)\b$/i, "")
    .replace(/^[\s\-–:|"']+|[\s\-–:|"'.,!?]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (company) {
    const escapedCompany = company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    cleaned = cleaned
      .replace(new RegExp(`\\s+(?:at|with)\\s+${escapedCompany}$`, "i"), "")
      .replace(new RegExp(`^${escapedCompany}\\s+(?:for|as|at|with)\\s+`, "i"), "")
      .replace(new RegExp(`^${escapedCompany}\\s*(?:-|–|\\||:)\\s*`, "i"), "")
      .trim();
    if (cleaned.toLowerCase() === company.toLowerCase()) {
      return null;
    }
  }

  if (!cleaned || cleaned.length < 3 || cleaned.length > 90) return null;
  if (
    /^(?:the|this|that|our|your|a|an|role|position|application|interview|interview invitation|application confirmation|application received|assessment|coding assessment|online assessment|update|candidate|consideration|offer|offer letter)$/i.test(
      cleaned
    )
  ) {
    return null;
  }
  if (
    /\b(?:thank you|received|invite|schedule|would like|moving forward|shortlisted|pleased to|invitation|confirmation|completing|submitted|reviewing|following up|regarding)\b/i.test(
      cleaned
    ) ||
    /^(?:completing|taking|applying|attending|submitting|scheduling|updating|following)\b/i.test(
      cleaned
    )
  ) {
    return null;
  }
  return cleaned;
}

function extractRole(
  subject: string,
  body: string,
  company: string | null
): string | null {
  const labeledBodyPatterns = [
    /(?:^|\n)\s*(?:job\s*title|position|role)\s*[:\-]\s*([^\n|]{3,80})/im,
  ];
  for (const pattern of labeledBodyPatterns) {
    const match = body.slice(0, 2600).match(pattern);
    if (match?.[1]) {
      const candidate = cleanRoleCandidate(match[1], company);
      if (candidate) return candidate;
    }
  }

  const strictRolePatterns = [
    /(?:application|applied|applying|interview|round|screen|assessment|offer|offer\s+letter|consideration|shortlisted|shortlisting\s+update|withdrew\s+from|withdrawn\s+from|withdrawal\s+from|role|position|opening|candidacy)\s+(?:for|to|as|from)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:role|position|opening|scheduled|on\s+\d|has\s+been|at\s+[A-Z]|with\s+[A-Z]|team|in\s+[A-Z])|\s*(?:\(|\[|!|\||–|-|,|\.|$))/i,
    /\bfor\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)\s+(?:role|position|opening)\b/i,
    /(?:position\s+of|role\s+of|title\s+of)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:at\s+[A-Z]|with\s+[A-Z]|\(|\[|!|\||–|-|,|\.|$))/i,
    /(?:interview|assessment|application\s+received|application\s+confirmation)\s*(?:for|:)\s*(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:role|position|at\s+[A-Z]|with\s+[A-Z]|\||–|-|,|\.|$))/i,
  ];

  const fallbackRolePatterns = [
    /\bfor\s+(?:the\s+)?([A-Z][A-Za-z0-9/+#&.,'\- ]{2,65})$/,
    /^([A-Z0-9][A-Za-z0-9/+#&.,'\- ]{2,65}?)\s+(?:at|with)\s+[A-Z0-9][A-Za-z0-9&.'’\- ]{1,40}(?:\s*(?:\||-|–|$))/i,
  ];

  const sources = [subject, body.slice(0, 2600)];
  for (const patternGroup of [strictRolePatterns, fallbackRolePatterns]) {
    for (const sourceText of sources) {
      for (const pattern of patternGroup) {
        const match = sourceText.match(pattern);
        if (match?.[1]) {
          const candidate = cleanRoleCandidate(match[1], company);
          if (candidate) return candidate;
        }
      }
    }
  }

  return null;
}

function isValidIsoDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function extractDateByRegexContext(
  text: string,
  emailYear: number
): string | null {
  const sample = text.slice(0, 3500);

  const isoMatch = sample.match(
    /(?:date|on|scheduled\s+for|deadline|due\s+by|complete\s+by|expires?\s+on|by|slot|interview|start\s+date|respond\s+by|accept\s+by|applied\s+on|submitted\s+on)\s*[:\-]?\s*(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/i
  );
  if (isoMatch) {
    return isValidIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const monthFirstMatch = sample.match(
    /(?:on|date|scheduled(?:\s+for)?|for|by|due\s+by|complete\s+by|deadline|start\s+date|respond\s+by|accept\s+by|expires?\s+on|applied\s+on|submitted\s+on)?\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s*)?\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i
  );
  if (monthFirstMatch) {
    const month = MONTHS_MAP[monthFirstMatch[1].toLowerCase()];
    const day = Number(monthFirstMatch[2]);
    const year = monthFirstMatch[3] ? Number(monthFirstMatch[3]) : emailYear;
    const valid = isValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  const dayFirstMatch = sample.match(
    /(?:on|date|scheduled(?:\s+for)?|for|by|due\s+by|complete\s+by|deadline|start\s+date|respond\s+by|accept\s+by|expires?\s+on|applied\s+on|submitted\s+on)?\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s*)?\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:,?\s+(20\d{2}))?\b/i
  );
  if (dayFirstMatch) {
    const day = Number(dayFirstMatch[1]);
    const month = MONTHS_MAP[dayFirstMatch[2].toLowerCase()];
    const year = dayFirstMatch[3] ? Number(dayFirstMatch[3]) : emailYear;
    const valid = isValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  return null;
}

function extractInterviewDate(text: string, emailDate: string): string | null {
  const emailYear = Number(emailDate.slice(0, 4)) || new Date().getUTCFullYear();
  return extractDateByRegexContext(text, emailYear);
}

function extractLabeledDate(
  text: string,
  labelRegex: RegExp,
  emailYear: number
): string | null {
  const match = text.match(labelRegex);
  if (!match) return null;
  return extractDateByRegexContext(match[0], emailYear);
}

function extractInterviewTime(text: string): string | null {
  const sample = text.slice(0, 3500);
  const amPmMatch = sample.match(/\b(1[0-2]|0?[1-9]):([0-5]\d)\s*(AM|PM)\b/i);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const minute = amPmMatch[2];
    const meridiem = amPmMatch[3].toUpperCase();
    if (meridiem === "PM" && hour !== 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    return `${String(hour).padStart(2, "0")}:${minute}`;
  }

  const time24Match = sample.match(
    /(?:at|time|from)\s*[:\-]?\s*([01]?\d|2[0-3]):([0-5]\d)(?:\s*(?:hrs?|IST|UTC|EST|PST|GMT))?\b/i
  );
  if (time24Match) {
    return `${String(Number(time24Match[1])).padStart(2, "0")}:${time24Match[2]}`;
  }

  return null;
}

function extractSafeUrls(text: string): string[] {
  const matches = text.match(/https:\/\/[^\s<>)"']+/gi) || [];
  const valid: string[] = [];
  for (const candidate of matches) {
    try {
      const cleaned = candidate.replace(/[.,;!?]+$/, "");
      const parsed = new URL(cleaned);
      if (parsed.protocol === "https:") {
        valid.push(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return valid;
}

function pickMeetingLink(urls: string[]): string | null {
  return (
    urls.find((url) =>
      /(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|webex\.com|chime\.aws|calendly\.com|hackerrank\.com|codesignal\.com|codility\.com|karat\.io|coderpad\.io)/i.test(
        url
      )
    ) || null
  );
}

function extractAssessmentDetails(
  text: string,
  emailYear: number,
  completed: boolean
): ExtractedAssessmentDetails | null {
  const isAssessment =
    completed ||
    /\b(online assessment|coding assessment|technical assessment|coding challenge|online test|take-home (?:assignment|project|test)|hackerrank|codility|codesignal|karat|mettl|shl|coderpad)\b/i.test(
      text
    );
  if (!isAssessment) return null;

  let platform: string | null = null;
  const platformMatch = text.match(
    /\b(HackerRank|CodeSignal|Codility|Karat|Mettl|Mercor|SHL|CoderPad|TestGorilla)\b/i
  );
  if (platformMatch) {
    platform = platformMatch[1];
  }

  let durationMinutes: number | null = null;
  const durationMatch = text.match(/\b(\d{2,3})\s*(?:minute|min|mins)\b/i);
  if (durationMatch) {
    const mins = Number(durationMatch[1]);
    if (mins >= 10 && mins <= 480) {
      durationMinutes = mins;
    }
  }

  const deadlineDate = completed
    ? null
    : extractLabeledDate(
        text,
        /(?:complete\s+by|due\s+by|deadline|submit\s+by|expires?\s+on|valid\s+until)\s*[:\-]?\s*[^\n.]{4,45}/i,
        emailYear
      ) || extractInterviewDate(text, `${emailYear}-01-01`);

  return {
    isAssessment: true,
    platform,
    durationMinutes,
    deadlineDate,
    completed,
  };
}

function detectRoundLabel(text: string, isAssessment: boolean): string {
  if (isAssessment) return "Online Assessment";
  if (/\bfinal\s+round\b/i.test(text)) return "Final Round";
  if (
    /\b(?:phone\s+screen|recruiter\s+(?:call|screen)|introductory\s+call)\b/i.test(
      text
    )
  ) {
    return "Phone Screen";
  }
  if (
    /\b(?:technical\s+(?:round|interview|screen)|coding\s+(?:round|interview)|system\s+design)\b/i.test(
      text
    )
  ) {
    return "Technical Round";
  }
  if (/\b(?:hr\s+(?:round|interview)|culture\s+fit|behavioral)\b/i.test(text)) {
    return "HR Round";
  }
  if (/\bhiring\s+manager\b/i.test(text)) return "Hiring Manager Round";
  const roundNumMatch = text.match(/\bround\s*([1-5])\b/i);
  if (roundNumMatch) return `Round ${roundNumMatch[1]}`;
  return "Round 1";
}

function extractJobLocation(text: string): string | null {
  const sample = text.slice(0, 3000);
  const labeledMatch = sample.match(
    /(?:^|\n)\s*(?:job\s*location|work\s*location|location|office)\s*[:\-]\s*([^\n|]{2,65})/im
  );
  if (labeledMatch?.[1]) {
    const candidate = labeledMatch[1]
      .replace(/\s{2,}/g, " ")
      .replace(/[.,;]+$/, "")
      .trim();
    if (
      candidate.length >= 2 &&
      candidate.length <= 65 &&
      !/^https?:/i.test(candidate)
    ) {
      return candidate;
    }
  }

  const basedInMatch = sample.match(
    /\b(?:based\s+in|located\s+in)\s+([A-Z][A-Za-z\s,]{2,40}?)(?=\s*(?:\.|\n|\(|with\b|for\b|and\b|$))/
  );
  if (basedInMatch?.[1]) {
    return basedInMatch[1].trim();
  }

  if (/\bremote\b/i.test(sample)) return "Remote";
  if (/\bhybrid\b/i.test(sample)) return "Hybrid";
  if (/\b(?:onsite|on-site|in-person)\b/i.test(sample)) return "Onsite";
  return null;
}

function detectInterviewLocationAndType(
  text: string,
  meetingLink: string | null
): { interviewType: "Online" | "Offline"; location: string | null } {
  const isOnsite =
    !meetingLink &&
    /\b(?:onsite|on-site|in-person|office\s+address|walk-in|venue)\b/i.test(text);

  if (isOnsite) {
    const addressMatch = text.match(
      /(?:venue|office\s+address|location|address)\s*[:\-]\s*([^\n]{4,80})/i
    );
    return {
      interviewType: "Offline",
      location: addressMatch?.[1]?.trim() || "Onsite",
    };
  }

  return {
    interviewType: "Online",
    location: meetingLink ? "Virtual" : "Online",
  };
}

function extractRecruiter(
  fromInfo: { displayName: string; email: string | null },
  replyToInfo: { displayName: string; email: string | null },
  body: string
): ExtractedRecruiterDetails | null {
  let name: string | null = null;
  let email: string | null = null;
  let phone: string | null = null;

  // Prefer human replyTo or non-noreply From email
  if (replyToInfo.email && !isAutomatedEmailAddress(replyToInfo.email)) {
    email = replyToInfo.email;
  } else if (fromInfo.email && !isAutomatedEmailAddress(fromInfo.email)) {
    email = fromInfo.email;
  }

  // Look in body for recruiter email if header was no-reply
  if (!email) {
    const bodyEmailMatches = body.match(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
    );
    if (bodyEmailMatches) {
      const candidate = bodyEmailMatches.find(
        (addr) => !isAutomatedEmailAddress(addr)
      );
      if (candidate) email = candidate.toLowerCase();
    }
  }

  // Sign-off signature in body: e.g. "Best regards,\nPriya Sharma\nSenior Technical Recruiter"
  const sigMatch = body.match(
    /(?:best\s+regards|warm\s+regards|kind\s+regards|regards|sincerely|thanks|cheers)[,!]?[ \t]*\n+[ \t]*([A-Z][a-z]{1,20}(?:[ \t]+[A-Z][a-z'.-]{1,20}){1,2})(?:[ \t]*\n+[ \t]*([^\n]{0,60}))?/i
  );
  if (sigMatch?.[1]) {
    const candidateName = sigMatch[1].trim();
    if (
      !KNOWN_PLATFORM_AND_GENERIC_NAMES.test(candidateName) &&
      !/\b(?:team|careers|recruiting|talent|support|hr)\b/i.test(candidateName)
    ) {
      name = candidateName;
    }
  }

  // "Recruiter: ..." label or "Sarah Connor via Greenhouse"
  if (!name) {
    const labeledRecruiter = body.match(
      /(?:recruiter|hiring\s+contact|point\s+of\s+contact|interviewer)\s*[:\-][ \t]*([A-Z][a-z]{1,20}(?:[ \t]+[A-Z][a-z'.-]{1,20}){1,2})/i
    );
    if (labeledRecruiter?.[1]) {
      name = labeledRecruiter[1].trim();
    }
  }

  if (!name && fromInfo.displayName) {
    const cleanDisplay = fromInfo.displayName
      .replace(/\s+(?:via|through)\s+.+$/i, "")
      .replace(/\s*\([^)]+\)\s*/g, "")
      .trim();
    if (
      /^[A-Z][a-z]{1,20}\s+[A-Z][a-z'.-]{1,20}$/.test(cleanDisplay) &&
      !KNOWN_PLATFORM_AND_GENERIC_NAMES.test(cleanDisplay) &&
      !/\b(?:recruiting|recruitment|talent|careers|hiring|hr|team|alerts|notifications|support|jobs|staffing|group|labs|inc|corp|llc)\b/i.test(
        cleanDisplay
      )
    ) {
      name = cleanDisplay;
    }
  }

  const phoneMatch = body.match(
    /(?:phone|tel|mobile|cell|call\s+(?:me\s+)?at|contact\s*(?:no|number)?)\s*[:\-]?\s*(\+?\d[\d\s\-().]{7,18}\d)/i
  );
  if (phoneMatch?.[1]) {
    phone = phoneMatch[1].replace(/\s{2,}/g, " ").trim();
  }

  if (!name && !email && !phone) return null;
  return { name, email, phone };
}

function extractOfferDetails(
  text: string,
  emailYear: number,
  category: EmailCategory
): ExtractedOfferDetails | null {
  if (
    category !== "Offer received" &&
    category !== "Offer accepted" &&
    category !== "Offer rejected"
  ) {
    return null;
  }

  const compMatch = text.match(
    /(?:base\s+salary|salary|compensation|ctc|package|stipend|hourly\s+rate|total\s+compensation)\s*[:\-]?\s*((?:USD|INR|EUR|GBP|\$|₹|€|£)\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:k|lpa|lakhs?|crore|per\s+annum|\/\s*(?:yr|year|month|mo|hr|hour)|annually|monthly))?|(?:[\d,.]+\s*(?:LPA|USD|INR)))/i
  );
  const compensation = compMatch?.[1]?.trim() || null;

  const startDate = extractLabeledDate(
    text,
    /(?:start\s+date|joining\s+date|commence\s+on|effective)\s*[:\-]?\s*[^\n.]{4,45}/i,
    emailYear
  );
  const responseDeadline = extractLabeledDate(
    text,
    /(?:respond\s+by|accept\s+by|offer\s+expires?\s+on|valid\s+until|decision\s+by)\s*[:\-]?\s*[^\n.]{4,45}/i,
    emailYear
  );

  let employmentType: string | null = null;
  if (/\bfull[\s-]?time\b/i.test(text)) employmentType = "Full-time";
  else if (/\bintern(?:ship)?\b/i.test(text)) employmentType = "Internship";
  else if (/\bcontract\b/i.test(text)) employmentType = "Contract";
  else if (/\bpart[\s-]?time\b/i.test(text)) employmentType = "Part-time";

  const summaryParts: string[] = [];
  if (compensation) summaryParts.push(`Compensation: ${compensation}`);
  if (startDate) summaryParts.push(`Start: ${startDate}`);
  if (responseDeadline) summaryParts.push(`Respond by: ${responseDeadline}`);

  return {
    compensation,
    startDate,
    employmentType,
    responseDeadline,
    summary: summaryParts.length > 0 ? summaryParts.join(" • ") : null,
  };
}

function extractImportantInstructions(body: string): string[] {
  const lines = body
    .split(/\n+/)
    .map((line) => line.replace(/^[\s•\-*]+/, "").trim())
    .filter((line) => line.length >= 16 && line.length <= 220);

  const instructionCue =
    /\b(please\s+(?:bring|complete|confirm|reply|submit|join|test|review|note|sign|upload|ensure)|make\s+sure|deadline|must\s+be\s+completed|required\s+(?:to|documents)|do\s+not\s+share|camera\s+and\s+microphone|government\s+(?:id|photo))\b/i;

  const selected: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    if (!instructionCue.test(line)) continue;
    const normalized = line.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    selected.push(line);
    if (selected.length >= 4) break;
  }

  return selected;
}

export function extractJobEmailData(
  input: JobEmailExtractorInput
): ExtractedJobEmailResult {
  const subject = (input.subject || "").trim();
  const body = (
    input.plainTextBody ||
    stripHtmlToText(input.htmlBody || "") ||
    input.snippet ||
    ""
  ).trim();
  const combined = `${subject}\n${body}`.trim();
  const emailDate = toIsoDateFromMs(input.internalDateMs);
  const emailYear = Number(emailDate.slice(0, 4)) || new Date().getUTCFullYear();
  const fromInfo = parseEmailAddressHeader(input.fromHeader || "");
  const replyToInfo = parseEmailAddressHeader(input.replyToHeader || "");

  const buildNonJobResult = (
    reason: string,
    emailCategory: EmailCategory = "Not job-related"
  ): ExtractedJobEmailResult => ({
    isJobEmail: false,
    emailCategory,
    skipReason: reason,
    confidence: "low",
    extractionMethod: "rule-based-nlp",
    aiMetadata: {
      provider: "deterministic-rule-nlp",
      fallbackReason: null,
    },
    company: null,
    senderDomain: fromInfo.domain,
    role: null,
    status: null,
    emailDate,
    appliedDate: null,
    nextStep: null,
    jobUrl: null,
    location: null,
    jobType: null,
    interview: null,
    assessment: null,
    recruiter: null,
    offerDetails: null,
    importantInstructions: [],
  });

  if (!combined) {
    return buildNonJobResult("empty_message");
  }

  const hasPersonalApplicationSignal =
    /\b(thank(?:s|\s+you)\s+for\s+applying|application\s+(?:has\s+been\s+)?received|we\s+(?:have\s+)?received\s+your\s+application|application\s+confirmation|your\s+(?:job\s+)?application\s+(?:to|for|at|with)|interview\s+invitation|invite\s+you\s+to\s+(?:an|your|the)?\s*interview|schedule\s+(?:an|your)\s+interview|interview\s+(?:is\s+)?scheduled|reschedul(?:e|ed|ing)\s+(?:your|our|the)?\s*interview|phone\s+screen|online\s+assessment|coding\s+assessment|coding\s+challenge|shortlisted|shortlisting\s+update|moved\s+to\s+the\s+next\s+(?:round|stage)|selected\s+for\s+the\s+next\s+(?:round|stage)|pleased\s+to\s+offer|offer\s+of\s+employment|offer\s+letter|offer\s+accepted|declin(?:e|ed|ing)\s+(?:the|our)?\s*offer|withdr[ae]w(?:n|ing)?\s+(?:your|my|the)?\s*application|not\s+moving\s+forward|regret\s+to\s+inform|pursuing\s+other\s+candidates|not\s+selected)\b/i.test(
      combined
    );

  const isJobAlertOrDigest =
    /\b(job\s+alert|jobs\s+you\s+might\s+like|recommended\s+jobs|new\s+jobs\s+(?:in|for|matching)|jobs\s+matching\s+your|daily\s+job|weekly\s+job|career\s+digest|people\s+are\s+hiring|apply\s+to\s+\d+\s+jobs|top\s+picks\s+for\s+you)\b/i.test(
      combined
    );

  if (isJobAlertOrDigest && !hasPersonalApplicationSignal) {
    return buildNonJobResult("job_alert_or_digest");
  }

  const isAuthOrBillingNoise =
    /\b(verification\s+code|one-?time\s+password|otp\b|2fa|two-factor|password\s+reset|reset\s+your\s+password|invoice\s*#|payment\s+receipt|your\s+order\s+has|tracking\s+number|security\s+alert|bank\s+statement)\b/i.test(
      combined
    );

  if (isAuthOrBillingNoise && !hasPersonalApplicationSignal) {
    return buildNonJobResult("account_or_billing_notification");
  }

  let emailCategory: EmailCategory = "Not job-related";
  let status: SyncApplicationStatus | null = null;
  let interviewStatus: SyncInterviewStatus = "Scheduled";
  let confidence: "high" | "medium" | "low" = "low";
  let assessmentCompleted = false;

  if (
    /\b(offer\s+(?:has\s+been\s+)?accepted|accept(?:ed|ing)\s+(?:the|your|our)?\s*(?:job\s+)?offer|pleased\s+that\s+you\s+accepted|signed\s+offer\s+letter\s+received|confirmed\s+your\s+acceptance|welcome\s+aboard[!.]?)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Offer accepted";
    status = "Offer";
    confidence = "high";
  } else if (
    /\b(declin(?:e|ed|ing)\s+(?:the|our|your)?\s*(?:job\s+)?offer|offer\s+(?:was\s+|has\s+been\s+)?(?:declined|rejected|withdrawn|rescinded)|rejected\s+the\s+offer|decided\s+not\s+to\s+accept\s+(?:the|our)?\s*offer)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Offer rejected";
    status = /\b(?:rescinded|revoked|withdrawn\s+by\s+(?:us|the\s+company))\b/i.test(
      combined
    )
      ? "Rejected"
      : "Withdrawn";
    confidence = "high";
  } else if (
    /\b(offer\s+of\s+employment|formal\s+offer|offer\s+letter|pleased\s+to\s+offer|delighted\s+to\s+offer|excited\s+to\s+extend\s+(?:an\s+)?offer|extending\s+you\s+an\s+offer|would\s+like\s+to\s+offer\s+you\s+the|congratulations\s+on\s+your\s+offer|job\s+offer\s+from)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Offer received";
    status = "Offer";
    confidence = "high";
  } else if (
    /\b(withdr[ae]w(?:n|ing)?\s+(?:your|my|the)?\s*application|application\s+(?:has\s+been\s+)?withdrawn|confirmation\s+of\s+(?:your\s+)?withdrawal|withdrawn\s+from\s+consideration|removed\s+from\s+consideration\s+at\s+your\s+request)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Application withdrawn";
    status = "Withdrawn";
    confidence = "high";
  } else if (
    /\b(regret\s+to\s+inform|will\s+not\s+be\s+moving\s+forward|not\s+moving\s+forward|not\s+selected\s+for|decided\s+not\s+to\s+proceed|pursuing\s+other\s+candidates|moved\s+forward\s+with\s+other\s+candidates|other\s+candidates\s+whose|application\s+(?:was|has\s+been)\s+unsuccessful|not\s+be\s+advancing|position\s+has\s+been\s+filled|closed\s+this\s+requisition|unable\s+to\s+offer\s+you|unfortunately,?\s+(?:we|at\s+this\s+time|after\s+careful\s+review))\b/i.test(
      combined
    )
  ) {
    emailCategory = "Application rejected";
    status = "Rejected";
    confidence = "high";
  } else if (
    /\b(reschedul(?:e|ed|ing)\s+(?:your|our|the)?\s*interview|interview\s+(?:has\s+been\s+|was\s+)?rescheduled|new\s+interview\s+(?:date|time|slot|schedule)|updated\s+interview\s+(?:time|schedule|invite)|moved\s+(?:your|our)\s+interview\s+to|interview\s+(?:has\s+been\s+)?cancell?ed|cancel(?:l)?ing\s+(?:your|our)\s+interview)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Interview rescheduled";
    status = "Interview";
    confidence = "high";
    if (
      /\b(interview\s+(?:has\s+been\s+)?cancell?ed|cancel(?:l)?ing\s+(?:your|our)\s+interview)\b/i.test(
        combined
      )
    ) {
      interviewStatus = "Cancelled";
    } else {
      interviewStatus = "Rescheduled";
    }
  } else if (
    /\b(thank(?:s|\s+you)\s+for\s+completing\s+(?:your|the|our)?\s*(?:online\s+|coding\s+|technical\s+)?(?:assessment|test|challenge|assignment)|assessment\s+(?:has\s+been\s+)?(?:completed|submitted|received)|you\s+(?:have\s+)?completed\s+(?:the|your)\s+(?:hackerrank|codility|codesignal|karat|mettl|shl|coding|online|technical)\s+(?:assessment|test|challenge)|submission\s+(?:for|of)\s+(?:your|the)\s+(?:assessment|coding\s+challenge|assignment)\s+(?:has\s+been\s+)?received|we\s+received\s+your\s+(?:assessment|coding\s+test|take-home))\b/i.test(
      combined
    )
  ) {
    emailCategory = "Assessment completed";
    status = "Interview";
    confidence = "high";
    assessmentCompleted = true;
  } else if (
    /\b(online\s+assessment|coding\s+assessment|technical\s+assessment|coding\s+challenge|online\s+test|take-home\s+(?:assignment|project|test)|hackerrank|codility|codesignal|karat|mettl|shl|coderpad|invitation\s+to\s+(?:complete|take)\s+(?:an?|the)\s+(?:assessment|test|challenge))\b/i.test(
      combined
    )
  ) {
    emailCategory = "Assessment invitation";
    status = "Interview";
    confidence = "high";
  } else if (
    /\b(interview\s+invitation|invite\s+you\s+to\s+(?:an|your|the)?\s*interview|schedule\s+(?:an|your|a)\s+interview|interview\s+(?:is\s+)?scheduled|interview\s+confirmation|phone\s+screen|technical\s+(?:interview|round|screen)|hr\s+(?:round|interview)|hiring\s+manager\s+(?:interview|call)|final\s+round\s+interview|panel\s+interview)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Interview invitation";
    status = "Interview";
    confidence = "high";
  } else if (
    /\b(shortlisted|shortlisting\s+update|you(?:'ve|\s+have)\s+been\s+shortlisted|moved\s+to\s+the\s+next\s+(?:round|stage)|selected\s+for\s+the\s+next\s+(?:round|stage)|advanc(?:ed|ing)\s+to\s+the\s+next\s+(?:round|stage)|pleased\s+to\s+advance\s+your\s+application)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Shortlisted";
    status = "Interview";
    confidence = "high";
  } else if (
    /\b(application\s+confirmation|confirm(?:ing|ation)\s+(?:that\s+)?(?:we\s+received\s+)?your\s+application|successfully\s+(?:applied|submitted\s+your\s+application)|your\s+application\s+(?:to|for|at|with)\s+[^.\n]{1,65}\s+(?:is|was)\s+submitted)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Application confirmation";
    status = "Applied";
    confidence = "high";
  } else if (
    /\b(following\s+up\s+on\s+your\s+application|regarding\s+your\s+(?:application|candidacy)|status\s+of\s+your\s+application|background\s+check|reference\s+check|pre-employment|right\s+to\s+work|work\s+authorization|compensation\s+expectations|salary\s+expectations|availability\s+for\s+(?:a|the)\s+(?:call|chat|role))\b/i.test(
      combined
    )
  ) {
    emailCategory = "Other job-related email";
    status = null;
    confidence = "medium";
  } else if (
    /\b(thank(?:s|\s+you)\s+for\s+applying|thank(?:s|\s+you)\s+for\s+your\s+interest\s+in|application\s+(?:has\s+been\s+)?received|we\s+(?:have\s+)?received\s+your\s+application|your\s+application\s+(?:to|for|at)\s+[^.\n]{1,65}\s+(?:has\s+been\s+received|is\s+under\s+review))\b/i.test(
      combined
    )
  ) {
    emailCategory = "Application received";
    status = "Applied";
    confidence = "high";
  } else if (
    /\b(talent\s+acquisition|recruiting\s+team|hiring\s+manager|job\s+application)\b/i.test(
      combined
    )
  ) {
    emailCategory = "Other job-related email";
    status = null;
    confidence = "medium";
  } else {
    return buildNonJobResult("not_a_job_lifecycle_email", "Not job-related");
  }

  const allowGoogleEmployer =
    /\b(?:applying\s+(?:to|at)\s+google|application\s+(?:to|at|with)\s+google|interview\s+(?:with|at)\s+google|offer\s+from\s+google|careers\s+at\s+google|google\s+(?:recruiting|talent|hiring))\b/i.test(
      combined
    );

  const company = extractCompany(subject, body, fromInfo, allowGoogleEmployer);
  if (!company && emailCategory !== "Other job-related email") {
    confidence = "low";
  }

  const role = extractRole(subject, body, company);
  if (!role && confidence === "high") {
    confidence = "medium";
  }

  const urls = extractSafeUrls(body);
  const meetingLink = pickMeetingLink(urls);

  const explicitAppliedDate = extractLabeledDate(
    combined,
    /(?:applied\s+on|date\s+applied|submitted\s+on|application\s+date)\s*[:\-]?\s*[^\n.]{4,45}/i,
    emailYear
  );
  const appliedDate =
    explicitAppliedDate ||
    (emailCategory === "Application confirmation" ||
    emailCategory === "Application received"
      ? emailDate
      : null);

  const assessment =
    emailCategory === "Assessment invitation" ||
    emailCategory === "Assessment completed" ||
    (status === "Interview" &&
      /\b(online assessment|coding assessment|technical assessment|coding challenge|online test|hackerrank|codility|codesignal|karat|mettl|shl|coderpad)\b/i.test(
        combined
      ))
      ? extractAssessmentDetails(combined, emailYear, assessmentCompleted)
      : null;

  let interview: ExtractedInterviewDetails | null = null;
  if (
    emailCategory === "Interview invitation" ||
    emailCategory === "Interview rescheduled" ||
    (emailCategory === "Assessment invitation" && assessment?.deadlineDate)
  ) {
    const interviewDate =
      emailCategory === "Assessment invitation"
        ? assessment?.deadlineDate || null
        : extractInterviewDate(combined, emailDate);
    const interviewTime =
      interviewDate && emailCategory !== "Assessment invitation"
        ? extractInterviewTime(combined)
        : null;
    const { interviewType, location: interviewLocation } =
      detectInterviewLocationAndType(combined, meetingLink);

    if (interviewDate || emailCategory === "Interview rescheduled") {
      interview = {
        interviewDate,
        interviewTime,
        round: detectRoundLabel(combined, Boolean(assessment?.isAssessment)),
        interviewType,
        status: interviewStatus,
        location: interviewLocation,
        meetingLink,
      };
    }
  }

  const recruiter = extractRecruiter(fromInfo, replyToInfo, body);
  const offerDetails = extractOfferDetails(combined, emailYear, emailCategory);
  const importantInstructions = extractImportantInstructions(body);
  const jobLocation = extractJobLocation(combined);

  let jobType: string | null = null;
  if (/\bintern(?:ship)?\b/i.test(combined)) jobType = "Internship";
  else if (/\bfull[\s-]?time\b/i.test(combined)) jobType = "Full-time";
  else if (/\bpart[\s-]?time\b/i.test(combined)) jobType = "Part-time";
  else if (/\bcontract\b/i.test(combined)) jobType = "Contract";

  let nextStep: string | null = null;
  if (emailCategory === "Offer accepted") {
    nextStep = offerDetails?.startDate
      ? `Offer accepted (starts ${offerDetails.startDate})`
      : "Offer accepted — prepare onboarding";
  } else if (emailCategory === "Offer rejected") {
    nextStep =
      status === "Rejected" ? "Offer rescinded / closed" : "Offer declined";
  } else if (emailCategory === "Offer received") {
    nextStep = offerDetails?.responseDeadline
      ? `Review offer by ${offerDetails.responseDeadline}`
      : "Review offer";
  } else if (emailCategory === "Application withdrawn") {
    nextStep = "Application withdrawn";
  } else if (emailCategory === "Application rejected") {
    nextStep = "Application closed";
  } else if (emailCategory === "Assessment completed") {
    nextStep = "Assessment completed — awaiting review";
  } else if (emailCategory === "Assessment invitation") {
    nextStep = assessment?.deadlineDate
      ? `Complete assessment by ${assessment.deadlineDate}`
      : "Complete online assessment";
  } else if (
    emailCategory === "Interview invitation" ||
    emailCategory === "Interview rescheduled"
  ) {
    if (interview?.interviewDate) {
      nextStep =
        interview.status === "Cancelled"
          ? `Interview cancelled (${interview.interviewDate})`
          : interview.status === "Rescheduled"
          ? `Interview rescheduled: ${interview.interviewDate}${
              interview.interviewTime ? ` ${interview.interviewTime}` : ""
            }`
          : `Interview: ${interview.interviewDate}${
              interview.interviewTime ? ` ${interview.interviewTime}` : ""
            }`;
    } else {
      nextStep =
        emailCategory === "Interview rescheduled"
          ? "Check updated interview schedule"
          : "Schedule interview";
    }
  } else if (emailCategory === "Shortlisted") {
    nextStep = "Shortlisted for next round";
  } else if (
    emailCategory === "Application confirmation" ||
    emailCategory === "Application received"
  ) {
    nextStep = "Awaiting response";
  } else if (emailCategory === "Other job-related email") {
    nextStep = importantInstructions[0]
      ? importantInstructions[0].slice(0, 100)
      : "Review recruiter message";
  }

  const jobUrl =
    urls.find((url) =>
      /(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|careers|jobs)/i.test(
        url
      )
    ) || null;

  return {
    isJobEmail: true,
    emailCategory,
    skipReason: !company ? "company_not_detected" : null,
    confidence,
    extractionMethod: "rule-based-nlp",
    aiMetadata: {
      provider: "deterministic-rule-nlp",
      fallbackReason: null,
    },
    company,
    senderDomain: fromInfo.domain,
    role,
    status,
    emailDate,
    appliedDate,
    nextStep,
    jobUrl,
    location: jobLocation,
    jobType,
    interview,
    assessment,
    recruiter,
    offerDetails,
    importantInstructions,
  };
}

function isAllowedLocalAiEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      const host = parsed.hostname.toLowerCase();
      return (
        host === "localhost" ||
        host === "127.0.0.1" ||
        host === "::1" ||
        host === "[::1]" ||
        host.endsWith(".local")
      );
    }
    return false;
  } catch {
    return false;
  }
}

function categoryToDefaultStatus(
  category: EmailCategory
): SyncApplicationStatus | null {
  switch (category) {
    case "Application confirmation":
    case "Application received":
      return "Applied";
    case "Shortlisted":
    case "Interview invitation":
    case "Interview rescheduled":
    case "Assessment invitation":
    case "Assessment completed":
      return "Interview";
    case "Offer received":
    case "Offer accepted":
      return "Offer";
    case "Offer rejected":
      return "Withdrawn";
    case "Application rejected":
      return "Rejected";
    case "Application withdrawn":
      return "Withdrawn";
    default:
      return null;
  }
}

/**
 * Modular extraction orchestrator:
 * - Default zero-cost mode runs deterministic local NLP rules synchronously inside the Edge Function.
 * - If a self-hosted localhost/private `LOCAL_AI_ENDPOINT` (e.g., local Ollama / OpenAI-compatible JSON server)
 *   is explicitly configured by the user, attempts bounded JSON enrichment and merges validated fields,
 *   automatically falling back to rule-based extraction on timeout, error, or invalid schema.
 */
export async function classifyAndExtractJobEmail(
  input: JobEmailExtractorInput,
  options: LocalAiOptions = {}
): Promise<ExtractedJobEmailResult> {
  const baseline = extractJobEmailData(input);
  const endpoint = (options.localAiEndpoint || "").trim();

  if (!endpoint) {
    return baseline;
  }

  if (!isAllowedLocalAiEndpoint(endpoint)) {
    return {
      ...baseline,
      aiMetadata: {
        provider: "deterministic-rule-nlp",
        fallbackReason: "blocked_non_local_ai_endpoint",
      },
    };
  }

  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 2500, 500), 8000);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const bodyText = (
      input.plainTextBody ||
      stripHtmlToText(input.htmlBody || "") ||
      input.snippet ||
      ""
    ).slice(0, 2800);

    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: options.localAiModel || "llama3.2",
        stream: false,
        format: "json",
        prompt: [
          "Extract job application email JSON strictly with keys:",
          "emailCategory (one of the 14 standard categories), company, role, location, appliedDate, interviewDate, interviewTime, interviewRound, assessmentPlatform, assessmentDeadline, recruiterName, recruiterEmail, recruiterPhone, offerCompensation, offerStartDate, importantInstructions.",
          "Return null for any missing field. Never invent data.",
          `Subject: ${input.subject}`,
          `From: ${input.fromHeader}`,
          `Body:\n${bodyText}`,
        ].join("\n"),
      }),
    });

    if (!response.ok) {
      return {
        ...baseline,
        aiMetadata: {
          provider: "deterministic-rule-nlp",
          fallbackReason: `local_ai_http_${response.status}`,
        },
      };
    }

    const rawJson = (await response.json()) as Record<string, unknown>;
    const candidatePayload =
      typeof rawJson.response === "string"
        ? (JSON.parse(rawJson.response) as Record<string, unknown>)
        : rawJson;

    const validCategory = EMAIL_CATEGORIES.includes(
      candidatePayload.emailCategory as EmailCategory
    )
      ? (candidatePayload.emailCategory as EmailCategory)
      : baseline.emailCategory;

    const safeStr = (val: unknown, max = 120): string | null =>
      typeof val === "string" && val.trim() ? val.trim().slice(0, max) : null;

    const mergedCompany = baseline.company || cleanCompanyCandidate(safeStr(candidatePayload.company) || "");
    const mergedRole =
      baseline.role ||
      cleanRoleCandidate(safeStr(candidatePayload.role) || "", mergedCompany);

    const isJob = validCategory !== "Not job-related";
    const mergedStatus =
      baseline.status || categoryToDefaultStatus(validCategory);

    return {
      ...baseline,
      isJobEmail: isJob,
      emailCategory: validCategory,
      extractionMethod: "local-ai",
      aiMetadata: {
        provider: options.localAiModel || "local-ai-endpoint",
        fallbackReason: null,
      },
      company: mergedCompany,
      role: mergedRole,
      location: baseline.location || safeStr(candidatePayload.location, 80),
      status: isJob ? mergedStatus : null,
      skipReason:
        isJob && mergedCompany
          ? null
          : !isJob
          ? "not_job_related_local_ai"
          : "company_not_detected",
    };
  } catch (err) {
    return {
      ...baseline,
      aiMetadata: {
        provider: "deterministic-rule-nlp",
        fallbackReason:
          err instanceof Error && err.name === "AbortError"
            ? "local_ai_timeout"
            : "local_ai_unreachable",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
