# D5 reporting — persistent revisions and workspace

Bhumi owns the reporting frontend, backend, revisions and exports.

The D1 FastAPI application now registers these endpoints:

| Action | Endpoint |
| --- | --- |
| Save registered case records | `POST /api/cases/{case_id}/reports` with `{"preparer":"Bhumi"}` |
| List permanent revisions | `GET /api/cases/{case_id}/reports` |
| Reopen a revision | `GET /api/reports/{report_id}` |
| Download canonical JSON | `GET /api/reports/{report_id}/export?format=json` |
| Download JSON and hash manifest | `GET /api/reports/{report_id}/export?format=zip` |

The report table uses the case SQLite database (`PRATYAKSH_DB_PATH`). Each save creates a new ID and a monotonically increasing case revision. Existing snapshots have no update/delete API. Concurrent saves serialize revision allocation. Retrieval verifies stored bytes against SHA-256.

Report inputs come from registered case/evidence/finding/reviewer-note records, never a client-supplied verdict. Execution status, result, score semantics, method versions, limitations and artifact references remain in the saved finding records. Every evidence/channel combination explicitly records whether findings exist. A recorded finding may still describe a failure or inconclusive outcome; inspect its execution status and result.

Exports exclude original media and referenced artifact bytes. The manifest hashes the exact `report.json` bytes. These hashes provide consistency checking, not signatures, trusted timestamps or protection from a database administrator. Preparer names are self-declared. Source reads occur sequentially, so a save is not a transaction-wide snapshot of concurrent case changes.

Verify from the repository root:

```sh
PYTHONPATH=backend python3 -m unittest discover -s backend/tests -p test_reports.py -v
```

## Reports workspace

Set `VITE_API_BASE_URL=http://127.0.0.1:8000` and start the existing D1 service and Vite frontend. Open a case and select Reports. Enter a preparer name, save a revision, and reopen it from the revision history. JSON, ZIP and Print / Save as PDF all use the selected server snapshot. The readable preview includes evidence hashes and provenance of those hashes, source finding IDs and hashes, methods/versions, execution status, scores with interpretation/calibration, limitations, coverage, and saved reviewer notes. API errors remain visible and never fall back to browser-local reports. Without API configuration the existing browser-local report interface remains available.

Demo: save a revision, add a finding or reviewer note to the case, then reopen the original revision. It stays unchanged. Save again to capture the new case records in a second revision. Download its ZIP and compare the SHA-256 of `report.json` to `manifest.json`.

Frontend API contract tests: `npm test -- frontend/src/reports/api.test.ts`. Full frontend checks: `npm test` and `npm run build`.

Remaining D5 work: selecting specific completed runs/sections, report-level reviewer workflow, richer report templates, artifact-byte packaging policy, and genuine/manipulated/mixed/partial end-to-end demo scenarios. This implementation deliberately includes all registered findings, including failed and inconclusive records. It does not claim final D5 completion.

## Validation in this checkout

- 81 frontend tests pass, including four D5 API contract tests.
- Targeted strict TypeScript checking passes for the new reporting files.
- Five report-store tests pass: revision persistence across source changes/restart, exact-byte ZIP manifest checks, missing-check coverage, failed/inconclusive source preservation, and corrupt snapshot rejection. The local Python is 3.9; these store-only checks used postponed annotations for the existing case repository and bypassed the package's API imports. They do not validate the FastAPI routes.
- Full TypeScript/build and browser checks are blocked by uncached `@xyflow/react` and related dependencies; registry DNS is unavailable. Full API integration still requires the project's Python 3.11+ runtime and dependencies.
