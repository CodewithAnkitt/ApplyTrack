export type SyncApplicationStatus =
  | "Applied"
  | "Interview"
  | "Offer"
  | "Rejected";

export type SyncInterviewStatus =
  | "Scheduled"
  | "Cancelled"
  | "Rescheduled";

export interface JobEmailExtractorInput {
  messageId: string;
  threadId?: string | null;
  internalDateMs?: number | null;
  subject: string;
  fromHeader: string;
  snippet?: string;
  plainTextBody?: string;
  htmlBody?: string;
}

export interface ExtractedAssessmentDetails {
  isAssessment: boolean;
  platform: string | null;
  durationMinutes: number | null;
  deadlineDate: string | null;
}

export interface ExtractedInterviewDetails {
  interviewDate: string | null;
  interviewTime: string | null;
  round: string;
  interviewType: "Online" | "Offline";
  status: SyncInterviewStatus;
  location: string | null;
  meetingLink: string | null;
}

export interface ExtractedJobEmailResult {
  isJobEmail: boolean;
  skipReason: string | null;
  confidence: "high" | "medium" | "low";
  company: string | null;
  senderDomain: string | null;
  role: string | null;
  status: SyncApplicationStatus | null;
  emailDate: string;
  nextStep: string | null;
  jobUrl: string | null;
  location: string | null;
  jobType: string | null;
  interview: ExtractedInterviewDetails | null;
  assessment: ExtractedAssessmentDetails | null;
}

const ATS_AND_FREE_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "hire.lever.co",
  "ashbyhq.com",
  "myworkday.com",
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
  "calendly.com",
  "goodtime.io",
  "docusign.net",
  "docusign.com",
  "sendgrid.net",
  "amazonses.com",
  "mailgun.org",
]);

const GENERIC_SENDER_SUFFIXES =
  /\b(?:recruiting|recruitment|talent\s*acquisition|talent|careers|hiring\s*team|hiring|hr|human\s*resources|people\s*team|people\s*ops|jobs|notifications?|no-?reply|noreply|support|team|alerts?)\b/gi;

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

function parseFromHeader(fromHeader: string): {
  displayName: string;
  email: string | null;
  domain: string | null;
} {
  const trimmed = (fromHeader || "").trim();
  const angleMatch = trimmed.match(/^(?:"?([^"<]+)"?\s*)?<([^>\s]+@[^>\s]+)>/);
  let displayName = "";
  let email = "";

  if (angleMatch) {
    displayName = (angleMatch[1] || "").trim();
    email = (angleMatch[2] || "").trim().toLowerCase();
  } else {
    const emailMatch = trimmed.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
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
  if (parts.length >= 3 && parts[parts.length - 1].length === 2 && ["co", "com", "org", "in", "uk"].includes(parts[parts.length - 2])) {
    return parts.slice(-3).join(".");
  }
  return parts.slice(-2).join(".");
}

function cleanCompanyCandidate(raw: string): string | null {
  if (!raw) return null;
  let cleaned = raw
    .replace(/^["'([{]+|["'\])}.,:;!?]+$/g, "")
    .replace(/\s+(?:Inc\.?|LLC|Ltd\.?|Limited|Pvt\.?\s*Ltd\.?|Corp\.?|Corporation)$/i, "")
    .replace(/\b(?:via|through)\s+(?:Greenhouse|Lever|Workday|Ashby|LinkedIn|Indeed|Naukri)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 60) return null;
  if (/^(?:the|your|our|my|this|that|team|hiring|careers?|jobs?|apply|no-?reply|noreply|greenhouse|lever|workday|ashby|linkedin|indeed|hackerrank|codesignal|codility|calendly)$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function extractCompany(
  subject: string,
  body: string,
  fromInfo: { displayName: string; domain: string | null }
): string | null {
  const subjectPatterns = [
    /(?:thank(?:s| you)\s+for\s+applying\s+(?:to|at|with))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|on|regarding|team|!|\||-|–|,|\.|$))/i,
    /(?:your\s+application\s+(?:to|with|at))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|has|was|is|!|\||-|–|,|\.|$))/i,
    /(?:interview\s+(?:invitation\s+)?(?:with|at|from))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|on|team|!|\||-|–|,|\.|$))/i,
    /(?:offer\s+(?:of\s+employment\s+)?from|welcome\s+to)\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s+(?:for|as|team|!|\||-|–|,|\.|$))/i,
    /^([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,40}?)\s*(?:\||:|—|–|-)\s*(?:online\s+assessment|coding\s+assessment|technical\s+assessment|coding\s+challenge|application|interview|assessment|coding|offer|update|thank you|your application)/i,
    /\bat\s+([A-Z][A-Za-z0-9&.'’\-]{1,35}(?:\s+[A-Z][A-Za-z0-9&.'’\-]{1,25})?)\s*(?:$|[!|,.\-–])/i,
  ];

  for (const pattern of subjectPatterns) {
    const match = subject.match(pattern);
    if (match?.[1]) {
      const candidate = cleanCompanyCandidate(match[1]);
      if (candidate) return candidate;
    }
  }

  const bodySnippet = body.slice(0, 2500);
  const bodyPatterns = [
    /(?:thank(?:s| you)\s+for\s+(?:applying\s+to|your\s+interest\s+in))\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s*(?:\.|,|!|\n|\bfor\b|\band\b|\bwe\b))/i,
    /(?:interest\s+in\s+joining|team\s+at|careers\s+at|interview\s+with|opening\s+at|position\s+at|role\s+at)\s+([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,45}?)(?=\s*(?:\.|,|!|\n|\bfor\b|\bas\b|\bby\b|\bon\b))/i,
    /([A-Z0-9][A-Za-z0-9&.'’\-\s]{1,40}?)\s+(?:Talent\s+Acquisition|Recruiting\s+Team|Hiring\s+Team|Careers\s+Team)/,
  ];

  for (const pattern of bodyPatterns) {
    const match = bodySnippet.match(pattern);
    if (match?.[1]) {
      const candidate = cleanCompanyCandidate(match[1]);
      if (candidate) return candidate;
    }
  }

  if (fromInfo.displayName) {
    const strippedName = fromInfo.displayName
      .replace(GENERIC_SENDER_SUFFIXES, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    const candidate = cleanCompanyCandidate(strippedName);
    if (candidate && candidate.split(/\s+/).length <= 4) {
      return candidate;
    }
  }

  const rootDomain = getRootDomain(fromInfo.domain);
  if (rootDomain && !ATS_AND_FREE_DOMAINS.has(rootDomain) && !ATS_AND_FREE_DOMAINS.has(fromInfo.domain || "")) {
    const label = rootDomain.split(".")[0];
    if (label && label.length >= 2) {
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
  }

  return null;
}

function cleanRoleCandidate(raw: string, company: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw
    .replace(/\[[^\]]{2,30}\]/g, " ")
    .replace(/\((?:REQ|ID|JR|R-\d+)[^)]*\)/gi, " ")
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
  if (/^(?:the|this|that|our|your|a|an|role|position|application|interview|assessment|update)$/i.test(cleaned)) {
    return null;
  }
  if (/\b(?:thank you|received|invite|schedule|would like|moving forward)\b/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function extractRole(
  subject: string,
  body: string,
  company: string | null
): string | null {
  const rolePatterns = [
    /(?:application|applied|applying|interview|round|screen|assessment|offer|consideration|role|position|opening|candidacy)\s+(?:for|to)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:role|position|opening|scheduled|on\s+\d|has\s+been|at\s+[A-Z]|with\s+[A-Z]|team|in\s+[A-Z])|\s*(?:\(|\[|!|\||–|-|,|\.|$))/i,
    /\bfor\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)\s+(?:role|position|opening)\b/i,
    /(?:position\s+of|role\s+of)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:at\s+[A-Z]|with\s+[A-Z]|\(|\[|!|\||–|-|,|\.|$))/i,
    /(?:interview|assessment)\s+(?:for|:)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,75}?)(?=\s+(?:role|position|at\s+[A-Z]|\||–|-|,|\.|$))/i,
    /^([A-Z0-9][A-Za-z0-9/+#&.,'\-\s]{2,65}?)\s+(?:at|with)\s+[A-Z0-9][A-Za-z0-9&.'’\-\s]{1,40}(?:\s*(?:\||-|–|$))/i,
  ];

  for (const sourceText of [subject, body.slice(0, 2200)]) {
    for (const pattern of rolePatterns) {
      const match = sourceText.match(pattern);
      if (match?.[1]) {
        const candidate = cleanRoleCandidate(match[1], company);
        if (candidate) return candidate;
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

function extractInterviewDate(text: string, emailDate: string): string | null {
  const emailYear = Number(emailDate.slice(0, 4)) || new Date().getUTCFullYear();
  const sample = text.slice(0, 3500);

  // Focus near interview/assessment/schedule cues first
  const isoMatch = sample.match(
    /(?:date|on|scheduled\s+for|deadline|by|slot|interview)\s*[:\-]?\s*(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/i
  );
  if (isoMatch) {
    return isValidIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Month DD, YYYY or Month DD
  const monthFirstMatch = sample.match(
    /(?:on|date|scheduled(?:\s+for)?|for|by|complete\s+by|deadline)?\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s*)?\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i
  );
  if (monthFirstMatch) {
    const month = MONTHS_MAP[monthFirstMatch[1].toLowerCase()];
    const day = Number(monthFirstMatch[2]);
    const year = monthFirstMatch[3] ? Number(monthFirstMatch[3]) : emailYear;
    const valid = isValidIsoDate(year, month, day);
    if (valid) return valid;
  }

  // DD Month YYYY or DD Month
  const dayFirstMatch = sample.match(
    /(?:on|date|scheduled(?:\s+for)?|for|by|complete\s+by|deadline)?\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s*)?\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:,?\s+(20\d{2}))?\b/i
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
      /(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|webex\.com|chime\.aws|calendly\.com|hackerrank\.com|codesignal\.com|codility\.com|karat\.io)/i.test(
        url
      )
    ) || null
  );
}

function detectAssessment(text: string, interviewDate: string | null): ExtractedAssessmentDetails | null {
  const isAssessment =
    /\b(online assessment|coding assessment|technical assessment|coding challenge|online test|take-home assignment|take home test|hackerrank|codility|codesignal|karat|mettl|shl)\b/i.test(
      text
    );
  if (!isAssessment) return null;

  let platform: string | null = null;
  const platformMatch = text.match(
    /\b(HackerRank|CodeSignal|Codility|Karat|Mettl|Mercor|SHL|CoderPad)\b/i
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

  return {
    isAssessment: true,
    platform,
    durationMinutes,
    deadlineDate: interviewDate,
  };
}

function detectRoundLabel(text: string, isAssessment: boolean): string {
  if (isAssessment) return "Online Assessment";
  if (/\bfinal\s+round\b/i.test(text)) return "Final Round";
  if (/\b(?:phone\s+screen|recruiter\s+(?:call|screen)|introductory\s+call)\b/i.test(text)) {
    return "Phone Screen";
  }
  if (/\b(?:technical\s+(?:round|interview)|coding\s+(?:round|interview)|system\s+design)\b/i.test(text)) {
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

function detectLocationAndType(
  text: string,
  meetingLink: string | null
): { interviewType: "Online" | "Offline"; location: string | null; jobLocation: string | null } {
  const isOnsite =
    !meetingLink &&
    /\b(?:onsite|on-site|in-person|office address|walk-in|venue)\b/i.test(text);

  let jobLocation: string | null = null;
  if (/\bremote\b/i.test(text)) jobLocation = "Remote";
  else if (/\bhybrid\b/i.test(text)) jobLocation = "Hybrid";

  return {
    interviewType: isOnsite ? "Offline" : "Online",
    location: isOnsite ? "Onsite" : meetingLink ? "Virtual" : "Online",
    jobLocation,
  };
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
  const fromInfo = parseFromHeader(input.fromHeader || "");

  const emptySkip = (reason: string): ExtractedJobEmailResult => ({
    isJobEmail: false,
    skipReason: reason,
    confidence: "low",
    company: null,
    senderDomain: fromInfo.domain,
    role: null,
    status: null,
    emailDate,
    nextStep: null,
    jobUrl: null,
    location: null,
    jobType: null,
    interview: null,
    assessment: null,
  });

  if (!combined) {
    return emptySkip("empty_message");
  }

  const hasPersonalApplicationSignal =
    /\b(thank(?:s| you) for applying|application (?:has been )?received|we received your application|application confirmation|your application (?:to|for|at|with)|interview invitation|invite you to an interview|schedule (?:an|your) interview|interview scheduled|phone screen|online assessment|coding challenge|shortlisted|shortlisting update|moved to the next (?:round|stage)|selected for the next (?:round|stage)|pleased to offer|offer of employment|offer letter|not moving forward|regret to inform|pursuing other candidates|other candidates|not selected)\b/i.test(
      combined
    );

  const isJobAlertOrDigest =
    /\b(job alert|jobs you might like|recommended jobs|new jobs (?:in|for|matching)|jobs matching your|daily job|weekly job|career digest|people are hiring|apply to \d+ jobs)\b/i.test(
      combined
    );

  if (isJobAlertOrDigest && !hasPersonalApplicationSignal) {
    return emptySkip("job_alert_or_digest");
  }

  const isAuthOrBillingNoise =
    /\b(verification code|one-?time password|2fa|two-factor|password reset|reset your password|invoice #|payment receipt|your order has|tracking number|security alert)\b/i.test(
      combined
    );

  if (isAuthOrBillingNoise && !hasPersonalApplicationSignal) {
    return emptySkip("account_or_billing_notification");
  }

  let status: SyncApplicationStatus | null = null;
  let interviewStatus: SyncInterviewStatus = "Scheduled";
  let isShortlisted = false;
  let confidence: "high" | "medium" | "low" = "low";

  if (
    /\b(offer of employment|formal offer|offer letter|pleased to offer|delighted to offer|excited to extend an offer|congratulations on your offer|job offer from)\b/i.test(
      combined
    )
  ) {
    status = "Offer";
    confidence = "high";
  } else if (
    /\b(regret to inform|will not be moving forward|not moving forward|not selected for|decided not to proceed|pursuing other candidates|moved forward with other candidates|application was unsuccessful|not be advancing|position has been filled|unfortunately,?\s+(?:we|at this time|after careful review))\b/i.test(
      combined
    )
  ) {
    status = "Rejected";
    confidence = "high";
  } else if (
    /\b(interview invitation|invite you to (?:an |your )?interview|schedule (?:an |your )?interview|interview scheduled|interview confirmation|reschedule(?:d|ing)? (?:your |our )?interview|interview (?:has been )?cancell?ed|phone screen|technical interview|technical round|hr round|hiring manager interview|online assessment|coding assessment|technical assessment|coding challenge|online test|hackerrank|codility|codesignal|karat|shortlisted|shortlisting update|moved to the next (?:round|stage)|selected for the next (?:round|stage)|advanc(?:ed|ing) to the next (?:round|stage))\b/i.test(
      combined
    )
  ) {
    status = "Interview";
    confidence = "high";
    isShortlisted =
      /\b(shortlisted|shortlisting update|moved to the next (?:round|stage)|selected for the next (?:round|stage)|advanc(?:ed|ing) to the next (?:round|stage))\b/i.test(
        combined
      );
    if (
      /\b(interview (?:has been )?cancell?ed|cancel(?:l)?ing (?:your|our) interview)\b/i.test(
        combined
      )
    ) {
      interviewStatus = "Cancelled";
    } else if (
      /\b(reschedul(?:e|ed|ing) (?:your|our) interview|new interview time)\b/i.test(
        combined
      )
    ) {
      interviewStatus = "Rescheduled";
    }
  } else if (
    /\b(thank(?:s| you) for applying|application (?:has been )?received|we received your application|application confirmation|your application (?:to|for|at|with)|thank you for your interest in|successfully applied|submitted your application)\b/i.test(
      combined
    )
  ) {
    status = "Applied";
    confidence = "high";
  } else {
    return emptySkip("not_a_job_lifecycle_email");
  }

  const company = extractCompany(subject, body, fromInfo);
  if (!company) {
    return emptySkip("company_not_detected");
  }

  const extractedRole = extractRole(subject, body, company);
  const role = extractedRole || "Role Unspecified";
  if (!extractedRole) {
    confidence = "medium";
  }

  const urls = extractSafeUrls(body);
  const meetingLink = pickMeetingLink(urls);
  const interviewDate =
    status === "Interview" ? extractInterviewDate(combined, emailDate) : null;
  const interviewTime =
    status === "Interview" && interviewDate
      ? extractInterviewTime(combined)
      : null;

  const assessment =
    status === "Interview" ? detectAssessment(combined, interviewDate) : null;
  const { interviewType, location: interviewLocation, jobLocation } =
    detectLocationAndType(combined, meetingLink);

  let interview: ExtractedInterviewDetails | null = null;
  if (status === "Interview" && interviewDate) {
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

  let jobType: string | null = null;
  if (/\bintern(?:ship)?\b/i.test(combined)) jobType = "Internship";
  else if (/\bfull[\s-]?time\b/i.test(combined)) jobType = "Full-time";
  else if (/\bpart[\s-]?time\b/i.test(combined)) jobType = "Part-time";
  else if (/\bcontract\b/i.test(combined)) jobType = "Contract";

  let nextStep: string | null = null;
  if (status === "Offer") {
    nextStep = "Review offer";
  } else if (status === "Rejected") {
    nextStep = "Application closed";
  } else if (status === "Interview") {
    if (assessment?.isAssessment) {
      nextStep = assessment.deadlineDate
        ? `Complete assessment by ${assessment.deadlineDate}`
        : "Complete online assessment";
    } else if (interview?.interviewDate) {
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
    } else if (isShortlisted) {
      nextStep = "Shortlisted for next round";
    } else {
      nextStep = "Schedule interview";
    }
  } else {
    nextStep = "Awaiting response";
  }

  const jobUrl =
    urls.find((url) =>
      /(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|careers|jobs)/i.test(
        url
      )
    ) || null;

  return {
    isJobEmail: true,
    skipReason: null,
    confidence,
    company,
    senderDomain: fromInfo.domain,
    role,
    status,
    emailDate,
    nextStep,
    jobUrl,
    location: jobLocation,
    jobType,
    interview,
    assessment,
  };
}
