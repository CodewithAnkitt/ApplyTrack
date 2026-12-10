import {
  base64UrlDecode,
  decryptRefreshToken,
} from "./gmailSecurity.ts";
import { stripHtmlToText } from "./jobEmailExtractor.ts";

export const DEFAULT_JOB_GMAIL_QUERY =
  '-in:chats -in:drafts ("thank you for applying" OR "application received" OR "we received your application" OR "application confirmation" OR "your application" OR "interview invitation" OR "schedule an interview" OR "interview" OR "online assessment" OR "coding challenge" OR "online test" OR "assessment" OR "shortlisted" OR "next round" OR "offer letter" OR "pleased to offer" OR "offer of employment" OR "offer accepted" OR "withdrew" OR "withdrawn" OR "regret to inform" OR "not moving forward" OR "other candidates")';

export const RECENT_FALLBACK_GMAIL_QUERY = `${DEFAULT_JOB_GMAIL_QUERY} newer_than:14d`;

export class GmailAuthExpiredError extends Error {
  constructor(
    message = "Gmail authorization expired or was revoked. Please reconnect Gmail."
  ) {
    super(message);
    this.name = "GmailAuthExpiredError";
  }
}

export class GmailHistoryNotFoundError extends Error {
  constructor(message = "Gmail history cursor expired or was not found.") {
    super(message);
    this.name = "GmailHistoryNotFoundError";
  }
}

export class GmailApiRequestError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "GmailApiRequestError";
    this.status = status;
  }
}

async function fetchWithTransientRetry(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status >= 500 && response.status < 600) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return fetch(url, init);
  }
  return response;
}

export interface GmailTokenRefreshResult {
  accessToken: string;
  expiresIn: number | null;
}

export async function exchangeEncryptedRefreshToken(
  encryptedRefreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<GmailTokenRefreshResult> {
  let refreshToken = "";
  try {
    refreshToken = await decryptRefreshToken(encryptedRefreshToken);
  } catch {
    throw new GmailAuthExpiredError(
      "Stored Gmail authorization token could not be verified. Please reconnect Gmail."
    );
  }

  if (!refreshToken) {
    throw new GmailAuthExpiredError(
      "Gmail refresh token is missing. Please reconnect Gmail."
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetchWithTransientRetry(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    }
  );

  let payload: {
    access_token?: string;
    expires_in?: number;
    error?: string;
  } = {};

  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }

  if (!response.ok || !payload.access_token) {
    if (
      payload.error === "invalid_grant" ||
      payload.error === "unauthorized_client" ||
      response.status === 400 ||
      response.status === 401
    ) {
      throw new GmailAuthExpiredError(
        "Gmail authorization expired or was revoked. Please reconnect Gmail."
      );
    }

    throw new GmailApiRequestError(
      "Unable to refresh Gmail authorization right now. Please try again later.",
      502
    );
  }

  return {
    accessToken: payload.access_token,
    expiresIn: typeof payload.expires_in === "number" ? payload.expires_in : null,
  };
}

export async function fetchGmailProfileHistoryId(
  accessToken: string
): Promise<string | null> {
  const response = await fetchWithTransientRetry(
    "https://gmail.googleapis.com/gmail/v1/users/me/profile",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (response.status === 401 || response.status === 403) {
    throw new GmailAuthExpiredError(
      "Gmail authorization expired or was revoked. Please reconnect Gmail."
    );
  }

  if (response.status === 429) {
    throw new GmailApiRequestError(
      "Gmail API rate limit reached. Please pause briefly and try again.",
      429
    );
  }

  if (!response.ok) {
    throw new GmailApiRequestError(
      "Unable to read Gmail mailbox profile right now.",
      502
    );
  }

  const profile = (await response.json()) as { historyId?: string };
  return profile.historyId ? String(profile.historyId) : null;
}

export interface GmailHistoryPage {
  messageIds: string[];
  historyId: string | null;
  nextPageToken: string | null;
}

export async function listGmailHistoryAdded(
  accessToken: string,
  options: {
    startHistoryId: string;
    pageToken?: string | null;
    maxResults?: number;
  }
): Promise<GmailHistoryPage> {
  const maxResults = Math.min(Math.max(options.maxResults ?? 25, 1), 100);
  const url = new URL(
    "https://gmail.googleapis.com/gmail/v1/users/me/history"
  );
  url.searchParams.set("startHistoryId", options.startHistoryId);
  url.searchParams.set("historyTypes", "messageAdded");
  url.searchParams.set("maxResults", String(maxResults));
  if (options.pageToken) {
    url.searchParams.set("pageToken", options.pageToken);
  }

  const response = await fetchWithTransientRetry(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 404) {
    throw new GmailHistoryNotFoundError(
      "Gmail history cursor is no longer retained; recovering with recent inbox scan."
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new GmailAuthExpiredError(
      "Gmail authorization expired or was revoked. Please reconnect Gmail."
    );
  }

  if (response.status === 429) {
    throw new GmailApiRequestError(
      "Gmail API rate limit reached. Incremental sync will retry on the next run.",
      429
    );
  }

  if (!response.ok) {
    throw new GmailApiRequestError(
      "Unable to check incremental Gmail history right now.",
      502
    );
  }

  const json = (await response.json()) as {
    history?: Array<{
      id?: string;
      messagesAdded?: Array<{
        message?: {
          id?: string;
          threadId?: string;
          labelIds?: string[];
        };
      }>;
    }>;
    historyId?: string;
    nextPageToken?: string;
  };

  const uniqueIds: string[] = [];
  const seen = new Set<string>();

  for (const entry of json.history || []) {
    for (const added of entry.messagesAdded || []) {
      const msg = added.message;
      const msgId = msg?.id;
      if (!msgId || seen.has(msgId)) continue;

      const labels = msg?.labelIds || [];
      if (
        labels.includes("TRASH") ||
        labels.includes("SPAM") ||
        labels.includes("DRAFT")
      ) {
        continue;
      }

      seen.add(msgId);
      uniqueIds.push(msgId);
    }
  }

  return {
    messageIds: uniqueIds,
    historyId: json.historyId ? String(json.historyId) : null,
    nextPageToken: json.nextPageToken || null,
  };
}

export interface GmailMessageListItem {
  id: string;
  threadId?: string;
}

export interface GmailMessageListPage {
  messages: GmailMessageListItem[];
  nextPageToken: string | null;
  resultSizeEstimate: number;
}

export async function listJobGmailMessages(
  accessToken: string,
  options: {
    maxResults?: number;
    pageToken?: string | null;
    query?: string;
  } = {}
): Promise<GmailMessageListPage> {
  const maxResults = Math.min(Math.max(options.maxResults ?? 10, 1), 20);
  const url = new URL(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages"
  );
  url.searchParams.set("maxResults", String(maxResults));
  url.searchParams.set("q", options.query || DEFAULT_JOB_GMAIL_QUERY);
  url.searchParams.set("includeSpamTrash", "false");
  if (options.pageToken) {
    url.searchParams.set("pageToken", options.pageToken);
  }

  const response = await fetchWithTransientRetry(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401) {
    throw new GmailAuthExpiredError(
      "Gmail authorization expired or was revoked. Please reconnect Gmail."
    );
  }

  if (response.status === 403) {
    throw new GmailAuthExpiredError(
      "Gmail read-only permission is missing or was revoked. Please reconnect Gmail."
    );
  }

  if (response.status === 429) {
    throw new GmailApiRequestError(
      "Gmail API rate limit reached. Please wait a minute and click Resume Sync.",
      429
    );
  }

  if (!response.ok) {
    throw new GmailApiRequestError(
      "Unable to fetch messages from Gmail right now. Please try again.",
      502
    );
  }

  const json = (await response.json()) as {
    messages?: GmailMessageListItem[];
    nextPageToken?: string;
    resultSizeEstimate?: number;
  };

  return {
    messages: Array.isArray(json.messages) ? json.messages : [],
    nextPageToken: json.nextPageToken || null,
    resultSizeEstimate: Number(json.resultSizeEstimate || 0),
  };
}

interface GmailMimePart {
  mimeType?: string;
  filename?: string;
  headers?: Array<{ name?: string; value?: string }>;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailMimePart[];
}

export interface ParsedGmailMessage {
  id: string;
  threadId: string | null;
  historyId: string | null;
  internalDateMs: number | null;
  subject: string;
  fromHeader: string;
  replyToHeader?: string;
  snippet: string;
  plainTextBody: string;
  htmlBody: string;
}

const MAX_BODY_CHARS = 16000;
const textDecoder = new TextDecoder("utf-8", { fatal: false });

function decodeGmailBase64Url(encoded: string): string {
  try {
    const bytes = base64UrlDecode(encoded);
    return textDecoder.decode(bytes).slice(0, MAX_BODY_CHARS);
  } catch {
    return "";
  }
}

function collectBodyParts(
  part: GmailMimePart | undefined,
  acc: { plain: string; html: string }
) {
  if (!part) return;
  if (acc.plain.length >= MAX_BODY_CHARS && acc.html.length >= MAX_BODY_CHARS) {
    return;
  }

  // Strictly ignore attachments to uphold attachment-free privacy & performance bounds
  if (part.filename || part.body?.attachmentId) {
    return;
  }

  const mimeType = (part.mimeType || "").toLowerCase();
  if (part.body?.data) {
    if (mimeType === "text/plain" && acc.plain.length < MAX_BODY_CHARS) {
      acc.plain += `\n${decodeGmailBase64Url(part.body.data)}`;
    } else if (mimeType === "text/html" && acc.html.length < MAX_BODY_CHARS) {
      acc.html += `\n${decodeGmailBase64Url(part.body.data)}`;
    }
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      collectBodyParts(child, acc);
    }
  }
}

export async function fetchGmailMessageDetails(
  accessToken: string,
  messageId: string
): Promise<ParsedGmailMessage> {
  const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
    messageId
  )}?format=full`;

  const response = await fetchWithTransientRetry(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new GmailAuthExpiredError(
      "Gmail authorization expired or was revoked. Please reconnect Gmail."
    );
  }

  if (response.status === 429) {
    throw new GmailApiRequestError(
      "Gmail API rate limit reached. Please pause briefly and click Resume Sync.",
      429
    );
  }

  if (!response.ok) {
    throw new GmailApiRequestError(
      "Failed to read message metadata from Gmail.",
      502
    );
  }

  const raw = (await response.json()) as {
    id: string;
    threadId?: string;
    historyId?: string;
    internalDate?: string;
    snippet?: string;
    payload?: GmailMimePart;
  };

  const headers = raw.payload?.headers || [];
  const findHeader = (name: string): string => {
    const found = headers.find(
      (h) => (h.name || "").toLowerCase() === name.toLowerCase()
    );
    return found?.value || "";
  };

  const bodyAcc = { plain: "", html: "" };
  collectBodyParts(raw.payload, bodyAcc);

  const plainTextBody =
    bodyAcc.plain.trim() || stripHtmlToText(bodyAcc.html).trim();

  return {
    id: raw.id,
    threadId: raw.threadId || null,
    historyId: raw.historyId || null,
    internalDateMs: raw.internalDate ? Number(raw.internalDate) : null,
    subject: findHeader("Subject") || "(No subject)",
    fromHeader: findHeader("From"),
    replyToHeader: findHeader("Reply-To") || undefined,
    snippet: raw.snippet || "",
    plainTextBody: plainTextBody.slice(0, MAX_BODY_CHARS),
    htmlBody: "",
  };
}
