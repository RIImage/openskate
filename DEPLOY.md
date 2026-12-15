# Deploying Open Skate

The app runs on Vercel at https://openskate.org. GitHub (`RIImage/openskate`, branch `main`) is the source of truth. What is live should always be the latest `main`.

## The one rule

**Push to `main` and it goes live.** `.github/workflows/deploy.yml` runs lint, the type check and tests, then deploys to Vercel production with a Vercel token. Pull requests get a preview URL. Any person or AI agent working on this repo follows the same path: commit, push, and let the workflow ship it.

If a check fails, nothing deploys and the site stays as it was.

## One-time setup

1. **Create the token.** vercel.com → Account Settings → Tokens → Create. Scope it to the team that owns the `open-skate` project. Set an expiry and note the date.
2. **Find the IDs.** In the Vercel project: Settings → General → *Project ID* (`prj_…`). Team settings → General → *Team ID* (`team_…`). On a personal account, use your user ID from Account Settings.
3. **Add three repo secrets.** GitHub → `RIImage/openskate` → Settings → Secrets and variables → Actions → New repository secret:
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`
4. **Keep app env vars in Vercel.** Supabase, Twilio, Resend, `SESSION_SECRET`, `CRON_SECRET` and `NEXT_PUBLIC_APP_URL=https://openskate.org` stay in Vercel → Project → Settings → Environment Variables. The workflow pulls them at build time. Don't put them in GitHub.
5. **Don't also connect Vercel's GitHub app.** If you do, each push deploys twice. Use one or the other.

Until the secrets exist, the workflow still runs the checks and skips the deploy with a warning.

## Project IDs (not secret)

- `VERCEL_ORG_ID` = `team_n9bASQfqTbj4SfKmPdaw7A33`
- `VERCEL_PROJECT_ID` = `prj_AsyqV57ncI63LNz44ZaLT0sBTzRS`

## Claude cloud sessions

The Claude Code cloud environment named **openskate** holds the Vercel token as a network secret for `api.vercel.com`. The proxy adds it to requests, so no session ever sees the token. Any session on that environment can run `npm run deploy:preview` or `npm run deploy` with no setup.

## Manual deploy (fallback)

From a checkout with the three values exported, or saved in `.env.deploy` (git ignores `.env*`):

```bash
npm run deploy:preview   # preview URL from any branch
npm run deploy           # production; refuses unless you're on main, clean, and equal to GitHub
```

Production refuses to ship code that isn't on GitHub, so the site and the repo can't drift apart.

## Roll back

Vercel → Deployments → pick the last good one → *Promote to Production*. Then fix forward on `main`.

## Token hygiene

- Never commit the token or paste it into chat or issues.
- Rotate it when it expires or if it may have leaked: create a new one, update the `VERCEL_TOKEN` secret, delete the old one.

## Support email

`support@openskate.org` forwards to the owner's Gmail through Forward Email (free, no account). The domain's DNS is on Vercel (Domains → openskate.org), with these records:

| Type | Name | Value | Priority |
|---|---|---|---|
| MX | @ | `mx1.forwardemail.net` | 10 |
| MX | @ | `mx2.forwardemail.net` | 10 |
| TXT | @ | `forward-email=support:<owner inbox>` | — |

The address is set once in `shared/support.ts` and used in texts and on the site.
