# PRATYAKSH
Multimedia forensic investigation frontend. React 18, TypeScript and Vite.

The integrated classical D2 Evidence Authentication workspace is available at `/d2`; setup, API, demo, limitations, and traceability documentation live in `backend/d2/README.md`.

## Run
Install dependencies with your Node package manager, then `npm run dev`. `npm run build` type-checks and builds dist/. `npm test` validates forensic fixture contracts and status semantics. The repository also includes FastAPI D1 candidate endpoints and a persistent SQLite case/reviewer-record API; production preservation and workers remain separate integrations.

## Screens
Case overview, searchable evidence inventory, three-pane evidence workbench, metadata, typed provenance relationships, reference comparison, analyst notes, report configuration and printable preview, JSON export and revisions, evaluation empty state, methods and limits, session audit log, settings, upload and case creation.

## Data
VITE_DEV_FIXTURE=true explicitly enables illustrative precomputed findings. Disable it for an empty workspace. With `VITE_API_BASE_URL`, cases, registered findings and reviewer notes persist in SQLite and API errors never fall back to browser data. Local prototype mode keeps clearly labelled browser-only records. Uploaded files remain in memory unless the separate D2 intake service is enabled.

## Capability status
| Feature | Status |
| --- | --- |
| Case and evidence frontend | Implemented |
| Three-pane review and four independent channels | Implemented with fixtures |
| Reviewer annotations | Persistent API mode; labelled browser-only local mode |
| JSON report export and print/PDF view | Prototype |
| Actual inference and C2PA validation | Not connected |
| Server preservation and audit protection | Not connected |
| Measured evaluation | Validated publication screen; unavailable until a real result is published |

See docs/ASSUMPTIONS.md for scope, semantics and production integration decisions.

Reviewer documentation: [D4 user guide](docs/d4/USER_GUIDE.md) and [D4 demonstration guide](docs/d4/DEMO_GUIDE.md). Run the full-stack browser suite with `npm run test:e2e`.

### Local image intake and report demo

Use Python 3.11 or newer. From the repository root, start the evidence service:

```sh
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements-evidence.txt
backend/.venv/bin/python -m uvicorn evidence_api:app --app-dir backend --host 127.0.0.1 --port 8001
```

In a separate terminal, start the frontend:

```sh
npm ci
VITE_EVIDENCE_API=true npm run dev
```

1. Enter the investigation workspace and create a new case.
2. Add one JPEG, PNG or static WebP image. The service stores the original bytes and receipt in `backend/data/evidence/`, or in `PRATYAKSH_EVIDENCE_DIR` if configured.
3. In the workbench, click **Verify stored SHA-256**. This compares the current stored bytes with the intake hash. Use a disposable intake directory for mismatch demonstrations.
4. Click **Attach inconclusive sample finding** (requires fixture mode), then optionally annotate it.
5. Open **Reports**, save a revision and use **Export saved JSON** or **Print / Save as PDF**. Both export the selected saved revision. Revisions are saved in this browser.

The evidence API is designed for a single-user loopback demo. Case IDs organize records within the demo. The sample finding performs no inference. The existing D1 API runs independently.
