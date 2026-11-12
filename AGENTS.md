# ReValue: rules for coding agents (Codex, Claude Code, etc.)

The Next.js app lives in `revalue/`. Its own `revalue/AGENTS.md` has the Next.js notes; read both.
Where the work stands and what's next: `HANDOFF.md`.

## Who does what

- **This seat does frontend only**: pages, components, styles, copy, client hooks.
- **Backend belongs to teammates (zaid-y)**: `revalue/src/app/api/**`, `revalue/supabase/**`
  (SQL, migrations, RLS), payments and payouts (`src/lib/opn.ts`, `payouts.ts`, `orders.ts`,
  `walletServer.ts`), Supabase and Vercel settings. Don't change these. If the frontend needs
  something from the backend, write it down in a spec file (for example `revalue/SELLER-SHOP.md`)
  instead of editing backend code.

## Git (always)

1. Pull first, every time: `git pull --rebase --autostash`
2. Commit and push straight to `main` after each finished change. No feature branches unless asked.
3. **Never force-push** (`--force`, `--force-with-lease`) and never rewrite pushed history.
4. If the pull hits conflicts, keep the teammate's logic and re-apply your change on top.
5. Never commit secrets: `.env.local`, API keys, tokens, passwords. Never paste them in chat or logs.
6. Commit messages in English: a short subject saying what changed, then why if it isn't obvious.

## Tests

- New logic (a branch, a parser, money, security): write the failing test first, then the code.
  Tests written after the code only confirm what the code already does.
- Test what matters, not every line. Tests live next to the code as `src/lib/*.test.ts`.

## Before every push (run in `revalue/`)

```bash
npm test
npx tsc --noEmit -p .
npx eslint src --quiet
npx next build
```

All must pass. If the dev server serves stale CSS, stop it, delete `revalue/.next/dev`, start again.

## Design rules

- Colours only from the theme tokens in `src/app/globals.css` (`bg-page`, `text-fg`, `bg-surface`,
  `text-fg-muted`, `tone-*`, …). The light page is the team colour `#fff4e5`; there is a night theme.
- Headings: `type-h1`, `type-h2`, `type-h3`. Spacing on the 8-point grid (4, 8, 16, 24, 32, 48, 64 px).
  Layout: `page-width` and `grid-12` (12 columns on desktop, 4 on phones).
- Accessibility: WCAG 2.1 AA contrast, real `<button>`/`<a>`/`<label>`, 44 px touch targets on phones,
  respect `prefers-reduced-motion`.
- User-facing copy is Thai. Check every page at 375 px and 1440 px: no horizontal overflow.
- Real-money features stay in test mode (Opn test keys only).
