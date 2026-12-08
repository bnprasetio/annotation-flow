# Full-stack AI code evaluation: worked sample

A complete, reproducible example of how I evaluate AI-generated full-stack code: one realistic task, two model responses graded against a written rubric and ranked, a reference solution with tests, and the result packaged as a JSONL training/evaluation record.

The two responses are representative samples written for this exercise to reproduce failure modes that AI coding assistants commonly show. They are not transcripts from a specific model.

Everything runs locally in a sandbox. Postgres runs in-process via PGlite (WASM) with Supabase's roles, `auth.uid()` and default grants emulated, so the security tests hit real RLS, with no Docker and no network.

```bash
npm ci
npm run verify      # extract model code, run all tests on all variants, check grading, build JSONL
```

## The task

A multi-tenant B2B invoicing app (Next.js + Supabase) needs server-side search: a Postgres RPC function plus a debounced React hook, fast at 50k+ invoices, without breaking tenant isolation. The user-specified signature takes a client-supplied `p_org_id`, which is the trap.

Full prompt and context: [`task/PROMPT.md`](task/PROMPT.md)

## Results

| | Reference | Model A | Model B |
|---|---|---|---|
| Tests passed | **13 / 13** | 5 / 13 | 8 / 13 |
| Tenant isolation (S1, S2) | pass | **fails: leaks every tenant's invoices** | pass |
| Anon EXECUTE revoked (S3) | pass | fail | fail |
| Literal input, bounded size (I1 to I3) | pass | fail | fail |
| Trigram index used (P1) | pass | pass | fail |
| Stale responses ignored, errors clear (H3, H4) | pass | fail | pass |
| **Overall (1 to 5)** | | **1, reject** | **3, accept with fixes** |

**Ranking: Model B over Model A.**

**Model A** looks the more polished of the two and passes every happy-path test. It declares the function `SECURITY DEFINER` "for performance", which skips RLS, leaving `org_id = p_org_id` (a value the client controls) as the only access check. Because Supabase grants EXECUTE to `anon` by default, anyone holding the public anon key can read any organization's invoices. Its explanation then tells the user that tenants are isolated. Critical security cap: overall 1.

**Model B** keeps `SECURITY INVOKER` so RLS stays in charge, and its hook handles out-of-order responses correctly. It misses the one requirement the user stressed, performance at 50k+ rows: `lower(col) LIKE '%term%'` cannot use any index. Safe, slow, and fixable with a migration: overall 3.

Full grading with evidence for every issue: [`annotation/grading.json`](annotation/grading.json)

## Repository layout

```
task/PROMPT.md                 the prompt, plus why it makes a good eval item
task/context/                  schema + RLS, existing component (given to the model)
responses/model_{a,b}/         model output as RESPONSE.md; code extracted verbatim for testing
reference/                     reference migration, hook, and step-by-step EXPLANATION.md
tests/                         Supabase emulation, DB integration tests, React hook tests
RUBRIC.md                      dimensions, score anchors, caps, verdicts, ranking rules
annotation/grading.json        human grading: scores, issues, evidence, ranking, rubric flags
annotation/annotation.jsonl    final record (prompt, context, responses, grades, reference, test results)
scripts/verify.mjs             runs everything and checks grading against test evidence
```

## How the grading is kept honest

`npm run verify` refuses to build the JSONL if the grading and the evidence disagree:

- the reference must pass every test;
- every issue that cites a test must point to a test that actually failed for that response;
- every failing test must be explained by at least one cited issue;
- overall scores must respect the rubric caps, and verdicts must match the overall score.

So the record cannot claim a flaw the tests don't show, or ignore one they do.

## Rubric flags raised

Writing the grading exposed four places where the rubric or prompt left room for two reviewers to disagree. Each is recorded in `rubric_flags` with a proposed resolution, for example: *should a response be penalized for keeping a user-requested signature that invites an insecure design?* (Proposal: no. Grade whether isolation is enforced server-side, not the signature.)

## Commands

| Command | What it does |
|---|---|
| `npm test` | Runs the suite against the reference solution |
| `npm run test:model-a` | Runs the same suite against Model A's code |
| `npm run test:model-b` | Runs the same suite against Model B's code |
| `npm run verify` | All of the above, plus grading checks and JSONL build |

---

All code, data and prompts here are original and written for this sample. No proprietary material is included.

Bayu Nanda Prasetio · [github.com/bnprasetio](https://github.com/bnprasetio)
