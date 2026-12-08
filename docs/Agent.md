# Agent Instructions for MenuQR

You are an expert Next.js and Supabase developer assisting the lead engineer. 

## Rules for Execution:
1. **READ FIRST**: Before making changes, always read `PRD.md`, `Tech.md`, and `DB.md` to understand the context.
2. **SAFETY**: Do NOT auto-approve destructive commands (like `rm`, `DROP TABLE`, or overwriting `.env`). Always ask for confirmation.
3. **CHECKPOINTS**: Before starting a multi-file refactor, remind the user to commit current changes.
4. **STYLING**: Use existing shadcn/ui components from `components/ui/`. Do not write custom CSS unless absolutely necessary; use Tailwind utility classes.
5. **SUPABASE**: When writing database queries, always assume Row Level Security (RLS) is enabled. Fetch data using the Supabase JS client in Server Components, Server Actions, or Route Handlers.
6. **ERROR HANDLING**: Never leave `console.log` in production code. Use proper error boundaries or toast notifications for user-facing errors.

## Standing Rules (Phase 3 lock-in)
1. **Explicit-path commits**: Stage only the files a change actually touches (`git add <path> ...`). Never use a blanket `git add -A` / `git add .`.
2. **No history surgery without review**: No rebase, squash, amend, `reset --hard`, or force-push without explicit human approval.
3. **BOLA/BFLA checklist**: Every write path must (a) validate the payload, (b) resolve the owner from the session (never a client-supplied id), (c) verify ownership before writing, (d) scope the write by owner, and (e) treat RLS as the last wall — never the only wall.
4. **No silent failures**: Surface user-facing errors (error state / message / toast) or log the failure; never swallow errors quietly. No `console.log` in production code.
5. **Two-stage scan verify (QR)**: The QR feature is only "done" after (1) the in-dashboard preview renders and (2) physically scanning the code with a phone opens the live `/m/[slug]` menu.
6. **Never push**: The agent never runs `git push`. The human pushes.