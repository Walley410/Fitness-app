# Block Trainer

A personal training app for iPhone, built as a web app you add to the home screen.

- **9-week blocks:** 4 weeks of Phase 1, a deload week, then 4 weeks of Phase 2. Generate a block from a split, then edit days, exercises, sets, reps and Phase 2 swaps.
- **Calendar:** every planned and finished session, with deload weeks highlighted.
- **Workout logging:** weight and reps per set, last time's numbers, a suggested weight (double progression, 60% on deload), rest timer and notes.
- **Exercise library:** about 47 built-in movements. Add your own and attach an instructional video link to each.
- **Body weight:** daily weigh-ins with a 7-day average chart.
- **Progress photos:** front, side and back, compared side by side.
- **Food:** daily calories and macros. Enter them by hand, import a MyFitnessPal CSV export, or have an iPhone Shortcut send them from Apple Health every night.

Everything is saved on the phone first, so the app works offline. When you sign in, it syncs to your own free Supabase project as a backup.

## Run locally

```bash
npm install
npm run dev
```

## Set up the Supabase backup (one time, about 5 minutes)

1. Create a free account at https://supabase.com and make a new project.
2. Open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Under **Project Settings → API**, copy the **Project URL** and the **publishable (anon) key**.
4. In the app, go to **More → Settings → Cloud backup**, paste both values, and tap **Connect**. Then tap **Create account**, confirm the email, and sign in.

The publishable key is safe to keep in the app: row-level security means each signed-in user can only see their own rows and photos.

You can also bake the two values into the build instead of entering them by hand. Create a `.env.local` file with `VITE_SUPABASE_URL=...` and `VITE_SUPABASE_KEY=...`.

## MyFitnessPal → Apple Health → app

MyFitnessPal has no public API for personal apps, but it writes your food totals to Apple Health. **Settings → Apple Health and MyFitnessPal** creates an import key and walks you through a Shortcut. The Shortcut posts each day's calories, protein, carbs, fat and latest scale weight to `rpc/import_health`, and you can set it to run automatically every night.

## Deploy

`npm run build` writes a static site to `dist/`. Host it on any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages). Open the URL in Safari on your iPhone, tap **Share → Add to Home Screen**, and it opens full screen from then on.
