# Email Notifications for Every User-Facing Interaction — Design

**Date:** 2026-07-05
**Status:** Approved, implementing phase by phase (user directive: cover every eligible interaction)

## Problem

Collabute has a mature in-app notification pipeline (inbox, push, digest
batching) but **no email channel at all**. Resend is integrated only for
marketing audience sync (`collabute-gateway/src/integrations/resend/resend-audience.service.ts`
— `contacts.create/update`, never `emails.send`). Org invites are sent by
WorkOS with no Collabute branding. Users who aren't watching the app (or
don't have push enabled) miss meeting summaries, task assignments, billing
problems, etc. entirely.

## Scope: the event catalog

Two tiers. **Preference-controlled** events follow the user's existing
per-category `notification_preferences.deliveryMode` (`IMMEDIATE` / `BATCHED`
/ `OFF`) — email piggybacks on whatever the user already chose for in-app.
**Always-on** events are account/security/billing mail no SaaS lets you
silence (you can't opt out of "your payment failed").

| Tier | Category | Event | Service · file · function |
|---|---|---|---|
| Preference | `MEETING_SUMMARY` | Meeting completed | meeting-service · `src/inngest/workflows/meeting-processor.workflow.ts` |
| Preference | `MEETING_SUMMARY` | Transcript ready | meeting-service · same file, `mark-transcript-ready` step |
| Preference | `MEETING_SUMMARY` | Meeting starting soon | meeting-service · `src/calendar/calendar-notification.service.ts` `checkAndSendReminders()` |
| Preference | `MEETING_SUMMARY` | Action item detected | meeting-service · `src/meetings/services/action-dispatcher.service.ts` `dispatch()` |
| Preference | `TICKET_UPDATE` | Task assigned/created | task-service · `src/suggestions/suggestion-executor.service.ts` `approve()` |
| Preference | `TICKET_UPDATE` | Task status changed | task-service · `src/webhooks/webhook.service.ts` `handleIssueUpdated()`, `processJiraWebhook()` |
| Preference | `TICKET_UPDATE` | Task commented on | task-service · `src/webhooks/webhook.service.ts` `handleCommentCreated/Updated/Deleted()` |
| Preference | `TICKET_UPDATE` | **Task due soon / overdue (new)** | task-service · new cron, mirrors `calendar-notification.service.ts` |
| Preference | `BLOCKER_ALERT` | AI suggestion/artifact ready | task-service · `src/suggestions/suggestion-generator.service.ts` + `notification-generator.service.ts` |
| Preference | `INTEGRATIONS` (new category) | Integration connected/disconnected | communication-service · `src/slack/slack-oauth.service.ts` `handleCallback()/disconnect()` |
| Preference | `INTEGRATIONS` (new category) | **Auth expiring soon (new)** | gateway · new cron over `google-oauth.service.ts` / `microsoft-oauth.service.ts` token expiry |
| Always-on | n/a | Invited to org | gateway · `src/identity/team/team.service.ts` `sendInvitation()` (line 45, 325) |
| Always-on | n/a | Role changed / removed from org | gateway · `team.service.ts` `updateOrganizationMembership`/`deleteOrganizationMembership` call sites (lines 528, 594) |
| Always-on | n/a | Subscription created/updated/canceled, checkout completed | gateway · `src/commerce/billing/billing.service.ts` `handleCheckoutCompleted/handleSubscriptionCreated/Updated/Deleted()` |
| Always-on | n/a | **Payment failed (new)** | gateway · new case in `stripe-webhook.controller.ts` for `invoice.payment_failed` |
| Always-on | n/a | **Trial ending (new)** | gateway · new case for `customer.subscription.trial_will_end` |

## Architecture

**Centralize in gateway.** Every service that today writes an in-app
notification already goes through one of two paths:
- In-process (gateway-native events: invites, roles, billing) → calls
  `InboxService.create()` directly.
- Cross-service (meeting-service, task-service, communication-service) →
  calls their own `inbox.client.ts`, which POSTs to gateway's
  `POST /api/inbox/internal/create` (guarded by `x-internal-key`).

Both paths converge on `InboxService.create()`
(`collabute-gateway/src/product/inbox/inbox.service.ts:48`). This is the
single choke point where email is added:

```
create(input) →
  deliveryMode = preferences.getDeliveryMode(userId, category)
  if OFF: skip (unchanged)
  if BATCHED: enqueueDigest (unchanged) — digest cron now ALSO emails
  if IMMEDIATE: insert userNotifications row (unchanged)
             → fan out push (unchanged)
             → NEW: emit `notification/email.send` Inngest event
```

For always-on events (no `category`), a new `sendTransactionalEmail()` path
is called directly at the four gateway call sites listed above — these skip
the preference check entirely (there's no `category` to gate on, matching
today's `deliveryMode = input.category ? ... : 'IMMEDIATE'` fallback).

No other service needs new email code. Their existing `inbox.client.ts`
payloads need to carry enough render data (already true for `title`/
`description`/`metadata`; a few call sites need one or two extra fields,
e.g. task due-date, transcript URL — noted per-event in the implementation
plans).

**Delivery mechanism:** a new Inngest function `notification/email.send` in
gateway's existing `src/jobs/inngest/` (gateway already runs Inngest for
other workflows — see `inngest.functions.ts`), giving retries/backoff for
free instead of an inline `await resend.emails.send()` that could fail
silently in the request path. Push fan-out today is fire-and-forget with a
caught/logged error; email uses Inngest instead of that pattern specifically
because we want retries, which the push path doesn't have.

**Digest emails:** `notification-digest.service.ts`'s existing hourly
`@Cron` gains an email step — instead of (or in addition to) the current
digest in-app notification, it renders one combined "Your hourly digest"
email per user with queued items grouped by category, using the same
Inngest send function.

## Data model changes

- `enums.ts`: extend `userNotificationTypeEnum` with `TASK_COMMENTED`,
  `TASK_DUE_SOON`, `TASK_OVERDUE`, `MEETING_STARTING_SOON`,
  `ACTION_ITEM_DETECTED`, `INTEGRATION_CONNECTED`, `INTEGRATION_DISCONNECTED`,
  `INTEGRATION_EXPIRING`. Extend `NOTIFICATION_CATEGORIES` with
  `INTEGRATIONS`.
- No new preference schema — user decision: email mirrors the existing
  per-category `deliveryMode`, no separate email on/off toggle. The
  desktop settings copy in `notifications-settings.tsx` gets its
  description text updated to say these control email too (no new
  UI controls, no new IPC).
- New table `email_log` (gateway) — `id, userId, category, type, resendMessageId,
  status (SENT|FAILED|SUPPRESSED), createdAt` for debugging/observability
  and to dedupe (don't double-send if an Inngest retry races a delivered send).
- Always-on events get no preference row at all — they're unconditional.

## Template system

React Email components in a new `collabute-gateway/src/emails/` directory
(Resend's own SDK recommends React Email; no existing template system to
conflict with). One shared layout (`BaseLayout.tsx`: logo, brand color bar,
footer with preference-center link and org/unsubscribe context) plus one
content component per event type. Brand tokens are hand-ported (not
imported — email clients can't consume CSS custom properties) from
`collabute-desktop/src/renderer/index.css`'s OKLCH palette (`--success`,
`--warning`, `--recording`, primary grayscale) converted to static hex
values, and the existing `collabute-desktop/public/logo.png` asset
re-hosted (email clients block relative/local image paths — the logo must
be served from a public HTTPS URL, e.g. uploaded to the same CDN/bucket
already used for other public assets, or a new small `public/email-assets/`
path on the gateway's own static hosting if one exists — first implementation
task confirms this).

## Preference center

New public gateway route, e.g. `GET /email-preferences?token=...` — a
signed, short-lived-token page (no login), rendering the same category ×
delivery-mode grid as the desktop settings tile, backed by the same
`notification-preferences.service.ts`. Every email footer links here with a
per-user signed token (HMAC, reuse whatever signing utility the gateway
already has for other signed links, e.g. push-token or invite-link signing
— confirmed during implementation). Always-on categories (billing,
account/security) are not shown here — there's nothing to turn off.

## Sender identity

`notifications@collabute.com`, no-reply — a default proposed during design
since the user didn't specify; **confirm the actual verified Resend domain
before deploying phase 1**, since this determines DNS/domain verification
work that must happen in the Resend dashboard first (out of code scope,
manual step).

## Gaps this project also closes (approved during design)

1. Org invite currently has zero Collabute branding — email is 100% WorkOS
   templated. Gateway's `team.service.ts` gains its own Resend send at
   invite-creation time; WorkOS `sendInvitation()` call stays (still needed
   for the underlying auth/signup token) but its email notification is
   suppressed if WorkOS supports that, or its template is reduced to a bare
   redirect if not (confirmed during implementation).
2. Stripe webhook has no `invoice.payment_failed` / `customer.subscription.trial_will_end`
   cases today — net-new webhook handling, not just net-new email.
3. No task due-date reminder exists anywhere — net-new cron in task-service.
4. No proactive OAuth-expiry check exists — net-new cron in gateway.

## Rollout order (this spec covers all phases; each phase gets its own plan)

1. **Foundation** — Resend `emails.send` wiring + domain verification,
   React Email base layout + brand tokens, Inngest `notification/email.send`
   function, `email_log` table, preference-center route, digest cron email
   step.
2. **Meetings** — wire the 4 meeting events (already fully detected, no new
   cron needed except the due-date one belongs to tasks).
3. **Tasks** — wire the 3 existing task events + build the due-soon/overdue
   cron.
4. **Account/Team + Billing** — invite rebrand, role-change emails, wire
   existing billing events, add the two missing Stripe cases.
5. **Integrations** — wire connect/disconnect emails + build the OAuth-expiry
   cron.

## Non-goals

- No per-channel (email vs in-app) independent preference — explicit user
  decision, email mirrors in-app delivery mode.
- No SMS/mobile-push template changes — push already exists and is
  untouched.
- No redesign of the in-app inbox UI.
- No changes to WorkOS's actual invite/auth token mechanics, only the
  visible email around it.
