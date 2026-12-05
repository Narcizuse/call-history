---
name: review-changes
description: Adversarially review a change with three parallel reviewer subagents (security, logic, simplicity), then fold in the agreed fixes. Use before pushing any diff that touches money, auth, access, permissions or a migration; invoked via /review-changes, or when the user asks for a security/logic/simplify review.
---

# Review Changes (3 reviewers → implement)

Self-review misses the bug you can't see because you wrote it. Three narrow
reviewers each miss different things, and disagreement between them is signal.

**When to run:** before pushing a diff that touches **money, authentication,
access, permissions or a migration**. Skip for cosmetic/copy changes.

## Step 1 — pin the diff

```bash
BASE_SHA=$(git rev-parse HEAD)   # working tree vs HEAD, or HEAD~1..HEAD for the last commit
git --no-pager diff --stat       # sanity-check the scope
```

Write a 2–4 sentence description of what the change does and what it must
guarantee. Reviewers get THIS plus the SHAs — never your session history.

## Step 2 — dispatch reviewers IN PARALLEL

Send them in a single message (several Agent tool calls in one block):

- `security-review` — auth/access/secrets/injection/SSRF/rate-limit/privacy
- `logic-review` — correctness/edge cases/data loss/concurrency/quotas/dates
- `simplify-review` — complexity, duplication, reinvented helpers, dead code
- `silent-failure-review` — **add** when the diff touches payments, webhooks,
  cron jobs, email/notifications, backups or imports
- `migration-review` — **add** when the diff contains a migration

Same context block for each:

> **Change:** {DESCRIPTION}
> **Must guarantee:** {SPEC}
> **Review the diff `{BASE_SHA}..{HEAD_SHA}`** (or working tree vs `{BASE_SHA}`).
> Read the touched files in full and return findings ranked most-severe first,
> with the concrete input/actor/state that breaks each and the smallest fix.

## Step 2b — optional second opinion from another vendor

The reviewers are the same class of model that wrote the code, so they share
its blind spots. For risky diffs also run `node scripts/second-opinion.mjs`
(needs an OpenAI or Gemini key in `.env.second-opinion`, which must be in
`.gitignore`). No key → say "second opinion not obtained", don't skip silently.

## Step 3 — triage (you, the coordinator)

For each finding decide: **confirmed** (you can trace the breaking input
yourself), **wrong** (push back with reasoning — reviewers are sometimes wrong),
or **defer** (real but minor — note it). When security and simplicity disagree,
security wins. Rank: Critical → Important → Minor.

## Step 4 — implement the agreed fixes

Fix every confirmed Critical and Important finding. Add a code comment only
where the fix encodes a constraint the code can't show.

## Step 5 — gate and ship

Typecheck → lint → build → tests → commit → push → check the real feature in the
deployed environment, not just green checks.

## Notes
- Reviewers are **read-only**. Only the coordinator edits.
- Match the ceremony to the risk: no three reviewers for a one-line copy tweak.
- Never invent a pending reviewer's result — wait for it.
