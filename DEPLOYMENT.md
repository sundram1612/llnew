# Free Deployment Guide: StudySpot (Vercel + Neon PostgreSQL)

Deploy StudySpot live on the internet for **\$0/month** using **Vercel (Hobby)** and **Neon (Free PostgreSQL)** (or Supabase).

---

## Step 1: Create a Free Cloud PostgreSQL Database (Neon)
1. Go to [neon.tech](https://neon.tech) and sign up for a free account.
2. Create a new project (e.g. `studyspot-db`).
3. Copy the **Connection String** (Pooled connection string, e.g. `postgresql://...@...neon.tech/neondb?sslmode=require`).

---

## Step 2: Push Your Code to GitHub
1. Create a new repository on [github.com](https://github.com) (public or private).
2. In your project folder (`llnew`), run:
   ```bash
   git init
   git add .
   git commit -m "Ready for Vercel deployment"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```
   *(`.env` and `node_modules` are already ignored by `.gitignore`.)*

---

## Step 3: Deploy on Vercel (Free)
1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. Click **Add New → Project** and import your GitHub repository.
3. Under **Environment Variables**, add these 3 variables:
   - `DATABASE_URL` = your Neon PostgreSQL connection string from Step 1
   - `AUTH_SECRET` = any long random string (e.g. 32+ characters)
   - `TZ` = `Asia/Kolkata`
4. Click **Deploy**.
   - `vercel.json` automatically runs `prisma generate && prisma db push --accept-data-loss && npm run build`, creating all database tables on your Neon DB during the build.
   - On the very first visit to your live URL, StudySpot automatically initializes the Ground Floor location, Boys & Girls compartments (100 seats), default settings, and demo accounts (`admin@studyspot.internal` / `admin123` and `student@studyspot.internal` / `student123`).

---

## Step 4: Verify Live Site
- Visit `https://your-app.vercel.app`
- Optional health check: `https://your-app.vercel.app/api/health` → should return `{ "ok": true, "db": "connected", "activeSeats": 100 }`.
