import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import postgres from "npm:postgres@3.4.5";
import {
  GMAIL_READONLY_SCOPE,
  getCorsHeaders,
  signOAuthState,
  validateAllowedOrigin,
} from "../_shared/gmailSecurity.ts";

const STATE_TTL_SECONDS = 600; // 10 minutes

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(requestOrigin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const dbUrl = Deno.env.get("SUPABASE_DB_URL");
  const publishableKeysJson = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  const anonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ||
    (publishableKeysJson ? JSON.parse(publishableKeysJson)["default"] : "");

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonResponse(
      { error: "Missing or invalid authorization header." },
      401,
      corsHeaders
    );
  }
  const jwt = authHeader.slice("Bearer ".length).trim();
  if (!jwt) {
    return jsonResponse(
      { error: "Authentication token is required." },
      401,
      corsHeaders
    );
  }

  if (!supabaseUrl || !dbUrl || !anonKey) {
    return jsonResponse(
      { error: "Server authentication environment is incomplete." },
      500,
      corsHeaders
    );
  }

  const supabaseAuth = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } =
    await supabaseAuth.auth.getUser(jwt);

  if (userError || !userData?.user) {
    return jsonResponse(
      { error: "Invalid or expired user session." },
      401,
      corsHeaders
    );
  }

  const googleClientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
  if (!googleClientId) {
    return jsonResponse(
      { error: "Gmail OAuth is not fully configured on the server." },
      500,
      corsHeaders
    );
  }

  let requestedOrigin: string | null = null;
  try {
    const bodyText = await req.text();
    if (bodyText) {
      const parsed = JSON.parse(bodyText);
      if (parsed && typeof parsed.redirectOrigin === "string") {
        requestedOrigin = parsed.redirectOrigin;
      }
    }
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400, corsHeaders);
  }

  const safeOrigin = validateAllowedOrigin(requestedOrigin || requestOrigin);
  if (!safeOrigin) {
    return jsonResponse(
      { error: "Redirect origin is not in the allowed list." },
      400,
      corsHeaders
    );
  }

  const stateId = crypto.randomUUID();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + STATE_TTL_SECONDS;
  const expiresAtIso = new Date(expSeconds * 1000).toISOString();

  const sql = postgres(dbUrl, { max: 1, prepare: false, idle_timeout: 5 });

  try {
    // Prune expired unused states for this user and store new single-use nonce
    await sql`
      DELETE FROM private.gmail_oauth_states
      WHERE user_id = ${userData.user.id}::uuid
        AND (expires_at < now() OR used_at IS NOT NULL)
    `;

    await sql`
      INSERT INTO private.gmail_oauth_states (
        state_id,
        user_id,
        redirect_origin,
        expires_at
      ) VALUES (
        ${stateId}::uuid,
        ${userData.user.id}::uuid,
        ${safeOrigin},
        ${expiresAtIso}::timestamptz
      )
    `;

    const signedState = await signOAuthState({
      sid: stateId,
      uid: userData.user.id,
      ori: safeOrigin,
      iat: nowSeconds,
      exp: expSeconds,
    });

    const callbackUri = `${supabaseUrl}/functions/v1/gmail-oauth-callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", googleClientId);
    authUrl.searchParams.set("redirect_uri", callbackUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", GMAIL_READONLY_SCOPE);
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("include_granted_scopes", "false");
    authUrl.searchParams.set("state", signedState);

    return jsonResponse({ url: authUrl.toString() }, 200, corsHeaders);
  } catch {
    return jsonResponse(
      { error: "Unable to initialize Gmail authorization." },
      500,
      corsHeaders
    );
  } finally {
    await sql.end({ timeout: 2 });
  }
});
