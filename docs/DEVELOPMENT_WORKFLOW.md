# Development Workflow & Commit Hygiene

## Safe workflow

1. Start from an up-to-date `main`.
2. Create one short-lived branch per logical change: `feat/<area>-<change>` or `fix/<area>-<change>`.
3. Keep each PR focused and include tests, docs, and screenshots where relevant.
4. Run `npm run lint`, `npm run test`, and `npm run build` before opening a PR.
5. Merge only after CI passes and review requirements are satisfied.
6. Delete merged branches after confirming no open PR, deployment, or team dependency remains.

## Commit message convention

Use imperative, specific messages:

```text
feat(patient): add patient support request workflow
fix(auth): reject expired access tokens
test(billing): cover partial refund calculations
docs(api): document invoice payment endpoints
chore(deps): update express-rate-limit
```

Avoid generic messages such as `update`, `changes`, `fix bug`, or session/transcript identifiers. Do not rewrite or fabricate historical commits to make the graph appear cleaner. Improve history prospectively through focused commits and reviewed pull requests.

## Pull request checklist

- [ ] Problem and expected behavior are described.
- [ ] Scope is limited to one logical change.
- [ ] API and UI behavior are tested.
- [ ] Authorization and patient-data access are reviewed.
- [ ] No `.env`, tokens, credentials, dumps, or real patient data are included.
- [ ] `npm run lint`, `npm run test`, and `npm run build` pass.
- [ ] Documentation and API contract are updated.
- [ ] Screenshots or sample requests are included where useful.
- [ ] CI passes and required reviews are complete.

## Local commands

```bash
npm ci
npm run lint
npm run test
npm run build
npm audit --audit-level=high
```

## Branch cleanup

Use `docs/BRANCH_REVIEW.csv` as an inventory, not an automatic deletion script. Before deleting a branch, verify:
- its PR is merged or explicitly abandoned;
- it is not the default branch;
- it is not protected or referenced by a deployment;
- no team member is still using it.

Do not force-push shared branches or delete branches based solely on their age.
