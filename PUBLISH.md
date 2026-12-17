# Free Hosting & Publishing Guide (No Play Store Needed)

Everything is pre-built and packaged inside `release/` for **100% free hosting on MonsterASP.NET** (ASP.NET Core 8 + Free MS SQL Server + Free HTTPS + WebSockets for live notifications, no credit card required) with **direct Android APK download** right from your own website.

```text
release/
├── samaritan-monsterasp.zip      # Ready-to-upload single ZIP for MonsterASP.NET (API + Web PWA + APK)
├── api/                          # Unpacked .NET 8 Release folder (same contents as the ZIP)
├── web/                          # Standalone static Web/PWA + downloads/samaritan.apk
└── android/
    ├── samaritan-v1.0.0.apk      # Signed Android APK (also bundled at /downloads/samaritan.apk)
    └── samaritan-v1.0.0.aab      # Optional Google Play bundle (only if you ever choose Play Store later)
```

---

## Step-by-Step: Deploy Free on MonsterASP.NET (5 Minutes)

### 1. Create Your Free Account & Site
1. Sign up free at **https://www.monsterasp.net/** (no credit card required).
2. In the dashboard, create a **Free Website** (you get a free URL like `https://yoursite.runasp.net`) and select **.NET 8** as the runtime.
3. Enable **Free SSL (HTTPS)** for your site in the MonsterASP.NET dashboard.

### 2. Create Your Free SQL Server Database
1. In the MonsterASP.NET dashboard, go to **Databases → MS SQL** and create a **Free Database**.
2. Copy the **Connection String** shown for your database (server host, database name, username, password).

### 3. Upload `samaritan-monsterasp.zip`
1. Open **Websites → Manage → File Manager** on MonsterASP.NET.
2. Delete the default placeholder files inside `wwwroot` (the site root on MonsterASP.NET).
3. Upload **`release/samaritan-monsterasp.zip`** and click **Unzip / Extract** in the File Manager, then delete the uploaded `.zip` file.

### 4. Edit `appsettings.Production.json`
In the MonsterASP.NET File Manager, open `appsettings.Production.json` (a fresh random 64-char `Jwt.Secret` is already generated inside it!) and update these 4 fields:
1. `ConnectionStrings.DefaultConnection` → paste your MonsterASP.NET SQL Server connection string (keep `TrustServerCertificate=True;Encrypt=False`).
2. `Jwt.ValidIssuer` & `Jwt.ValidAudiences` → replace `https://YOUR_SITE.runasp.net` with your real site URL.
3. `Cors.AllowedOrigins[0]` → replace `https://YOUR_SITE.runasp.net` with your real site URL.
4. `SeedAdmin.Password` → set your preferred strong Administrator password.

*(Tip: Also delete `appsettings.json` on the server OR update it with the same values so production never falls back to `Server=localhost`.)*

### 5. Restart Site & Verify!
1. Click **Restart** in the MonsterASP.NET dashboard.
2. On first request, `SamaritanAPI` automatically applies all EF Core database migrations, seeds roles (`Administrator`, `SubLeader`, `ServantDialler`), and creates your `admin` account.
3. Visit **`https://yoursite.runasp.net`** — sign in with `admin` and your chosen password!

---

## Distributing the Android App for Free (No Play Store!)

Your signed Android APK (`samaritan-v1.0.0.apk`) is already hosted inside your website at:
- **`https://yoursite.runasp.net/downloads/samaritan.apk`**
- And there is a **"Download Android App (.apk)"** button directly on the **Sign in** page and the **Alerts** page!

### How Volunteers Install It
1. Open `https://yoursite.runasp.net` on an Android phone.
2. Tap **Download Android App (.apk)** (or tap Chrome's **Install app / Add to Home screen** for the PWA).
3. Open the downloaded `Samaritan.apk` and allow **Install unknown apps** when Android prompts.
4. On the app's **Sign in** screen, enter `https://yoursite.runasp.net` under **API server settings** → tap **Save URL** → sign in!
5. Allow **Notifications** when prompted — live Android OS alerts arrive directly in Android's status bar and notification shade.

---

## Rebuilding Later After Code Changes

To rebuild the signed APK with your live site URL baked in as the default:
1. Update the default native URL in `SamaritanWeb/src/app/core/api.ts` (replace `http://10.0.2.2:5090` with `https://yoursite.runasp.net`).
2. Bump `versionCode` / `versionName` in `SamaritanWeb/android/app/build.gradle`.
3. Rebuild:
   ```powershell
   cd SamaritanWeb
   npm run build
   npx cap sync android
   cd android
   .\gradlew.bat assembleRelease
   ```
4. Copy `SamaritanWeb/android/app/build/outputs/apk/release/app-release.apk` to `wwwroot/downloads/samaritan.apk` on your host.

### Important: Back Up Your Release Keystore
Keep an offline backup of these two gitignored files so future APK updates install cleanly over older versions without uninstalling:
- `SamaritanWeb/android/samaritan-release.jks`
- `SamaritanWeb/android/keystore.properties`

---

## Alternative: Self-Hosted Docker (`Dockerfile` + `docker-compose.yml`)
If you ever move to a VPS or Docker host, copy `.env.example` to `.env`, set your secrets, and run:
```bash
docker compose up -d --build
```

---

## Auto-Deploy on `git push` (GitHub Actions + MonsterASP.NET)

The workflow `.github/workflows/deploy-monsterasp.yml` automatically builds Angular + .NET 8 and deploys **only changed files** whenever you push to `main` (without touching `appsettings.Production.json`, `logs/`, or `wwwroot/downloads/samaritan.apk`).

### Setup Once (2 Minutes)
1. In MonsterASP.NET → **Websites → Manage → Web Deploy**, copy:
   - **Service URL / Server** (e.g. `site12345.siteasp.net` — host only, without `https://` or `:8172`)
   - **Site Name** (e.g. `site12345`)
   - **User Name**
   - **Password**
2. In your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**, add:
   - `MONSTERASP_PUBLISH_URL` → your Web Deploy server host
   - `MONSTERASP_SITE_NAME` → your site name
   - `MONSTERASP_USERNAME` → your Web Deploy username
   - `MONSTERASP_PASSWORD` → your Web Deploy password
3. Push to `main` (or click **Actions → Deploy Samaritan to MonsterASP.NET → Run workflow**).

---

## Live-Updating Android APK (Zero Reinstalls for UI Updates)

Once your site is live at `https://yoursite.runasp.net`, run this **once** to build a signed Android APK that loads your live UI while keeping native Android OS notifications:

```powershell
.\SamaritanWeb\scripts\build-live-apk.ps1 -Url "https://yoursite.runasp.net"
```

Upload the generated `release/android/samaritan-live-v1.0.1.apk` once to `wwwroot/downloads/samaritan.apk` on MonsterASP.NET. After that, every `git push` updates both the website and all installed Android apps automatically.
