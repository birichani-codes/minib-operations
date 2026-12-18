# Mini/B — Staff demo workspace

Private Mini/B operations app with persistent dummy staff accounts, server-enforced department permissions and shared D1 demo records. Separate from Threshold. The teal/copper/light/dark design uses the previously reviewed Instagram references.

## Ready-made logins

All 17 demonstration accounts use **MiniB@Demo2026!**. Expand **Available accounts & permissions** on the login screen and choose one to fill the form, then click Sign in.

| Area | Head | Officer |
| --- | --- | --- |
| Security | security.head | security.officer |
| HR | hr.head | hr.officer |
| Sales | sales.head | sales.officer |
| Marketing | marketing.head | marketing.officer |
| Procurement | procurement.head | procurement.officer |
| Accounts | accounts.head | accounts.officer |

Management usernames: **admin**, **manager**, **admin.manager**, **md**, **chief**. Missing demo accounts seed into D1 on the first authenticated request and survive refreshes and deployments. The known demo password is intentional: these are test identities for fictional records, not production staff accounts. Seeds never reset an existing user's password or role. Do not regenerate demo-accounts.json on deployment.

## Permissions

- Administrator: manage account active status, additional Manager grants and client directory; read/write operations. Admin alone cannot review reports or approve security recommendations.
- Manager / Managing Director / Chief Officer: read across departments and security; review submitted reports. Operational records are read-only.
- Department head: read department activities and submitted reports; manage department activities, own reports, and review another creator's report. Security head also manages cases, projects and client/site directory.
- Department officer: read department activities and submitted reports; create/update own activities and reports. Security officer also manages Security cases/projects, with read-only client/site access.
- Draft reports stay private to their author and administrator. Submitted reports cannot have their content edited during review. Reviewed reports are read-only. Nobody can review their own report.
- API reads filter records; API writes recheck role, department and ownership independently of navigation visibility. Record creators/reviewers and timestamps come from the server, not submitted identities.

## Authentication and storage

The original ChatGPT private-site access gate remains in place. Demo accounts do not invite or grant real people access through that gate. After passing it, sign into a demo role. Sessions use random 256-bit tokens; only token hashes are stored. Cookies are HttpOnly, SameSite=Strict, Secure on HTTPS, and expire after eight hours. Sessions bind to the outer platform identity. Logout revokes the session. Passwords use per-account salts and PBKDF2-SHA256 at 100,000 iterations. Five failed attempts throttle an account for 15 minutes; no passwords or session tokens appear in responses or audit details.

Shared D1 records replace browser-only saving for this release. Existing browser-local records stay untouched at `minib:security-design:v1` and are not silently uploaded. Shared data starts with fictional Security examples. Local preview and hosted D1 are separate. New collections are not mirrored into localStorage. Writes use revision checks to avoid overwriting another staff save; refresh after a conflict. Sign-ins, sign-outs and successful saves record server audit events. This is basic audit history, not an immutable compliance archive.

## Features and limits

Security bookings, guarded investigation/follow-up/closure stages, security projects, six department activity logs, client/site directory, report draft/submission/review/change requests, printable reports, filtered exports and management summaries. Company/site suggestions do not rewrite historical case names. Incident reporting officer and report reviewer are stamped from the authenticated demo account.

Staff logins remain a demonstration. Password reset, automated staff invitations, MFA, verified employee identities, file attachments, SMS/email emergency distribution, production retention and specialist payroll/accounting workflows are not implemented. Emergency report submissions generate in-app reviewer notifications. Emergency case priority alone does not trigger an alert; submitting a case for review notifies management. All demo passwords are listed for testing, so do not store confidential business records in this shared demo.

## Structure and development

- `ui/`: browser modules, HTML and styles. `permissions.js` is shared with the Worker.
- `worker/index.js`: login/session handling, filtered reads, validated writes, revision checks and audit.
- `worker/demo-accounts.json`: persisted seed definitions with salted password hashes.
- `drizzle/`: ordered schema migrations. Do not edit applied migrations.
- `scripts/build.mjs`: bundles assets and shared server models into `dist/server/index.js` and packages the manifest/migrations.
- `scripts/dev.mjs`: local Node 24 SQLite adapter; platform identity simulation is local only.
- `tests/`: model, authentication and authorization regressions.

```
npm run build
npm test
npm run check
npm run dev -- --port 4173 --host 127.0.0.1
```

No dependencies are required. `.local/` is ignored. Hosting provisions the declared `DB` D1 binding. Browser QA tested HR officer creation/submission, logout, HR head review with authenticated attribution, and role-filtered menus. Automated tests authenticate every demo account and cover direct API attacks, cross-department reads/writes, ownership, self-review, immutable reviewed reports, session expiry/revocation, request origins, login throttling and conflicting saves.

## Presentation labels

The interface uses neutral operational wording in place of fictional/demo/preview notices. Internal sample flags, the known shared test password, account IDs and fixtures are retained; this wording update does not convert test identities or seeded incidents into verified production records. Production onboarding and unique per-person credentials remain outstanding.

## Render deployment

Use a Node Web Service, build command `npm run build`, start command `npm start`, Node 24 and health check `/healthz`. The included `render.yaml` configures a free prototype. `RENDER_EXTERNAL_URL` supplies the trusted public origin; set `APP_ORIGIN` when using a custom domain. The adapter ignores client identity and forwarded-host headers, and staff sessions and department permissions still apply.

This separate deployment has no ChatGPT access gate. All documented test accounts are accessible to visitors. Use sample records only. The existing ChatGPT-hosted app and D1 records are unchanged and are not migrated.

The default SQLite file is `.local/render.sqlite`. On a free Render instance, records reset when its filesystem is replaced on restart or deployment. For durable SQLite storage, use a paid service with a disk and set `DATABASE_PATH` to a file under that disk mount. Run one instance. No paid resources are provisioned by this blueprint.

## Manager and administration communication

Use **manager** for management only, **admin** for administration only, or **admin.manager** to demonstrate both roles. All use **MiniB@Demo2026!**. Existing MD and Chief accounts retain management review access. Nobody reviews their own report or security case. Department heads retain review permissions within their department. Account changes revoke sessions; the administrator cannot suspend their own account. Missing seeds are inserted without resetting existing accounts or grants.

- **Notifications**: reviewer alerts when reports or security cases are submitted; author alerts on review/change requests; report comment, access request, reply and staff access alerts. Latest 100 are displayed with an unread count, mark-read/all and 30-second polling while signed in. Recipients and visibility are enforced on the server; removing permissions hides notifications for inaccessible records.
- **Report conversations**: submit first, open a report, then choose Conversation. The author, permitted reviewers and administration can comment; readers remain limited to the report audience. Author identity and timestamps are server recorded. Comments never approve a report. Draft reports have no conversation.
- **Access requests**: managers create account/permission requests; administrators see all requests and managers see their own. Replies retain author, date and status. Admins move requests through Open, In progress, Completed or Declined, with a required explanation. Revision checks reject stale replies. Completing a request does not automatically grant permissions; make the explicit change in Staff access.
- **Staff access**: administration can suspend/reactivate existing accounts and explicitly assign/remove additional Manager permission. Primary department roles remain unchanged; admins create staff accounts with an initial password and a department/primary role; password reset and automated invitations remain future work. Staff account changes are audited.

Communication is in-app only; no SMS or email messages are sent. These demonstration identities share access within each deployed database; use sample records only. Render free storage can reset on restart or deployment.

## Security registers and monthly reporting

Security now has a case register, emergency register, consolidated company/description/remarks register, monthly summaries and a project register. Filter cases by division (Uganda, Nairobi, Mombasa, Tanzania), Booking / Non-booking category, stage and search; use Closed + Non-booking to show informal incidents that have been completed. New cases receive a server-generated SEC reference. Existing unclassified records display Not recorded. A Non-booking case can be converted to Booking with a formal booking reference, retaining its case number and history.

New detailed cases track nature, incident date, linked investigator, investigation commencement/completion, report submission, general remarks and final closure remarks. Calendar ordering and future-date checks run on the server. Recommendations keep a linked responsible officer, due date, agreement decision, decision-maker, follow-up state, completion date and remarks/history. Only permitted reviewers agree recommendations; every detailed action must be agreed and completed before case closure. Historic missing milestones are never invented. Closed cases stay read-only except for an attributed Security head record check.

The Security head (`security.head`) checks each included case with a note before monthly submission; changing the case invalidates the check. The Chief Officer (`chief`) creates a report for a month and adds commentary. Current-month drafts are allowed, but submission waits until the month has ended. Submission rebuilds and freezes the report figures and notifies active Managing Directors. Only a Managing Director (`md`) may approve or request changes; administration and the general Manager permission cannot approve monthly reports. Changes requested may be edited and resubmitted. Approved versions cannot be edited; the Chief Officer can create a new numbered draft with a revision reason, preserving earlier approvals. All demo passwords remain `MiniB@Demo2026!`.

Monthly schedules include opening/new/closed/carried cases, emergency incidents and submitted emergency staff reports, investigation/report milestones, recommendations, contributing officer names, regional totals and project descriptions/remarks. Opening + new − closed equals carried forward. Dates use East Africa time. Incident/closure dates determine the case balance; detailed status and recommendation history are captured from the register at preparation, with that limitation stated on the report. Undated legacy projects are listed separately from dated period totals. Approving a summary never closes its underlying cases. Print / save PDF uses the browser print dialog; case/project schedules export as CSV.

Emergency departmental reports now collect division and location, while remaining separate from incident records to avoid counting them twice. Notifications link to the monthly report and retain the existing audience restrictions. The additive `0002_security_monthly.sql` migration preserves existing workspace data. Render uses the existing `npm run build` / `npm start` commands; restart the service on the new source to run the migration. Free Render storage remains temporary.

## AI summaries

Open **AI summaries** after signing in. Select a department, reporting dates (EAT), optional exact location and report type; inspect the source preview; then generate a **Local draft (not AI)** or an external AI draft. Edit and save the narrative before submitting. Print / Save PDF preserves the fixed figures, narrative, limitations and source records. Download prompt prepares a text packet for manual use in Gemini or ChatGPT; inspect it before sharing.

External generation is disabled by default. Set `GEMINI_API_KEY` or `OPENAI_API_KEY` in the server environment, then use an Administrator account → AI summaries → AI settings to choose `gemini` or `openai`, enter a model ID available to your provider account, and enable generation. Keys are forwarded only by the Node server, never stored in browser assets or sent in API responses. Provider usage may incur charges. Each generation requires explicit confirmation before selected record content is shared externally; free-text records may contain personal information. There are no automatic provider retries. A request is limited to 200 records / 100 KB of source content, ten generation attempts per user per hour and a 45-second provider timeout. A failed or interrupted request is retained to prevent accidental duplicate generation under the same request ID; an explicit new request can be made from the preview. On hosted Worker deployments configure the same key as a Worker secret.

Summaries contain source references and a frozen snapshot. System-calculated metrics cannot be edited by AI or the narrative editor. Private draft department reports, staff directories and client contact directories are excluded. Financial totals are flagged as unavailable until the financial log is connected. Current statuses reflect generation time, rather than a reconstructed historical month-end balance; a location filter excludes records without an exact matching location. Source changes mark a draft as outdated and require a new draft before submission. Approved summaries retain their original snapshot.

Drafts are visible only to their author. Submitted summaries are visible to eligible reviewers. Security and All-department summaries must be prepared and submitted by the **Chief Officer**, with approval or changes requested by a separate **Managing Director**. Other department summaries can be submitted by their author and reviewed by another department head or management account with department access. Approved summaries are readable by staff authorized for that department. Review decisions notify the author, submissions notify reviewers, and saved edits, original narrative, provider metadata, decisions and source snapshots are retained. Administrators configure AI but cannot approve their own reports or gain management permissions implicitly. This workflow sits alongside the existing official security monthly reports; generating an AI summary does not approve or alter those reports.

Run `npm run build`, `npm run check` and `npm test` before deployment. The Node adapter applies migration `0003_ai_summaries.sql` automatically. Render build command remains `npm run build`; start command remains `npm start`. No API key is required to deploy or use local drafts. The free prototype still uses ephemeral SQLite storage: records and provider settings may reset on redeploy/restart. Do not use prototype demo accounts for sensitive production records.
