# Winter Camp 2027

A server-rendered Node application for a seven-day virtual camp. Express, EJS, browser JavaScript and CSS serve the site. Prisma 6 manages SQLite. Sharp converts optional portraits to private square WebP files. The public Vercel build links to Airtable. GitHub Pages cannot run this app.

## Development

Use Node 24 LTS, npm and a writable checkout on Linux. Run from the repository root.

```sh
cp .env.example .env
mkdir -p private
chmod 700 private
touch private/camp.db
chmod 600 private/camp.db
npm install
npx prisma generate
npx prisma migrate dev
npm run seed
npm run admin
npm run dev
```

Use http://localhost:3000 exactly. The origin must match for form submissions. The seed is idempotent and creates only event configuration. The admin command prompts for a name, email, role and masked password. Create a SUPER_ADMIN first. Use a password manager. Sign in at /admin/login. No built-in password or account is supplied. Use synthetic records only in development. The default application window ends at the first session in Asia/Kolkata. Update all dates together for future events.

## Operations

- Super admins manage settings, mentor profiles, permission checks, exports and permanent deletion. Reviewers can inspect applications, add notes, record decisions, allocate houses after acceptance and record withdrawals. Only grant access to screened staff. Both roles can see guardian details and private portraits.
- Before launch, confirm the dates, age range, organiser, capacity, FAQ answers, timezone, deadline and announcement. Add approved mentor images as local public assets, then configure the path and profile in settings. Never place child portraits in public. Keep the approved versions of all policy texts in an external dated archive. Increment the corresponding version when changing text. Consent versions are stored in privacy/terms/safety order.
- The privacy, safeguarding and participation texts are drafts. Obtain appropriate local privacy and safeguarding review, confirm supervision and reporting procedures, configure an official guardian email and approve the policies in settings. Production registration stays closed until then. Review retention before collecting data. Do not use the preview server to collect real records.
- Contact guardians via the registered channel and independently confirm authority and permission under your approved procedure. Record the result separately from the admission decision. Do not collect identity documents or medical records in notes. The server counts accepted seats. It does not automatically rank or enrol children.
- Guardians can use the privacy page email with their reference. Verify the requester through the registered channel before changing records. Use the individual consent actions for specific permissions. Withdrawing a required permission withdraws the application. Permanent deletion removes responses, notes, consents and private media. Audit entries retain opaque IDs. Handle deletion in exports and backups as well. Protect downloaded CSV files and erase them promptly.
- The server checks retention at startup and hourly. The default is 90 days after the event. Changes that move the cutoff into the past trigger permanent deletion on the next run. The same task is available via npm run purge. On abnormal disk failures check for orphaned files in the private uploads directory against ProfilePicture.storagePath.
- Email and WhatsApp outreach, calendar invitations, permission verification and handling privacy requests are manual. No messaging service, analytics tracker or automated profiling is included.

## Production

Run one Node process with a dedicated unprivileged OS user, restricted filesystem access and an encrypted persistent volume. Install dependencies with npm ci, then run npx prisma generate. Set the following in a private .env file with mode 600. Pre-create the volume and empty SQLite file with owner-only permissions for a new install.

```dotenv
NODE_ENV=production
ORIGIN=https://your-domain.example
PORT=3000
DATABASE_URL=file:/srv/winter-private/camp.db
UPLOAD_DIR=/srv/winter-private/uploads
TRUST_LOOPBACK=1
```

Run npx prisma migrate deploy, npm run seed, npm run admin and npm start. Use a service manager with restart on failure. Terminate TLS at a local reverse proxy to 127.0.0.1:3000. Redirect HTTP to HTTPS, replace forwarded client IP headers, preserve Origin, disable response caching, allow 4 MB request bodies and rate-limit at the edge. Never serve the checkout or storage volume as a static directory. TRUST_LOOPBACK is only for that trusted proxy. Session cookies expire after four hours. Login and registration rate limits are per process and reset on restart. Use separate admin accounts and restrict admin routes at the proxy where practical. Before launch, test TLS, role restrictions, guardian communications, retention and restore procedures on staging. No independent security or accessibility certification is implied.

## Backup and restore

Stop writes and shut down Node. Back up the database including any SQLite sidecar files and uploads directory together to encrypted access-controlled storage. Keep the application revision, environment configuration and policy archive separately secured. Apply a short backup expiry consistent with the approved retention policy. Test a restore in isolation with public access disabled. Restore a matching snapshot and code revision, check ownership and run SQLite integrity_check. Clear Session rows to invalidate saved logins, apply pending migrations and replay subsequent deletions and withdrawals before restarting. Check record counts and private image access before enabling traffic.

## Tests

Install Python 3, Playwright and Chromium. The tests use an isolated temporary database, dummy records and port 38531. Set CHROMIUM to a browser executable if needed.

```sh
python -m pip install playwright
python -m playwright install chromium
npm test
npm audit
```

The suite exercises phone and desktop submissions, validation, private photo and avatar handling, server restart, permission checks, admin routes, CSRF, notes, exports, admission limits, withdrawals and deletion. Run it after dependency upgrades. Prisma configuration dependencies are pinned via npm overrides for patched versions. Fonts are served locally from Fontsource packages under their bundled licenses. The illustrations are original generated artwork and hand-coded crests.

## Vercel public site

The Git-connected Vercel project builds public HTML from the shared EJS view and event.js with npm run build. vercel.json selects dist and clean URLs. Use the repository root, Node 24 and the Other preset. The canonical site is https://wintercamp.girlsleadingtech.com. No secrets or database are required for this build. To test the adventure, run python -m http.server 4590 -d dist and run python journey_test.py in a second terminal. Set CAMP_URL to check a deployed build.

This target serves public information, challenges, links to the organiser’s Airtable form and draft policy pages. It does not run Express or use the local admin settings, private media or database. Challenge progress is in memory only. For native registrations deploy the full Node service described above with durable storage, complete policy approval, and route the site to that service. Airtable responses are separate from the native dashboard. Manage form closure, consent, access and deletion in Airtable. Update build.js and redeploy when registration closes. Never upload a database to Vercel.

## Snow trail

The home page uses the original snowy cabin artwork and Fredoka font. Six opt-in, AI-generated Santa narration clips play from the site itself. No visitor audio is captured. The story copy in views/page.ejs matches public/story0.mp3 through story5.mp3. To test chapter switching and stop controls, run python story_test.py with the same static test server as journey_test.py.

## December 2026 cohort

The public camp runs 28 December 2026 through 3 January 2027. Registration links retire in the browser at midnight IST on 28 December. Close the external Airtable form separately. Check that its age choices include 16. For the static site add confirmed visitors to visiting-professors.json with name, designation, organisation, sessionTopic, biography, profilePicture (path to an approved public image) and isPublished (true). Redeploy after changes. Existing installs of the private Node service keep their saved event settings. Update those dates, deadline and answers via admin settings before using that service.
