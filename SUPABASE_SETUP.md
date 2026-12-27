# Shared orders backend and staff dashboard

The public site remains a static GitHub Pages app. Supabase supplies managed Postgres, authentication, and the order API. The browser receives only the project URL and publishable/anon key; Row Level Security and database functions enforce access. **Never place a Supabase service-role/secret key in the frontend, `.env`, GitHub Actions, or this guide.**

## 1. Create the free backend

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard) and save the database password somewhere private.
2. Open **SQL Editor → New query**. For a fresh project, run every SQL migration in `supabase/migrations/` in filename order. For an existing project, run only migrations that have not already been applied. Do not rerun earlier files or skip unapplied files; later files update earlier functions and policies.
3. In **Project Settings → API**, copy the **Project URL** and the **publishable/anon key**. Do not copy a secret/service-role key.
4. In **Authentication → Providers / URL Configuration**, keep customer sign-up disabled. Staff accounts should be invited/created only by the restaurant owner.
5. Create the first staff login in **Authentication → Users → Add user**. This is the one-time Super Admin bootstrap. In SQL Editor, grant that account staff access and set its role to `super_admin` (replace the email):

   ```sql
   insert into public.staff_users (user_id, display_name, role)
   select id, 'Restaurant owner', 'super_admin'
   from auth.users
   where lower(email) = lower('owner@example.com')
   on conflict (user_id) do update set role = 'super_admin';
   ```

   This is the only initial database bootstrap. After the owner can sign in as Super Admin, create staff, change roles, block/unblock and reset accounts in the dashboard. Do not repeat this SQL for routine account management.

   Super Admins can create inactive product drafts, but an Admin must assign a positive price before a product can be made available. This preserves the price-approval boundary while allowing the owner to manage the catalog.

## 2. Configure local development

Copy `.env.example` to `.env.local` and set:

- `VITE_SUPABASE_URL` to your Supabase Project URL.
- `VITE_SUPABASE_ANON_KEY` to its publishable/anon key.

These are public client credentials; database access is controlled by RLS. Never use a `service_role` key.

## 3. Configure GitHub Pages

In GitHub, open **R1e2h3a4b/gig → Settings → Secrets and variables → Actions → New repository secret**. Add these two secrets exactly:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Push to `main` (or manually run **Deploy to GitHub Pages**). The workflow runs tests, checks dependencies, builds with those two public values, then deploys the frontend. Visit `https://r1e2h3a4b.github.io/gig/#/staff` and sign in using a staff account. Keep GitHub Pages source set to **GitHub Actions**.

## What the backend does

- The menu is read from the shared database.
- Orders are inserted into shared Postgres and receive a server-generated, sequential order number.
- The database looks up current prices itself, validates quantities/order type/delivery fee/order cap, and saves a snapshot of each line item.
- Authenticated staff can see recent orders, contact customers, manually verify MoMo against the business account, confirm venue cash collection, and advance order status. The database refuses the `preparing` status until staff verifies payment, and refuses `completed` until the order is `ready`.
- Customer-supplied transaction references are hints only. Staff must independently check the business's MoMo account/history. No payment processor is connected, and the app cannot confirm money moved.
- After a customer submits an order, the order slip uses a random access token to display the current staff-controlled status and payment verification; the RPC reveals no customer details and does not require the customer to create an account.
- Staff credentials are not embedded in the public app. Staff authorization uses the `staff_users` table plus RLS/security-definer RPC checks.

## Important operational/security notes

- This is a small-business starter backend, not a payment gateway or an order-volume/abuse protection service. The public order RPC accepts anonymous requests; before advertising at scale, add CAPTCHA/rate limiting and configure backup/retention policies in the Supabase project.
- Do not store sensitive financial credentials, card numbers, PINs, or one-time passwords in an order or transaction reference.
- The current order table retains customer contact/address information. Set an appropriate retention policy for your business and local privacy requirements; delete old orders securely when no longer needed.
- On a shared device, customers should use **Clear order details** after handoff; this clears the local browser copy, not the restaurant's shared order record.
- Supabase free-plan availability/limits may change. Check the current plan terms and project inactivity policy in Supabase; GitHub Pages remains the frontend host.
- If the dashboard shows missing configuration, verify the two GitHub secrets and rerun the workflow. Never paste the service-role key into the app or a public repository.
