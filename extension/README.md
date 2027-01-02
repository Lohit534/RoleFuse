# RoleFuse AI Apply — Chrome Extension (Phase 1, Manifest V3)

Isolated companion extension for **RoleFuse**. Does not affect the Next.js build.

## Installation (Unpacked in Chrome)
1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extension/` folder.
4. Open RoleFuse → **Dashboard → AI Apply Profile** and click **Connect Extension** to copy your short-lived Supabase session token.
5. Click the **RoleFuse AI Apply** icon in Chrome, paste the token, and click **Sign in with RoleFuse**.

## Supported Platforms (Phase 1)
- Greenhouse (`boards.greenhouse.io`, `job-boards.greenhouse.io`)
- Lever (`jobs.lever.co`)
- Ashby (`jobs.ashbyhq.com`)
- Standard HTML application forms

## Safety Guarantees
- Minimum permissions: `activeTab`, `scripting`, `storage`.
- Reads forms **only after explicit user click** on **Fill this form**.
- Highlights filled fields in **green** and fields needing review in **yellow**.
- **Never** overwrites existing non-empty answers.
- **Never** auto-submits applications.
- **Never** auto-answers sensitive, legal, demographic, visa, or salary questions.
- **Never** bypasses CAPTCHAs or login walls.
- **Never** stores backend secrets or Supabase service-role keys.
