import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import postgres from "npm:postgres@3.4.5";
import {
  GmailApiRequestError,
  GmailAuthExpiredError,
  GmailHistoryNotFoundError,
  RECENT_FALLBACK_GMAIL_QUERY,
  exchangeEncryptedRefreshToken,
  fetchGmailMessageDetails,
  fetchGmailProfileHistoryId,
  listGmailHistoryAdded,
  listJobGmailMessages,
} from "../_shared/gmailApi.ts";
import {
  getCorsHeaders,
  timingSafeEqualStrings,
} from "../_shared/gmailSecurity.ts";
import { classifyAndExtractJobEmail } from "../_shared/jobEmailExtractor.ts";
import {
  buildNewApplicationSyncMetadata,
  buildUpdatedApplicationFields,
  findBestApplicationMatch,
  type ExistingApplicationCandidate,
} from "../_shared/jobMatchingEngine.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BATCH_SIZE = 10;
const FETCH_CONCURRENCY = 5;

type SyncMode = "incremental" | "historical" | "history_fallback";
type SyncRequestMode = "auto" | "incremental" | "historical";
type TriggerSource = "manual" | "cron";

interface ConnectedAccountRow {
  id: string;
  user_id: string;
  email_address: string;
  connection_status: string;
  sync_status: string;
  last_synced_at: string | null;
  has_more_pages: boolean;
  sync_stats: Record<string, unknown>;
}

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

function isNonAtsDomain(domain: string | null): boolean {
  if (!domain) return false;
  return !/(?:gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|yahoo\.com|icloud\.com|greenhouse|lever\.co|ashbyhq\.com|workday|icims|smartrecruiters|jobvite|workable|rippling|bamboohr|linkedin\.com|indeed\.com|naukri\.com|hackerrank|codesignal|codility|karat|mettl|calendly|docusign)/i.test(
    domain
  );
}

async function syncSingleGmailAccount(
  sql: ReturnType<typeof postgres>,
  account: ConnectedAccountRow,
  options: {
    mode: SyncRequestMode;
    resetCursor: boolean;
    source: TriggerSource;
    googleClientId: string;
    googleClientSecret: string;
  }
): Promise<{
  ok: boolean;
  status: number;
  payload: Record<string, unknown>;
}> {
  const authenticatedUserId = account.user_id;

  if (account.connection_status !== "Connected") {
    return {
      ok: false,
      status: 409,
      payload: {
        error:
          account.connection_status === "Expired"
            ? "Gmail authorization expired. Please reconnect Gmail before syncing."
            : "Gmail is disconnected. Connect Gmail to sync emails.",
        code:
          account.connection_status === "Expired"
            ? "GMAIL_AUTH_EXPIRED"
            : "GMAIL_DISCONNECTED",
        account,
      },
    };
  }

  const tokenRows = await sql`
    SELECT
      encrypted_refresh_token,
      next_page_token,
      history_page_token,
      last_history_id
    FROM private.gmail_oauth_tokens
    WHERE email_account_id = ${account.id}::uuid
      AND user_id = ${authenticatedUserId}::uuid
    LIMIT 1
  `;

  if (tokenRows.length === 0) {
    const expiredRows = await sql`
      UPDATE public.connected_email_accounts
      SET
        connection_status = 'Expired',
        sync_status = 'Expired',
        last_error = 'Gmail authorization token is missing or expired. Please reconnect Gmail.',
        has_more_pages = false,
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

    return {
      ok: false,
      status: 401,
      payload: {
        error:
          "Gmail authorization token is missing or expired. Please reconnect Gmail.",
        code: "GMAIL_AUTH_EXPIRED",
        account: expiredRows[0] || null,
      },
    };
  }

  const tokenRow = tokenRows[0] as {
    encrypted_refresh_token: string;
    next_page_token: string | null;
    history_page_token: string | null;
    last_history_id: string | null;
  };

  // Atomically acquire per-account sync lock (auto-recovers stale locks older than 2 minutes)
  const lockRows = await sql`
    UPDATE public.connected_email_accounts
    SET
      sync_status = 'Syncing',
      last_error = NULL,
      updated_at = now()
    WHERE id = ${account.id}::uuid
      AND user_id = ${authenticatedUserId}::uuid
      AND connection_status = 'Connected'
      AND (
        sync_status <> 'Syncing'
        OR updated_at < now() - interval '2 minutes'
      )
    RETURNING id
  `;

  if (lockRows.length === 0) {
    return {
      ok: false,
      status: 409,
      payload: {
        error:
          "A Gmail sync is already in progress for this account. Please wait a moment.",
        code: "GMAIL_SYNC_IN_PROGRESS",
      },
    };
  }

  try {
    const refreshed = await exchangeEncryptedRefreshToken(
      tokenRow.encrypted_refresh_token,
      options.googleClientId,
      options.googleClientSecret
    );

    let syncMode: SyncMode = "historical";
    let candidateIds: string[] = [];
    let nextHistoricalPageToken: string | null = null;
    let nextHistoryPageToken: string | null = null;
    let nextLastHistoryId: string | null = tokenRow.last_history_id;
    let hasMore = false;

    const shouldResumeHistorical =
      !options.resetCursor && Boolean(tokenRow.next_page_token);
    const shouldTryIncremental =
      !options.resetCursor &&
      !shouldResumeHistorical &&
      Boolean(tokenRow.last_history_id) &&
      (options.mode === "incremental" ||
        (options.mode === "auto" && Boolean(account.last_synced_at)));

    if (shouldTryIncremental && tokenRow.last_history_id) {
      try {
        const historyPage = await listGmailHistoryAdded(refreshed.accessToken, {
          startHistoryId: tokenRow.last_history_id,
          pageToken: tokenRow.history_page_token,
          maxResults: 25,
        });

        syncMode = "incremental";
        candidateIds = historyPage.messageIds;
        nextHistoricalPageToken = null;

        // Determine which messages have already been stored in email_sync_history before capping batch
        const existingInPage = new Set<string>();
        if (candidateIds.length > 0) {
          const rows = await sql`
            SELECT email_message_id
            FROM public.email_sync_history
            WHERE email_account_id = ${account.id}::uuid
              AND email_message_id = ANY(${candidateIds}::text[])
          `;
          for (const r of rows) {
            existingInPage.add(r.email_message_id as string);
          }
        }

        const unseenIds = candidateIds.filter((id) => !existingInPage.has(id));
        if (unseenIds.length > BATCH_SIZE) {
          // Bound this run to BATCH_SIZE unseen messages; keep cursor anchored so remaining ones sync on resume
          candidateIds = unseenIds.slice(0, BATCH_SIZE);
          nextHistoryPageToken = tokenRow.history_page_token;
          nextLastHistoryId = tokenRow.last_history_id;
          hasMore = true;
        } else if (historyPage.nextPageToken) {
          nextHistoryPageToken = historyPage.nextPageToken;
          nextLastHistoryId = tokenRow.last_history_id;
          hasMore = true;
        } else {
          nextHistoryPageToken = null;
          nextLastHistoryId = historyPage.historyId || tokenRow.last_history_id;
          hasMore = false;
        }
      } catch (err) {
        if (err instanceof GmailHistoryNotFoundError) {
          syncMode = "history_fallback";
          const freshHistoryId = await fetchGmailProfileHistoryId(
            refreshed.accessToken
          );
          const fallbackPage = await listJobGmailMessages(refreshed.accessToken, {
            maxResults: BATCH_SIZE,
            query: RECENT_FALLBACK_GMAIL_QUERY,
          });
          candidateIds = fallbackPage.messages.map((m) => m.id).filter(Boolean);
          nextHistoricalPageToken = fallbackPage.nextPageToken;
          nextHistoryPageToken = null;
          nextLastHistoryId = freshHistoryId || tokenRow.last_history_id;
          hasMore = Boolean(fallbackPage.nextPageToken);
        } else {
          throw err;
        }
      }
    } else {
      syncMode = "historical";
      const anchorHistoryId =
        options.resetCursor || !tokenRow.last_history_id
          ? await fetchGmailProfileHistoryId(refreshed.accessToken)
          : tokenRow.last_history_id;

      const listPage = await listJobGmailMessages(refreshed.accessToken, {
        maxResults: BATCH_SIZE,
        pageToken: options.resetCursor ? null : tokenRow.next_page_token,
      });

      candidateIds = listPage.messages.map((item) => item.id).filter(Boolean);
      nextHistoricalPageToken = listPage.nextPageToken;
      nextHistoryPageToken = null;
      nextLastHistoryId = anchorHistoryId || tokenRow.last_history_id;
      hasMore = Boolean(listPage.nextPageToken);
    }

    let alreadyProcessedCount = 0;
    const existingMessageIds = new Set<string>();

    if (candidateIds.length > 0) {
      const existingHistoryRows = await sql`
        SELECT email_message_id
        FROM public.email_sync_history
        WHERE email_account_id = ${account.id}::uuid
          AND email_message_id = ANY(${candidateIds}::text[])
      `;
      for (const row of existingHistoryRows) {
        existingMessageIds.add(row.email_message_id as string);
      }
      alreadyProcessedCount = existingMessageIds.size;
    }

    const newMessageIds = candidateIds.filter(
      (id) => !existingMessageIds.has(id)
    );

    const parsedMessages = [];
    for (let i = 0; i < newMessageIds.length; i += FETCH_CONCURRENCY) {
      const chunkIds = newMessageIds.slice(i, i + FETCH_CONCURRENCY);
      const fetchedChunk = await Promise.all(
        chunkIds.map((messageId) =>
          fetchGmailMessageDetails(refreshed.accessToken, messageId)
        )
      );
      parsedMessages.push(...fetchedChunk);
    }

    let processedCount = 0;
    let skippedCount = 0;
    let applicationsCreated = 0;
    let applicationsUpdated = 0;
    let interviewsUpserted = 0;

    for (const message of parsedMessages) {
      const extracted = await classifyAndExtractJobEmail(
        {
          messageId: message.id,
          threadId: message.threadId,
          internalDateMs: message.internalDateMs,
          subject: message.subject,
          fromHeader: message.fromHeader,
          replyToHeader: message.replyToHeader,
          snippet: message.snippet,
          plainTextBody: message.plainTextBody,
        },
        {
          localAiEndpoint: Deno.env.get("LOCAL_AI_ENDPOINT") || null,
          localAiModel: Deno.env.get("LOCAL_AI_MODEL") || null,
        }
      );

      const nonAtsDomain = isNonAtsDomain(extracted.senderDomain)
        ? extracted.senderDomain?.toLowerCase() || null
        : null;

      await sql.begin(async (tx) => {
        const insertedHistory = await tx`
          INSERT INTO public.email_sync_history (
            user_id,
            email_account_id,
            email_message_id,
            thread_id,
            sender_domain,
            email_subject,
            detected_company,
            detected_role,
            detected_status,
            email_category,
            extracted_details,
            processing_status,
            processed_at
          ) VALUES (
            ${authenticatedUserId}::uuid,
            ${account.id}::uuid,
            ${message.id},
            ${message.threadId || null},
            ${extracted.senderDomain},
            ${message.subject.slice(0, 300)},
            ${extracted.company},
            ${extracted.role},
            ${extracted.status},
            ${extracted.emailCategory},
            ${JSON.stringify({
              senderDomain: extracted.senderDomain,
              emailDate: extracted.emailDate,
              appliedDate: extracted.appliedDate,
              location: extracted.location,
              jobType: extracted.jobType,
              jobUrl: extracted.jobUrl,
              confidence: extracted.confidence,
              extractionMethod: extracted.extractionMethod,
              aiMetadata: extracted.aiMetadata,
              skipReason: extracted.skipReason,
              nextStep: extracted.nextStep,
              interview: extracted.interview,
              assessment: extracted.assessment,
              recruiter: extracted.recruiter,
              offerDetails: extracted.offerDetails,
              importantInstructions: extracted.importantInstructions,
            })}::jsonb,
            ${extracted.isJobEmail ? "Processed" : "Skipped"},
            now()
          )
          ON CONFLICT (email_account_id, email_message_id)
          DO NOTHING
          RETURNING id
        `;

        if (insertedHistory.length === 0) {
          alreadyProcessedCount += 1;
          return;
        }

        const historyId = insertedHistory[0].id as string;

        if (!extracted.isJobEmail) {
          skippedCount += 1;
          return;
        }

        const normalizedCompany = extracted.company
          ? extracted.company.trim().toLowerCase()
          : null;

        const companyRows =
          normalizedCompany || nonAtsDomain
            ? await tx`
                SELECT id
                FROM public.companies
                WHERE (${normalizedCompany}::text IS NOT NULL AND normalized_name = ${normalizedCompany})
                   OR (${nonAtsDomain}::text IS NOT NULL AND lower(domain) = ${nonAtsDomain})
                LIMIT 1
              `
            : [];
        const resolvedCompanyId =
          companyRows.length > 0 ? (companyRows[0].id as string) : null;

        let threadMatchedApplicationId: string | null = null;
        if (message.threadId) {
          const threadRows = await tx`
            SELECT application_id
            FROM public.email_sync_history
            WHERE user_id = ${authenticatedUserId}::uuid
              AND thread_id = ${message.threadId}
              AND application_id IS NOT NULL
            ORDER BY processed_at DESC
            LIMIT 1
          `;
          if (threadRows.length > 0) {
            threadMatchedApplicationId = threadRows[0].application_id as string;
          }
        }

        const candidateApps = (await tx`
          SELECT
            id,
            company,
            role,
            status,
            applied_on::text AS applied_on,
            next_step,
            job_url,
            location,
            job_type,
            company_id,
            sync_metadata
          FROM public.applications
          WHERE user_id = ${authenticatedUserId}::uuid
        `) as unknown as ExistingApplicationCandidate[];

        const matchResult = findBestApplicationMatch(candidateApps, extracted, {
          threadMatchedApplicationId,
          resolvedCompanyId,
          nonAtsSenderDomain: nonAtsDomain,
        });

        let applicationId: string | null = null;
        let roleLabel = extracted.role || "Role Unspecified";
        let resolvedCompanyLabel = extracted.company;

        if (matchResult.application && matchResult.matchedBy) {
          applicationId = matchResult.application.id;
          resolvedCompanyLabel =
            matchResult.application.company || extracted.company;

          const { updates } = buildUpdatedApplicationFields(
            matchResult.application,
            extracted,
            {
              messageId: message.id,
              threadId: message.threadId,
              matchedBy: matchResult.matchedBy,
              resolvedCompanyId,
              nonAtsSenderDomain: nonAtsDomain,
            }
          );

          roleLabel = updates.role || roleLabel;

          await tx`
            UPDATE public.applications
            SET
              role = ${updates.role},
              status = ${updates.status},
              applied_on = ${updates.applied_on}::date,
              next_step = ${updates.next_step},
              job_url = ${updates.job_url},
              location = ${updates.location},
              job_type = ${updates.job_type},
              company_id = ${updates.company_id}::uuid,
              sync_metadata = ${JSON.stringify(updates.sync_metadata)}::jsonb,
              updated_at = now()
            WHERE id = ${applicationId}::uuid
              AND user_id = ${authenticatedUserId}::uuid
          `;
          applicationsUpdated += 1;
        } else if (extracted.company && extracted.status) {
          const initialMetadata = buildNewApplicationSyncMetadata(extracted, {
            messageId: message.id,
            threadId: message.threadId,
            nonAtsSenderDomain: nonAtsDomain,
          });
          const effectiveAppliedOn = extracted.appliedDate || extracted.emailDate;

          const createdApps = await tx`
            INSERT INTO public.applications (
              user_id,
              company,
              role,
              status,
              applied_on,
              job_url,
              location,
              job_type,
              next_step,
              source,
              company_id,
              sync_metadata
            ) VALUES (
              ${authenticatedUserId}::uuid,
              ${extracted.company},
              ${roleLabel},
              ${extracted.status},
              ${effectiveAppliedOn}::date,
              ${extracted.jobUrl},
              ${extracted.location},
              ${extracted.jobType},
              ${extracted.nextStep},
              'AI',
              ${resolvedCompanyId}::uuid,
              ${JSON.stringify(initialMetadata)}::jsonb
            )
            RETURNING id
          `;
          applicationId = createdApps[0].id as string;
          applicationsCreated += 1;
        } else {
          // Unlinked "Other job-related email" or missing company+status remains in email_sync_history for user review
          skippedCount += 1;
          return;
        }

        if (extracted.assessment?.completed && applicationId) {
          await tx`
            UPDATE public.interviews
            SET
              status = 'Completed',
              updated_at = now()
            WHERE user_id = ${authenticatedUserId}::uuid
              AND application_id = ${applicationId}::uuid
              AND status IN ('Scheduled', 'Rescheduled')
              AND lower(round) LIKE '%assessment%'
          `;
        }

        if (extracted.interview?.interviewDate && applicationId && resolvedCompanyLabel) {
          const iv = extracted.interview;
          const matchCompanyLower = resolvedCompanyLabel.trim().toLowerCase();
          const matchRoleLower = roleLabel.trim().toLowerCase();

          let existingInterviews = await tx`
            SELECT id
            FROM public.interviews
            WHERE user_id = ${authenticatedUserId}::uuid
              AND interview_date = ${iv.interviewDate}::date
              AND (
                application_id = ${applicationId}::uuid
                OR (
                  lower(trim(company)) = ${matchCompanyLower}
                  AND lower(trim(role)) = ${matchRoleLower}
                )
              )
            LIMIT 1
          `;

          // For rescheduled or cancelled interview updates with a new date, update the latest active interview
          if (
            existingInterviews.length === 0 &&
            (iv.status === "Rescheduled" || iv.status === "Cancelled")
          ) {
            existingInterviews = await tx`
              SELECT id
              FROM public.interviews
              WHERE user_id = ${authenticatedUserId}::uuid
                AND status IN ('Scheduled', 'Rescheduled')
                AND (
                  application_id = ${applicationId}::uuid
                  OR (
                    lower(trim(company)) = ${matchCompanyLower}
                    AND lower(trim(role)) = ${matchRoleLower}
                  )
                )
              ORDER BY interview_date DESC, created_at DESC
              LIMIT 1
            `;
          }

          if (existingInterviews.length > 0) {
            await tx`
              UPDATE public.interviews
              SET
                application_id = COALESCE(application_id, ${applicationId}::uuid),
                company_id = COALESCE(company_id, ${resolvedCompanyId}::uuid),
                interview_date = ${iv.interviewDate}::date,
                round = COALESCE(${iv.round}, round),
                interview_type = COALESCE(${iv.interviewType}, interview_type),
                interview_time = COALESCE(${iv.interviewTime}::time, interview_time),
                status = ${iv.status},
                location = COALESCE(${iv.location}, location),
                meeting_link = COALESCE(${iv.meetingLink}, meeting_link),
                updated_at = now()
              WHERE id = ${existingInterviews[0].id}::uuid
                AND user_id = ${authenticatedUserId}::uuid
            `;
          } else {
            await tx`
              INSERT INTO public.interviews (
                user_id,
                application_id,
                company,
                role,
                round,
                interview_type,
                interview_date,
                interview_time,
                status,
                location,
                meeting_link,
                company_id
              ) VALUES (
                ${authenticatedUserId}::uuid,
                ${applicationId}::uuid,
                ${resolvedCompanyLabel},
                ${roleLabel},
                ${iv.round || "Round 1"},
                ${iv.interviewType || "Online"},
                ${iv.interviewDate}::date,
                ${iv.interviewTime}::time,
                ${iv.status},
                ${iv.location},
                ${iv.meetingLink},
                ${resolvedCompanyId}::uuid
              )
            `;
          }
          interviewsUpserted += 1;
        }

        await tx`
          UPDATE public.email_sync_history
          SET application_id = ${applicationId}::uuid
          WHERE id = ${historyId}::uuid
            AND user_id = ${authenticatedUserId}::uuid
        `;

        processedCount += 1;
      });
    }

    const tokenExpiresAt =
      refreshed.expiresIn !== null
        ? new Date(Date.now() + refreshed.expiresIn * 1000).toISOString()
        : null;

    const historyCountRows = await sql`
      SELECT count(*)::int AS total_count
      FROM public.email_sync_history
      WHERE user_id = ${authenticatedUserId}::uuid
    `;
    const totalHistoryCount = Number(historyCountRows[0]?.total_count || 0);

    const prevTotalBatches = Number(
      (account.sync_stats as { totalBatches?: number })?.totalBatches || 0
    );

    const syncStats = {
      syncMode,
      triggerSource: options.source,
      hasMore,
      lastBatchFound: candidateIds.length,
      lastBatchNew: parsedMessages.length,
      lastBatchProcessed: processedCount,
      lastBatchSkipped: skippedCount,
      lastBatchDuplicates: alreadyProcessedCount,
      applicationsCreated,
      applicationsUpdated,
      interviewsUpserted,
      totalBatches: options.resetCursor ? 1 : prevTotalBatches + 1,
      lastRunAt: new Date().toISOString(),
    };

    const updatedAccounts = await sql.begin(async (tx) => {
      await tx`
        UPDATE private.gmail_oauth_tokens
        SET
          next_page_token = ${nextHistoricalPageToken},
          history_page_token = ${nextHistoryPageToken},
          last_history_id = COALESCE(${nextLastHistoryId}, last_history_id),
          token_expires_at = COALESCE(${tokenExpiresAt}::timestamptz, token_expires_at),
          updated_at = now()
        WHERE email_account_id = ${account.id}::uuid
          AND user_id = ${authenticatedUserId}::uuid
      `;

      return await tx`
        UPDATE public.connected_email_accounts
        SET
          connection_status = 'Connected',
          sync_status = 'Idle',
          last_synced_at = now(),
          last_error = NULL,
          has_more_pages = ${hasMore},
          sync_stats = ${JSON.stringify(syncStats)}::jsonb,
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
    });

    return {
      ok: true,
      status: 200,
      payload: {
        synced: true,
        syncMode,
        triggerSource: options.source,
        hasMore,
        batchFound: candidateIds.length,
        alreadyProcessedCount,
        processedCount,
        skippedCount,
        applicationsCreated,
        applicationsUpdated,
        interviewsUpserted,
        totalHistoryCount,
        account: updatedAccounts[0] || null,
      },
    };
  } catch (error) {
    if (error instanceof GmailAuthExpiredError) {
      let expiredAccount: Record<string, unknown> | null = null;
      try {
        await sql.begin(async (tx) => {
          await tx`
            DELETE FROM private.gmail_oauth_tokens
            WHERE email_account_id = ${account.id}::uuid
              AND user_id = ${authenticatedUserId}::uuid
          `;

          const updated = await tx`
            UPDATE public.connected_email_accounts
            SET
              connection_status = 'Expired',
              sync_status = 'Expired',
              last_error = ${error.message},
              has_more_pages = false,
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
          expiredAccount = (updated[0] as Record<string, unknown>) || null;
        });
      } catch {
        // Ignore secondary cleanup failure
      }

      return {
        ok: false,
        status: 401,
        payload: {
          error: error.message,
          code: "GMAIL_AUTH_EXPIRED",
          account: expiredAccount,
        },
      };
    }

    const safeMessage =
      error instanceof GmailApiRequestError
        ? error.message
        : "Gmail sync encountered an error. Please try again.";
    const status = error instanceof GmailApiRequestError ? error.status : 500;

    let errorAccount: Record<string, unknown> | null = null;
    try {
      const updated = await sql`
        UPDATE public.connected_email_accounts
        SET
          sync_status = 'Error',
          last_error = ${safeMessage},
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
      errorAccount = (updated[0] as Record<string, unknown>) || null;
    } catch {
      // Ignore secondary status update failure
    }

    return {
      ok: false,
      status,
      payload: {
        error: safeMessage,
        code: "GMAIL_SYNC_ERROR",
        account: errorAccount,
      },
    };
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

  const cronSecretHeader = req.headers.get("x-cron-secret")?.trim() || "";

  if (cronSecretHeader) {
    if (!dbUrl) {
      return jsonResponse(
        { error: "Database connection environment is incomplete." },
        500,
        corsHeaders
      );
    }

    let accountLimit = 5;
    try {
      const bodyText = await req.text();
      if (bodyText) {
        const parsed = JSON.parse(bodyText);
        if (parsed && typeof parsed.accountLimit === "number") {
          accountLimit = Math.min(Math.max(Math.floor(parsed.accountLimit), 1), 10);
        }
      }
    } catch {
      return jsonResponse({ error: "Invalid JSON request body." }, 400, corsHeaders);
    }

    const sql = postgres(dbUrl, { max: 1, prepare: false, idle_timeout: 5 });

    try {
      const vaultRows = await sql`
        SELECT decrypted_secret
        FROM vault.decrypted_secrets
        WHERE name = 'gmail_cron_secret'
        LIMIT 1
      `;
      const storedSecret = (vaultRows[0]?.decrypted_secret as string) || "";

      if (!storedSecret || !timingSafeEqualStrings(cronSecretHeader, storedSecret)) {
        return jsonResponse(
          { error: "Invalid scheduled sync credentials." },
          401,
          corsHeaders
        );
      }

      const googleClientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
      const googleClientSecret = Deno.env.get("GOOGLE_GMAIL_CLIENT_SECRET");
      if (!googleClientId || !googleClientSecret) {
        return jsonResponse(
          { error: "Gmail API credentials are not configured on the server." },
          500,
          corsHeaders
        );
      }

      const eligibleAccounts = (await sql`
        SELECT
          id,
          user_id,
          email_address,
          connection_status,
          sync_status,
          last_synced_at,
          has_more_pages,
          sync_stats
        FROM public.connected_email_accounts
        WHERE provider = 'Gmail'
          AND connection_status = 'Connected'
          AND (
            sync_status <> 'Syncing'
            OR updated_at < now() - interval '2 minutes'
          )
        ORDER BY last_synced_at ASC NULLS FIRST
        LIMIT ${accountLimit}
      `) as unknown as ConnectedAccountRow[];

      const results: Array<{
        accountId: string;
        ok: boolean;
        status: number;
        syncMode?: unknown;
        processedCount?: unknown;
        error?: unknown;
      }> = [];

      for (const account of eligibleAccounts) {
        const outcome = await syncSingleGmailAccount(sql, account, {
          mode: "auto",
          resetCursor: false,
          source: "cron",
          googleClientId,
          googleClientSecret,
        });
        results.push({
          accountId: account.id,
          ok: outcome.ok,
          status: outcome.status,
          syncMode: outcome.payload.syncMode,
          processedCount: outcome.payload.processedCount,
          error: outcome.payload.error,
        });
      }

      return jsonResponse(
        {
          cron: true,
          accountsChecked: eligibleAccounts.length,
          results,
        },
        200,
        corsHeaders
      );
    } catch {
      return jsonResponse(
        { error: "Scheduled Gmail sync failed." },
        500,
        corsHeaders
      );
    } finally {
      await sql.end({ timeout: 2 });
    }
  }

  // Authenticated user request flow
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
  let resetCursor = false;
  let requestMode: SyncRequestMode = "auto";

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
      if (parsed && typeof parsed.resetCursor === "boolean") {
        resetCursor = parsed.resetCursor;
      }
      if (
        parsed &&
        (parsed.mode === "auto" ||
          parsed.mode === "incremental" ||
          parsed.mode === "historical")
      ) {
        requestMode = parsed.mode;
      }
    }
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400, corsHeaders);
  }

  const googleClientId = Deno.env.get("GOOGLE_GMAIL_CLIENT_ID");
  const googleClientSecret = Deno.env.get("GOOGLE_GMAIL_CLIENT_SECRET");
  if (!googleClientId || !googleClientSecret) {
    return jsonResponse(
      { error: "Gmail API credentials are not configured on the server." },
      500,
      corsHeaders
    );
  }

  const authenticatedUserId = userData.user.id;
  const sql = postgres(dbUrl, { max: 1, prepare: false, idle_timeout: 5 });

  try {
    const accounts = (requestedAccountId
      ? await sql`
          SELECT
            id,
            user_id,
            email_address,
            connection_status,
            sync_status,
            last_synced_at,
            has_more_pages,
            sync_stats
          FROM public.connected_email_accounts
          WHERE id = ${requestedAccountId}::uuid
            AND user_id = ${authenticatedUserId}::uuid
            AND provider = 'Gmail'
          LIMIT 1
        `
      : await sql`
          SELECT
            id,
            user_id,
            email_address,
            connection_status,
            sync_status,
            last_synced_at,
            has_more_pages,
            sync_stats
          FROM public.connected_email_accounts
          WHERE user_id = ${authenticatedUserId}::uuid
            AND provider = 'Gmail'
          ORDER BY (connection_status = 'Connected') DESC, updated_at DESC
          LIMIT 1
        `) as unknown as ConnectedAccountRow[];

    if (accounts.length === 0) {
      return jsonResponse(
        { error: "No matching Gmail account found for this user." },
        404,
        corsHeaders
      );
    }

    const outcome = await syncSingleGmailAccount(sql, accounts[0], {
      mode: requestMode,
      resetCursor,
      source: "manual",
      googleClientId,
      googleClientSecret,
    });

    return jsonResponse(outcome.payload, outcome.status, corsHeaders);
  } catch {
    return jsonResponse(
      { error: "Gmail sync encountered an error. Please try again." },
      500,
      corsHeaders
    );
  } finally {
    await sql.end({ timeout: 2 });
  }
});
