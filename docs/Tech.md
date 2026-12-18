# MenuQR - Tech Stack & Development Rules

## Tech Stack
- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript (Strict mode)
- **Styling**: Tailwind CSS 4.x + shadcn/ui components
- **Database & Auth**: Supabase (PostgreSQL, Row Level Security; `@supabase/ssr` for cookie-based auth)
- **Storage**: Supabase Storage bucket `menu-item-images` (public, 2 MB limit, JPG/PNG/WebP)
- **QR codes**: `qrcode.react`
- **Testing**: Vitest (`pnpm test` runs `vitest run`)
- **Package Manager**: pnpm
- **Deployment**: Vercel

## Development Rules
1. Always use `pnpm` for package management.
2. Prefer server components by default; use `'use client'` only when necessary (e.g., hooks, event listeners).
3. Keep UI components in `components/ui` (shadcn) and business logic in `lib/` or Server Actions (`lib/actions.ts`).
4. Never commit `.env` files. Use `.env.local` for local development. `.gitignore` ignores all `.env*` files but re-includes `.env.example`.
5. Write meaningful, conventional commit messages (e.g., `feat: add supabase client`, `fix: hydration mismatch in dashboard`).
6. All identifiers, aliases, comments, documentation and commit messages must be in English. Serbian is for chat only.
7. Data access: read public data with the anonymous client; use the cookie-based server client (`createServerSupabaseClient`) for anything tied to the owner session. Never use a service-role key in app code.
8. Writes go through Server Actions, never directly from components. Every write follows the BOLA/BFLA checklist (see `Agent.md`): validate the payload -> resolve the owner from the session -> check ownership -> scope the write by owner -> RLS as the last wall (never the only wall).
9. No silent failures: surface errors to the user (error state / message) or log them; never swallow them quietly. No `console.log` in production code.
10. Analytics maths runs in UTC and is aggregated server-side; raw scan rows (including `ip_hash`) must never be sent to the browser.