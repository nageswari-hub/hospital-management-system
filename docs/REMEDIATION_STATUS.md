# Engineering remediation status

Reviewed against the live repository and branch list on 2026-12-12.

| Area | Status |
|---|---|
| Commit hygiene | Future commits use descriptive messages; existing commit history was preserved rather than rewritten. |
| Development documentation | Present in `docs/DEVELOPMENT_WORKFLOW.md` and `docs/TESTING.md`. |
| Unit/integration tests | Separate API workspace unit and integration test commands are configured and covered in CI. |
| API/architecture documentation | API reference, OpenAPI specification, and architecture documentation are present. |
| Branch review | 107 live branches were reviewed. 102 merged, unprotected branches without open PRs were deleted. `main` and four branches with open Dependabot PRs were retained. See `docs/BRANCH_REVIEW.csv`. |
| CI/dependency auditing | CI runs typecheck, unit and integration tests, build, and `npm audit`. Linux Rollup/Tailwind native optional dependencies are installed explicitly because the Windows-generated lockfile omitted them. |

## Validation and remaining work

The project audit currently reports **five dependency advisories: four critical and one high**, affecting the MongoDB driver dependency tree and Zod. The available automated fixes require major-version upgrades (Mongoose 9 and Zod 4), so those upgrades need compatibility review and their own tests; they were not forced into this remediation.

The last observed GitHub Actions run failed during the Linux web build because `@rollup/rollup-linux-x64-gnu` was absent from the lockfile. The CI workflow now installs the matching Linux Rollup and Tailwind native packages after `npm ci`. This workaround still needs a fresh Actions run to verify.

Historical commit messages were not rewritten. No unmerged branch or branch associated with an open PR was deleted.
