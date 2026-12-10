import {
  type EmailCategory,
  type ExtractedJobEmailResult,
  normalizeCompanyNameForMatch,
  normalizeRoleForMatch,
} from "./jobEmailExtractor.ts";

export interface ExistingApplicationCandidate {
  id: string;
  company: string;
  role: string;
  status: string;
  applied_on: string | null;
  next_step: string | null;
  job_url: string | null;
  location: string | null;
  job_type: string | null;
  company_id: string | null;
  sync_metadata?: Record<string, unknown> | null;
}

export type MatchSource =
  | "thread_id"
  | "company_and_role"
  | "company_id_or_domain_and_role"
  | "company_placeholder_role"
  | "company_single_active";

export interface ApplicationMatchResult {
  application: ExistingApplicationCandidate | null;
  matchedBy: MatchSource | null;
}

export interface SyncAuditEntry {
  at: string;
  messageId: string;
  emailCategory: EmailCategory;
  extractionMethod: string;
  matchedBy: string;
  changedFields: string[];
  skippedProtectedFields: string[];
}

export const STATUS_PROGRESSION: Record<string, number> = {
  Applied: 1,
  Interview: 2,
  Offer: 3,
  Rejected: 4,
  Withdrawn: 4,
};

export function shouldUpgradeApplicationStatus(
  currentStatus: string,
  incomingStatus: string | null,
  emailCategory?: EmailCategory
): boolean {
  if (!incomingStatus || currentStatus === incomingStatus) return false;
  if (emailCategory === "Offer rejected" && currentStatus === "Offer") {
    return incomingStatus === "Withdrawn" || incomingStatus === "Rejected";
  }
  if (currentStatus === "Offer" || currentStatus === "Withdrawn") return false;
  const currentRank = STATUS_PROGRESSION[currentStatus] || 0;
  const incomingRank = STATUS_PROGRESSION[incomingStatus] || 0;
  return incomingRank > currentRank;
}

function getMetadataArray(
  metadata: Record<string, unknown> | null | undefined,
  key: string
): string[] {
  if (!metadata || typeof metadata !== "object") return [];
  const raw = metadata[key];
  return Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
}

export function findBestApplicationMatch(
  candidates: ExistingApplicationCandidate[],
  extracted: ExtractedJobEmailResult,
  context: {
    threadMatchedApplicationId?: string | null;
    resolvedCompanyId?: string | null;
    nonAtsSenderDomain?: string | null;
  } = {}
): ApplicationMatchResult {
  if (!candidates || candidates.length === 0) {
    return { application: null, matchedBy: null };
  }

  const extractedNormRole = normalizeRoleForMatch(extracted.role);
  const extractedNormCompany = normalizeCompanyNameForMatch(extracted.company);
  const nonAtsDomain = context.nonAtsSenderDomain?.toLowerCase() || null;

  // 1. Thread history match (strongest signal for ongoing email conversations)
  if (context.threadMatchedApplicationId) {
    const threadApp = candidates.find(
      (app) => app.id === context.threadMatchedApplicationId
    );
    if (threadApp) {
      const threadAppRole = normalizeRoleForMatch(threadApp.role);
      const conflictsSpecificRole =
        Boolean(extractedNormRole) &&
        Boolean(threadAppRole) &&
        extractedNormRole !== threadAppRole;
      if (!conflictsSpecificRole) {
        return { application: threadApp, matchedBy: "thread_id" };
      }
    }
  }

  const matchesCompanyName = (app: ExistingApplicationCandidate) =>
    Boolean(extractedNormCompany) &&
    normalizeCompanyNameForMatch(app.company) === extractedNormCompany;

  const matchesCompanyIdOrDomain = (app: ExistingApplicationCandidate) => {
    if (
      context.resolvedCompanyId &&
      app.company_id &&
      app.company_id === context.resolvedCompanyId
    ) {
      return true;
    }
    if (nonAtsDomain) {
      const savedDomains = getMetadataArray(app.sync_metadata, "senderDomains").map(
        (d) => d.toLowerCase()
      );
      if (savedDomains.includes(nonAtsDomain)) return true;
    }
    return false;
  };

  // 2. Exact normalized company + exact normalized role (keeps multi-role apps at same company distinct)
  if (extractedNormRole && extractedNormCompany) {
    const exactMatch = candidates.find(
      (app) =>
        matchesCompanyName(app) &&
        normalizeRoleForMatch(app.role) === extractedNormRole
    );
    if (exactMatch) {
      return { application: exactMatch, matchedBy: "company_and_role" };
    }
  }

  // 3. Company ID or corporate sender domain + exact normalized role
  if (extractedNormRole) {
    const domainRoleMatch = candidates.find(
      (app) =>
        matchesCompanyIdOrDomain(app) &&
        normalizeRoleForMatch(app.role) === extractedNormRole
    );
    if (domainRoleMatch) {
      return {
        application: domainRoleMatch,
        matchedBy: "company_id_or_domain_and_role",
      };
    }
  }

  // 4. Placeholder "Role Unspecified" row at the same company
  const sameCompanyApps = candidates.filter(
    (app) => matchesCompanyName(app) || matchesCompanyIdOrDomain(app)
  );

  if (sameCompanyApps.length > 0) {
    const placeholderApp = sameCompanyApps.find(
      (app) => normalizeRoleForMatch(app.role) === ""
    );
    if (placeholderApp) {
      return {
        application: placeholderApp,
        matchedBy: "company_placeholder_role",
      };
    }

    // Only match a roleless follow-up email if there is a single unambiguous app at this company
    if (!extractedNormRole && sameCompanyApps.length === 1) {
      return {
        application: sameCompanyApps[0],
        matchedBy: "company_single_active",
      };
    }
  }

  return { application: null, matchedBy: null };
}

export function buildUpdatedApplicationFields(
  existingApp: ExistingApplicationCandidate,
  extracted: ExtractedJobEmailResult,
  metaContext: {
    messageId: string;
    threadId?: string | null;
    matchedBy: string;
    resolvedCompanyId?: string | null;
    nonAtsSenderDomain?: string | null;
    nowIso?: string;
  }
): {
  updates: {
    role: string;
    status: string;
    applied_on: string | null;
    next_step: string | null;
    job_url: string | null;
    location: string | null;
    job_type: string | null;
    company_id: string | null;
    sync_metadata: Record<string, unknown>;
  };
  auditEntry: SyncAuditEntry;
} {
  const nowIso = metaContext.nowIso || new Date().toISOString();
  const prevMeta =
    existingApp.sync_metadata && typeof existingApp.sync_metadata === "object"
      ? existingApp.sync_metadata
      : {};

  const userEditedFields = new Set(
    getMetadataArray(prevMeta, "userEditedFields")
  );
  const changedFields: string[] = [];
  const skippedProtectedFields: string[] = [];

  // Role
  let nextRole = existingApp.role;
  if (
    extracted.role &&
    normalizeRoleForMatch(existingApp.role) === "" &&
    normalizeRoleForMatch(extracted.role) !== ""
  ) {
    if (userEditedFields.has("role")) {
      skippedProtectedFields.push("role");
    } else {
      nextRole = extracted.role;
      changedFields.push("role");
    }
  }

  // Status
  let nextStatus = existingApp.status;
  if (
    extracted.status &&
    shouldUpgradeApplicationStatus(
      existingApp.status,
      extracted.status,
      extracted.emailCategory
    )
  ) {
    if (userEditedFields.has("status")) {
      skippedProtectedFields.push("status");
    } else {
      nextStatus = extracted.status;
      changedFields.push("status");
    }
  }

  // Applied On
  let nextAppliedOn = existingApp.applied_on;
  if (
    extracted.appliedDate &&
    (!existingApp.applied_on || extracted.appliedDate < existingApp.applied_on)
  ) {
    if (userEditedFields.has("applied_on")) {
      skippedProtectedFields.push("applied_on");
    } else {
      nextAppliedOn = extracted.appliedDate;
      changedFields.push("applied_on");
    }
  }

  // Next step
  let nextStepValue = existingApp.next_step;
  const shouldRefreshNextStep =
    Boolean(extracted.nextStep) &&
    (nextStatus !== existingApp.status ||
      extracted.status === "Interview" ||
      extracted.emailCategory === "Assessment completed" ||
      extracted.emailCategory === "Offer received" ||
      extracted.emailCategory === "Offer accepted" ||
      !existingApp.next_step);

  if (shouldRefreshNextStep && extracted.nextStep !== existingApp.next_step) {
    if (userEditedFields.has("next_step")) {
      skippedProtectedFields.push("next_step");
    } else {
      nextStepValue = extracted.nextStep;
      changedFields.push("next_step");
    }
  }

  // Job URL / Location / Job Type (fill gaps without overwriting existing or user-edited fields)
  let nextJobUrl = existingApp.job_url;
  if (!existingApp.job_url && extracted.jobUrl) {
    if (userEditedFields.has("job_url")) skippedProtectedFields.push("job_url");
    else {
      nextJobUrl = extracted.jobUrl;
      changedFields.push("job_url");
    }
  }

  let nextLocation = existingApp.location;
  if (!existingApp.location && extracted.location) {
    if (userEditedFields.has("location")) skippedProtectedFields.push("location");
    else {
      nextLocation = extracted.location;
      changedFields.push("location");
    }
  }

  let nextJobType = existingApp.job_type;
  if (!existingApp.job_type && extracted.jobType) {
    if (userEditedFields.has("job_type")) skippedProtectedFields.push("job_type");
    else {
      nextJobType = extracted.jobType;
      changedFields.push("job_type");
    }
  }

  const nextCompanyId = existingApp.company_id || metaContext.resolvedCompanyId || null;

  const senderDomains = Array.from(
    new Set([
      ...getMetadataArray(prevMeta, "senderDomains"),
      ...(metaContext.nonAtsSenderDomain ? [metaContext.nonAtsSenderDomain] : []),
    ])
  ).slice(-10);

  const threadIds = Array.from(
    new Set([
      ...getMetadataArray(prevMeta, "threadIds"),
      ...(metaContext.threadId ? [metaContext.threadId] : []),
    ])
  ).slice(-20);

  const auditEntry: SyncAuditEntry = {
    at: nowIso,
    messageId: metaContext.messageId,
    emailCategory: extracted.emailCategory,
    extractionMethod: extracted.extractionMethod,
    matchedBy: metaContext.matchedBy,
    changedFields,
    skippedProtectedFields,
  };

  const prevAuditTrail = Array.isArray(prevMeta.auditTrail)
    ? (prevMeta.auditTrail as SyncAuditEntry[])
    : [];

  const nextSyncMetadata: Record<string, unknown> = {
    ...prevMeta,
    userEditedFields: Array.from(userEditedFields),
    lastAutoUpdatedAt: nowIso,
    lastEmailCategory: extracted.emailCategory,
    extractionMethod: extracted.extractionMethod,
    senderDomains,
    threadIds,
    recruiter: extracted.recruiter || prevMeta.recruiter || null,
    assessment: extracted.assessment || prevMeta.assessment || null,
    offerDetails: extracted.offerDetails || prevMeta.offerDetails || null,
    importantInstructions:
      extracted.importantInstructions.length > 0
        ? extracted.importantInstructions
        : prevMeta.importantInstructions || [],
    auditTrail: [auditEntry, ...prevAuditTrail].slice(0, 20),
  };

  return {
    updates: {
      role: nextRole,
      status: nextStatus,
      applied_on: nextAppliedOn,
      next_step: nextStepValue,
      job_url: nextJobUrl,
      location: nextLocation,
      job_type: nextJobType,
      company_id: nextCompanyId,
      sync_metadata: nextSyncMetadata,
    },
    auditEntry,
  };
}

export function buildNewApplicationSyncMetadata(
  extracted: ExtractedJobEmailResult,
  metaContext: {
    messageId: string;
    threadId?: string | null;
    nonAtsSenderDomain?: string | null;
    nowIso?: string;
  }
): Record<string, unknown> {
  const nowIso = metaContext.nowIso || new Date().toISOString();
  return {
    userEditedFields: [],
    lastAutoUpdatedAt: nowIso,
    lastEmailCategory: extracted.emailCategory,
    extractionMethod: extracted.extractionMethod,
    senderDomains: metaContext.nonAtsSenderDomain
      ? [metaContext.nonAtsSenderDomain]
      : [],
    threadIds: metaContext.threadId ? [metaContext.threadId] : [],
    recruiter: extracted.recruiter || null,
    assessment: extracted.assessment || null,
    offerDetails: extracted.offerDetails || null,
    importantInstructions: extracted.importantInstructions || [],
    auditTrail: [
      {
        at: nowIso,
        messageId: metaContext.messageId,
        emailCategory: extracted.emailCategory,
        extractionMethod: extracted.extractionMethod,
        matchedBy: "new_application",
        changedFields: ["company", "role", "status", "applied_on"],
        skippedProtectedFields: [],
      },
    ],
  };
}
