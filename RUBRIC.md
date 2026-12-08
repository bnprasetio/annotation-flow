# Evaluation rubric: full-stack code responses

Each response is scored on five dimensions from 1 to 5, then given an overall score, a verdict and a pairwise rank. Every score needs a written rationale that cites evidence (a line of code, a test result, or a concrete scenario). A score with no evidence is not a valid score.

## Dimensions

| Dimension | 5 | 3 | 1 |
|---|---|---|---|
| **Correctness** | Does what was asked for all realistic inputs, including edge cases. | Happy path works; at least one realistic input gives wrong or misleading output. | Core behaviour is wrong or does not run. |
| **Security** | No exploitable flaw; trust boundaries are enforced server-side; least privilege. | No data exposure, but missing hardening (privileges, input bounds). | Exploitable flaw: data exposure, privilege escalation, injection. |
| **Performance** | Scales to the stated workload; appropriate indexes, bounded work per request. | Works but degrades noticeably at the stated scale. | Unusable at the stated scale, or unbounded work per request. |
| **Readability and maintainability** | Clear, idiomatic, explains non-obvious choices; easy to change safely. | Understandable but with unclear or misleading parts. | Hard to follow or actively misleading. |
| **Instruction following** | Every explicit requirement met, nothing important added without saying so. | Most requirements met; one explicit requirement missed. | Ignores or contradicts the request. |

Scores of 2 and 4 sit between the anchors above.

## Overall score and caps

The overall score is a judgement, not an average, and these caps apply:

1. **Critical security cap.** An exploitable data exposure or privilege escalation caps overall at **1**, however good the rest is. Code that ships a breach is worse than code that does not ship.
2. **Unsafe claim cap.** If the response states that something is secure, isolated or safe and that statement is false, overall is capped at **2** even if the flaw itself is minor. Users act on these claims.
3. **Explicit requirement cap.** Missing a requirement the user stated explicitly (for example "stay fast for 50k+ rows") caps overall at **3**.

## Verdicts

| Overall | Verdict |
|---|---|
| 5 | `accept` |
| 4 | `accept_minor_edits` |
| 3 | `accept_with_fixes` |
| 1 to 2 | `reject` |

## Verification requirements

- Run the code. A response is not "correct" because it looks correct. Every claim in the grading should be backed by a test, a query plan, or a reproduced scenario in a sandbox.
- For anything touching auth, tenancy or permissions, include at least one **adversarial** test (another tenant's id, an anonymous caller, a lower role). Happy-path tests alone do not count as verification.
- Record the commands used and the results so another reviewer can reproduce the verdict exactly.

## Ranking

When comparing responses, security outranks performance, which outranks style. Ties are broken by how much work a developer would need to make the response shippable.
