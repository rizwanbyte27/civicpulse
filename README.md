# CivicPulse

Citizens report civic problems (potholes, broken streetlights, garbage, drainage,
water leaks). Each report goes to the right department, an officer fixes it and
submits a photo and GPS location as proof, an admin verifies the location, and
the citizen confirms the fix before the case is closed.

| Part | Folder | Built with |
| --- | --- | --- |
| Website | `client/` | React + Vite, Leaflet map |
| API | `backend/` | Python, Django, Django REST Framework |
| Database, login, photos | Supabase | Postgres, Supabase Auth, Supabase Storage |

## How login works

1. The website signs people in with Supabase Auth (email + password).
2. Every API request carries the person's Supabase token.
3. The Django API checks the token and looks up the person's row in `users`.
4. The role on that row (`citizen`, `officer`, `admin`) decides what they can do.
   New sign-ups are always citizens. An admin sets officers and admins in the
   database (see `supabase/proposed/03_make_staff_accounts.sql`).
5. New passwords (sign-up and password reset) are checked against known data
   leaks with Have I Been Pwned's free Pwned Passwords service. Only the first
   5 characters of the password's SHA-1 hash leave the browser. If the service
   can't be reached within 4 seconds, the password is allowed. Supabase's own
   leaked-password protection needs the Pro plan; this check runs in the
   browser, so it guides normal users but can't stop someone who calls Supabase
   directly. Tests: `cd client && npm test`.

## One-time Supabase setup (review before running)

These files are **not applied yet**. Read them, then run them in the Supabase SQL editor:

- `supabase/proposed/01_enable_rls.sql`: blocks direct access to the tables from the browser.
- `supabase/proposed/02_issue_photos_bucket.sql`: creates the photo bucket and its upload rule.

## Run it on your laptop

API:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env              # then fill in your own values
python manage.py runserver 8000
```

Do not run `python manage.py migrate` against Supabase: the tables already exist
and the models are set to never change them.

Tests (they use a temporary SQLite database, not Supabase):

```bash
python manage.py test
```

Website:

```bash
cd client
npm install
cp .env.example .env              # then fill in your own values
npm run dev
```

## Deploying (not done yet)

Two Vercel projects from this one repository:

1. **API:** Root Directory `backend`. Vercel detects Django from `WSGI_APPLICATION`.
   Add the variables from `backend/.env.example` (with `DJANGO_DEBUG=false`
   and `CORS_ALLOWED_ORIGINS` set to the website's address).
2. **Website:** Root Directory `client`, framework Vite. Add the variables from
   `client/.env.example`, with `VITE_API_URL` set to the API's address plus `/api`.

Then add the website's address to Supabase > Authentication > URL Configuration
so confirmation and password-reset emails link back to it.
