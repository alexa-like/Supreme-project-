# Supreme Talented Spiritual Home — Full-Stack Web, SaaS Operations & Android Platform

Complete web storefront, customer order & consultation portal, secure SaaS admin dashboard, Supabase PostgreSQL + Storage adapter, Vercel serverless config, PWA installability, and GitHub Actions Android APK/AAB pipeline for **Supreme Talented Spiritual Home** (Ile Olubere, Masifa Area, Ogbomoso, Oyo State, Nigeria).

## Business Details Configured
- **Brand:** Supreme Talented Spiritual Home (`Imodoye Supreme Talented Spiritual Home`)
- **Primary WhatsApp / Phone:** `+2348033663222` (`08033663222`) · Secondary label phone: `08066159510`
- **Email:** `adebayoyekeen6@gmail.com`
- **Address:** Ile Olubere, Masifa Area, Ogbomoso, Oyo State, Nigeria
- **Hours:** Mon–Sat, 8:00 AM – 8:00 PM (Sunday: WhatsApp enquiries only)

## 1. Local Development
```bash
npm install
npm run dev
```
Runs the Express + Vite full-stack server on `http://localhost:3000`.

## 2. Supabase Database & Image Storage Setup
1. Create a Supabase project and open **SQL Editor**.
2. Run the full SQL script in `supabase/schema.sql` (creates `products`, `delivery_zones`, `orders`, `consultations`, `faqs`, `gallery_items`, `analytics_events`, `store_settings`, `admin_credentials`, RLS policies, and the `product-images` public Storage bucket).
3. Configure environment variables in `.env` or Vercel Project Settings:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET=product-images`
   - `ADMIN_PASSWORD` (optional; if unset, the first-run Admin Claim screen lets you initialize an `scrypt`-hashed admin password)
   - `ADMIN_SESSION_SECRET` (required for stable serverless admin sessions; keep it identical across deployed instances)

## 3. Vercel Deployment
- `vercel.json` routes `/api/*` to `/api/index.ts` and serves the built `dist/` SPA + PWA.
- Set the Supabase environment variables and `ADMIN_PASSWORD` in Vercel before deploying.

## 4. Android APK & Google Play AAB (GitHub Actions)
- Workflow: `.github/workflows/build-android.yml`
- APK workflows use the public custom domain `https://supreme.alexstudiohq.com` by default. To override it for a manual build, pass the `backend_url` input in GitHub Actions; use a public custom domain, not a protected `*.vercel.app` deployment URL. The Customer and Admin APKs call the same `/api/*` backend.
- For Play Store release signing, add Repository Secrets:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- Download `supreme-talented-android-apk` and `supreme-talented-play-store-aab` directly from the GitHub Actions run artifacts.
