import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import postgres from "npm:postgres@3.4.5";
import {
  decryptRefreshToken,
  getCorsHeaders,
} from "../_shared/gmailSecurity.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

async function revokeGoogleToken(token: string): Promise<{
  attempted: boolean;
  revoked: boolean;
  alreadyInvalid: boolean;
}> {
  try {
    const body = new URLSearchParams({ token });
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (response.ok) {
      return { attempted: true, revoked: true, alreadyInvalid: false };
    }

    // Google returns HTTP 400 (often invalid_token) when a token was already expired or revoked
    return {
      attempted: true,
      revoked: false,
      alreadyInvalid: response.status === 400,
    };
  } catch {
    return { attempted: true, revoked: false, alreadyInvalid: false };
  }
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

  let requestedAccountId: string | null = null;
  try {
    const bodyText = await req.text();
    if (bodyText) {
      const parsed = JSON.parse(bodyText);
      if (parsed && parsed.emailAccountId !== undefined) {
        if (
          typeof parsed.emailAccountId !== "string" ||
          !UUID_PATTERN.test(parsed.emailAccountId.trim())
        ) {
          return jsonResponse(
            { error: "Invalid emailAccountId format." },
            400,
            corsHeaders
          );
        }
        requestedAccountId = parsed.emailAccountId.trim();
      }
    }
  } catch {
    return jsonResponse(
      { error: "Invalid JSON request body." },
      400,
      corsHeaders
    );
  }

  const authenticatedUserId = userData.user.id;
  const sql = postgres(dbUrl, { max: 1, prepare: false, idle_timeout: 5 });

  try {
    // Verify authenticated ownership before reading tokens or mutating account status
    const accounts = requestedAccountId
      ? await sql`
          SELECT id, email_address, connection_status
          FROM public.connected_email_accounts
          WHERE id = ${requestedAccountId}::uuid
            AND user_id = ${authenticatedUserId}::uuid
            AND provider = 'Gmail'
          LIMIT 1
        `
      : await sql`
          SELECT id, email_address, connection_status
          FROM public.connected_email_accounts
          WHERE user_id = ${authenticatedUserId}::uuid
            AND provider = 'Gmail'
          ORDER BY (connection_status = 'Connected') DESC, updated_at DESC
          LIMIT 1
        `;

    if (accounts.length === 0) {
      return jsonResponse(
        { error: "No matching Gmail account found for this user." },
        404,
        corsHeaders
      );
    }

    const account = accounts[0] as {
      id: string;
      email_address: string;
      connection_status: string;
    };

    const tokenRows = await sql`
      SELECT encrypted_refresh_token
      FROM private.gmail_oauth_tokens
      WHERE email_account_id = ${account.id}::uuid
        AND user_id = ${authenticatedUserId}::uuid
      LIMIT 1
    `;

    let revocationResult = {
      attempted: false,
      revoked: false,
      alreadyInvalid: false,
    };

    if (tokenRows.length > 0) {
      const encryptedToken = tokenRows[0].encrypted_refresh_token as string;
      try {
        const refreshToken = await decryptRefreshToken(encryptedToken);
        if (refreshToken) {
          revocationResult = await revokeGoogleToken(refreshToken);
        }
      } catch {
        // Proceed with deleting local token and marking account Disconnected even if decryption fails
        revocationResult = {
          attempted: false,
          revoked: false,
          alreadyInvalid: true,
        };
      }
    }

    let updatedAccount: Record<string, unknown> | null = null;

    await sql.begin(async (tx) => {
      await tx`
        DELETE FROM private.gmail_oauth_tokens
        WHERE email_account_id = ${account.id}::uuid
          AND user_id = ${authenticatedUserId}::uuid
      `;

      await tx`
        DELETE FROM private.gmail_oauth_states
        WHERE user_id = ${authenticatedUserId}::uuid
      `;

      const updatedRows = await tx`
        UPDATE public.connected_email_accounts
        SET
          connection_status = 'Disconnected',
          sync_status = 'Idle',
          last_error = NULL,
          has_more_pages = false,
          sync_stats = '{}'::jsonb,
          updated_at = now()
        WHERE id = ${account.id}::uuid
          AND user_id = ${authenticatedUserId}::uuid
        RETURNING
          id,
          provider,
          email_address,
          connection_status,
          sync_status,
          last_synced_at,
          last_error,
          has_more_pages,
          sync_stats,
          updated_at
      `;

      if (updatedRows.length > 0) {
        updatedAccount = updatedRows[0] as Record<string, unknown>;
      }
    });

    return jsonResponse(
      {
        disconnected: true,
        account: updatedAccount,
        googleRevocation: revocationResult,
      },
      200,
      corsHeaders
    );
  } catch {
    return jsonResponse(
      { error: "Unable to disconnect Gmail right now." },
      500,
      corsHeaders
    );
  } finally {
    await sql.end({ timeout: 2 });
  }
});
