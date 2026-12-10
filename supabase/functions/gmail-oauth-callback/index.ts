import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import {
  GMAIL_READONLY_SCOPE,
  encryptRefreshToken,
  validateAllowedOrigin,
  verifyOAuthState,
} from "../_shared/gmailSecurity.ts";

function redirectWithStatus(
  origin: string,
  params: Record<string, string>
): Response {
  const target = new URL("/", origin);
  for (const [key, value] of Object.entries(params)) {
    target.searchParams.set(key, value);
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Cache-Control": "no-store",
    },
  });
}

function errorTextResponse(message: string, status = 400): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") {
    return errorTextResponse("Method not allowed.", 405);
  }

  const requestUrl = new URL(req.url);
  const stateToken = requestUrl.searchParams.get("state") || "";
  const code = requestUrl.searchParams.get("code") || "";
  const oauthError = requestUrl.searchParams.get("error") || "";

  if (!stateToken) {
    return errorTextResponse("Missing OAuth state parameter.", 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const dbUrl = Deno.env.get("SUPABASE_DB_URL");
  const googleClientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
  const googleClientSecret = Deno.env.get("GOOGLE_GMAIL_CLIENT_SECRET");

  if (!supabaseUrl || !dbUrl || !googleClientId || !googleClientSecret) {
    return errorTextResponse(
      "Gmail OAuth callback is not configured on the server.",
      500
    );
  }

  // Verify HMAC signature, expiration, UUID structure, and origin allowlist
  const parsedState = await verifyOAuthState(stateToken);
  if (!parsedState) {
    return errorTextResponse("Invalid or expired OAuth state.", 400);
  }

  const safeOrigin = validateAllowedOrigin(parsedState.ori);
  if (!safeOrigin) {
    return errorTextResponse("Disallowed redirect origin.", 400);
  }

  const sql = postgres(dbUrl, { max: 1, prepare: false, idle_timeout: 5 });
  let stage = "state_consume";

  try {
    // Atomically consume single-use state nonce to block replay attacks
    const consumedStates = await sql`
      UPDATE private.gmail_oauth_states
      SET used_at = now()
      WHERE state_id = ${parsedState.sid}::uuid
        AND user_id = ${parsedState.uid}::uuid
        AND redirect_origin = ${safeOrigin}
        AND used_at IS NULL
        AND expires_at > now()
      RETURNING state_id, user_id, redirect_origin
    `;

    if (consumedStates.length === 0) {
      return errorTextResponse(
        "OAuth state has expired or was already used.",
        400
      );
    }

    if (oauthError) {
      const status =
        oauthError === "access_denied" ? "cancelled" : "error";
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: status,
        gmail_reason: oauthError === "access_denied" ? "access_denied" : "oauth_error",
      });
    }

    if (!code) {
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: "error",
        gmail_reason: "missing_code",
      });
    }

    const callbackUri = `${supabaseUrl}/functions/v1/gmail-oauth-callback`;
    const tokenBody = new URLSearchParams({
      code,
      client_id: googleClientId,
      client_secret: googleClientSecret,
      redirect_uri: callbackUri,
      grant_type: "authorization_code",
    });

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: tokenBody.toString(),
    });

    if (!tokenResponse.ok) {
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: "error",
        gmail_reason: "code_exchange_failed",
      });
    }

    const tokenJson = (await tokenResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };

    const accessToken = tokenJson.access_token || "";
    const refreshToken = tokenJson.refresh_token || "";
    const grantedScopes = (tokenJson.scope || "").split(/\s+/).filter(Boolean);

    if (!accessToken || !grantedScopes.includes(GMAIL_READONLY_SCOPE)) {
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: "error",
        gmail_reason: "insufficient_scope",
      });
    }

    // Fetch Gmail email address using gmail.readonly scope
    const profileResponse = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/profile",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!profileResponse.ok) {
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: "error",
        gmail_reason: "gmail_profile_failed",
      });
    }

    const gmailProfile = (await profileResponse.json()) as {
      emailAddress?: string;
      historyId?: string;
    };

    const gmailAddress = (gmailProfile.emailAddress || "").trim().toLowerCase();
    if (!gmailAddress) {
      return redirectWithStatus(safeOrigin, {
        gmail_oauth: "error",
        gmail_reason: "missing_gmail_address",
      });
    }

    const tokenExpiresAt =
      typeof tokenJson.expires_in === "number"
        ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
        : null;

    if (!refreshToken) {
      // Check if an encrypted refresh token already exists for this user + Gmail address
      const existingToken = await sql`
        SELECT t.email_account_id
        FROM private.gmail_oauth_tokens t
        JOIN public.connected_email_accounts a
          ON a.id = t.email_account_id
        WHERE a.user_id = ${parsedState.uid}::uuid
          AND a.provider = 'Gmail'
          AND lower(a.email_address) = ${gmailAddress}
        LIMIT 1
      `;

      if (existingToken.length === 0) {
        return redirectWithStatus(safeOrigin, {
          gmail_oauth: "error",
          gmail_reason: "missing_refresh_token",
        });
      }
    }

    stage = "token_encryption";
    const encryptedRefresh = refreshToken
      ? await encryptRefreshToken(refreshToken)
      : null;

    await sql.begin(async (tx) => {
      stage = "connected_account_insert";
      const upsertedAccounts = await tx`
        INSERT INTO public.connected_email_accounts (
          user_id,
          provider,
          provider_account_id,
          email_address,
          connection_status,
          sync_status,
          last_error,
          has_more_pages,
          sync_stats,
          updated_at
        ) VALUES (
          ${parsedState.uid}::uuid,
          'Gmail',
          ${gmailAddress},
          ${gmailAddress},
          'Connected',
          'Idle',
          NULL,
          false,
          '{}'::jsonb,
          now()
        )
        ON CONFLICT (user_id, provider, email_address)
        DO UPDATE SET
          provider_account_id = EXCLUDED.provider_account_id,
          connection_status = 'Connected',
          sync_status = 'Idle',
          last_error = NULL,
          has_more_pages = false,
          sync_stats = '{}'::jsonb,
          updated_at = now()
        RETURNING id
      `;

      const accountId = upsertedAccounts[0].id as string;

      if (encryptedRefresh) {
        stage = "encrypted_token_insert";
        await tx`
          INSERT INTO private.gmail_oauth_tokens (
            email_account_id,
            user_id,
            encrypted_refresh_token,
            scope,
            last_history_id,
            next_page_token,
            history_page_token,
            token_expires_at,
            updated_at
          ) VALUES (
            ${accountId}::uuid,
            ${parsedState.uid}::uuid,
            ${encryptedRefresh},
            ${GMAIL_READONLY_SCOPE},
            ${gmailProfile.historyId || null},
            NULL,
            NULL,
            ${tokenExpiresAt}::timestamptz,
            now()
          )
          ON CONFLICT (email_account_id)
          DO UPDATE SET
            encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
            scope = EXCLUDED.scope,
            last_history_id = COALESCE(EXCLUDED.last_history_id, private.gmail_oauth_tokens.last_history_id),
            next_page_token = NULL,
            history_page_token = NULL,
            token_expires_at = EXCLUDED.token_expires_at,
            updated_at = now()
        `;
      }
    });

    return redirectWithStatus(safeOrigin, {
      gmail_oauth: "connected",
    });
  } catch (err) {
    const errObj = err && typeof err === "object" ? (err as Record<string, unknown>) : {};
    const rawMsg = err instanceof Error ? err.message : typeof errObj.message === "string" ? errObj.message : "Unknown error";
    const safeMsg = rawMsg
      .replace(/v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+/g, "[redacted_token]")
      .replace(/\b[0-9a-fA-F]{32,}\b/g, "[redacted_hex]")
      .slice(0, 180);

    console.error(
      "gmail-oauth-callback server_error:",
      JSON.stringify({
        stage,
        name: typeof errObj.name === "string" ? errObj.name : "Error",
        code: typeof errObj.code === "string" ? errObj.code : null,
        constraint: typeof errObj.constraint_name === "string" ? errObj.constraint_name : typeof errObj.constraint === "string" ? errObj.constraint : null,
        message: safeMsg,
      })
    );

    return redirectWithStatus(safeOrigin, {
      gmail_oauth: "error",
      gmail_reason: "server_error",
    });
  } finally {
    await sql.end({ timeout: 2 });
  }
});
