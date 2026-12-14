<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Shipping

Open Skate runs on Vercel at https://openskate.org. GitHub `main` is the source of truth. To ship, commit and push to `main`: `.github/workflows/deploy.yml` runs lint, types and tests, then deploys with the `VERCEL_TOKEN` repo secret. Pull requests get preview deploys. Use `npm run deploy` only as a fallback; it refuses unless local `main` equals GitHub. Never commit the token. Details: `DEPLOY.md`.
