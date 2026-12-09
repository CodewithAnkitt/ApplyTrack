const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export const GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const normalized = padded + "=".repeat(padLen);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getAllowedOrigins(): string[] {
  const raw = Deno.env.get("APP_ORIGIN") || "http://localhost:5173";
  const parsedOrigins: string[] = [];

  for (const candidate of raw.split(",")) {
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    try {
      const url = new URL(trimmed);
      const isSecureOrLocal =
        url.protocol === "https:" ||
        (url.protocol === "http:" &&
          (url.hostname === "localhost" || url.hostname === "127.0.0.1"));
      if (isSecureOrLocal) {
        parsedOrigins.push(url.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }

  return parsedOrigins.length > 0 ? parsedOrigins : ["http://localhost:5173"];
}

export function validateAllowedOrigin(originCandidate?: string | null): string | null {
  const allowed = getAllowedOrigins();
  if (!originCandidate) return allowed[0];

  try {
    const url = new URL(originCandidate);
    if (allowed.includes(url.origin)) {
      return url.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCorsHeaders(requestOrigin: string | null): Record<string, string> {
  const allowed = getAllowedOrigins();
  const originHeader =
    requestOrigin && allowed.includes(requestOrigin) ? requestOrigin : allowed[0];

  return {
    "Access-Control-Allow-Origin": originHeader,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function decodeAes256Key(rawKey: string): Uint8Array {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) {
      bytes[i] = parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  try {
    const binary = atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (bytes.length === 32) {
      return bytes;
    }
  } catch {
    // Fall through to error
  }

  throw new Error(
    "GMAIL_TOKEN_ENCRYPTION_KEY must be a 256-bit key (64 hex chars or 32-byte base64)."
  );
}

async function getAesKey(usage: KeyUsage[]): Promise<CryptoKey> {
  const raw = Deno.env.get("GMAIL_TOKEN_ENCRYPTION_KEY");
  if (!raw) {
    throw new Error("Missing GMAIL_TOKEN_ENCRYPTION_KEY secret.");
  }
  const keyBytes = decodeAes256Key(raw);
  return crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM", length: 256 },
    false,
    usage
  );
}

export async function encryptRefreshToken(plaintext: string): Promise<string> {
  const key = await getAesKey(["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    textEncoder.encode(plaintext)
  );

  return `v1:${base64UrlEncode(iv)}:${base64UrlEncode(new Uint8Array(encrypted))}`;
}

export async function decryptRefreshToken(payload: string): Promise<string> {
  const parts = payload.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted token format.");
  }

  const key = await getAesKey(["decrypt"]);
  const iv = base64UrlDecode(parts[1]);
  const ciphertext = base64UrlDecode(parts[2]);

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );

  return textDecoder.decode(decrypted);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bytesA = textEncoder.encode(a);
  const bytesB = textEncoder.encode(b);
  const len = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

async function getHmacKey(usage: KeyUsage[]): Promise<CryptoKey> {
  const secret = Deno.env.get("GMAIL_OAUTH_STATE_SECRET");
  if (!secret || secret.trim().length < 32) {
    throw new Error(
      "GMAIL_OAUTH_STATE_SECRET must be set and at least 32 characters."
    );
  }
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret.trim()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage
  );
}

export interface OAuthStatePayload {
  sid: string;
  uid: string;
  ori: string;
  iat: number;
  exp: number;
}

export async function signOAuthState(
  payload: OAuthStatePayload
): Promise<string> {
  const encodedPayload = base64UrlEncode(
    textEncoder.encode(JSON.stringify(payload))
  );
  const key = await getHmacKey(["sign"]);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  return `${encodedPayload}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyOAuthState(
  token: string
): Promise<OAuthStatePayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const key = await getHmacKey(["verify"]);
    const sigBytes = base64UrlDecode(encodedSig);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      textEncoder.encode(encodedPayload)
    );
    if (!valid) return null;

    const decoded = JSON.parse(
      textDecoder.decode(base64UrlDecode(encodedPayload))
    ) as OAuthStatePayload;

    if (
      !decoded ||
      typeof decoded.sid !== "string" ||
      typeof decoded.uid !== "string" ||
      typeof decoded.ori !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(decoded.sid) || !uuidPattern.test(decoded.uid)) {
      return null;
    }

    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    if (!validateAllowedOrigin(decoded.ori)) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}
