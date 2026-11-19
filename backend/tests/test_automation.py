import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from PIL import Image
from fastapi import HTTPException
from automation import CaseAutomation, archive_members, classify
from cases.repository import CaseRepository
from runs.repository import RunRepository


def png():
    stream = io.BytesIO()
    Image.new("RGB", (64, 64), "gray").save(stream, "PNG")
    return stream.getvalue()


def zipped(files):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        for name, raw in files:
            archive.writestr(name, raw)
    return stream.getvalue()


class AutomationTests(unittest.TestCase):
    def test_rejects_traversal_and_duplicate_paths(self):
        for names in (["../outside.png"], ["/outside.png"], ["same.png", "same.png"]):
            with self.subTest(names=names), self.assertRaises(ValueError):
                archive_members(zipped([(name, png()) for name in names]))

    def test_rejects_archives_outside_intake_limits(self):
        with self.assertRaisesRegex(ValueError, "readable ZIP"):
            archive_members(b"not an archive")
        for count in (0, 65):
            with self.subTest(count=count), self.assertRaisesRegex(ValueError, "1–64 entries"):
                archive_members(zipped([(f"{index}.txt", b"x") for index in range(count)]))
        with patch("automation.MAX_FILE_BYTES", 2):
            with self.assertRaisesRegex(ValueError, "Each ZIP entry"):
                archive_members(zipped([("large.txt", b"123")]))
        with patch("automation.MAX_TOTAL_BYTES", 4):
            with self.assertRaisesRegex(ValueError, "Uncompressed ZIP contents"):
                archive_members(zipped([("first.txt", b"123"), ("second.txt", b"45")]))

    def test_classifies_decoded_image_without_trusting_extension(self):
        self.assertEqual(classify(png()), "image")
        self.assertIsNone(classify(b"ordinary document text"))

    def service(self, root):
        cases = CaseRepository(root / "cases.sqlite")
        runs = RunRepository(cases.database_path)

        def worker(run_id):
            run = runs.get_run(run_id)
            for check in run["requested_checks"]:
                finding = {
                    "schema_version": "1.1", "finding_id": run_id + "-" + check,
                    "run_id": run_id, "evidence_id": run["evidence_id"],
                    "category": "synthetic_media", "execution_status": "completed",
                    "result": "inconclusive", "observation": "Integration test observation",
                    "method": "Test worker", "method_version": "1", "scope": "Test input",
                    "score": None, "location": None, "support_refs": [], "limitations": [],
                    "review_status": "unreviewed", "fixture": False,
                }
                runs.append_event(run_id, check, "check.completed", "completed", {"findings": [finding]})

        service = CaseAutomation(cases, runs, worker,
                                 lambda *args: {"checked": True}, lambda *args: {"relationships": 1})
        # Keep deterministic control over queued execution in these tests.
        service.pool.shutdown(wait=True)
        service.pool = type("Queue", (), {"submit": lambda *args: None})()
        return service

    def test_individual_files_and_existing_case_use_same_worker(self):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from automation import create_automation_router
        with tempfile.TemporaryDirectory() as folder:
            service = self.service(Path(folder))
            app = FastAPI()
            app.include_router(create_automation_router(service))
            with TestClient(app) as client, patch("automation.ProvenanceStore") as storage:
                storage.return_value.preserve.return_value = "a" * 64
                upload = [("files", ("photo.png", png(), "image/png"))]
                data = {"title": "File intake", "request_key": "first"}
                first = client.post("/cases/from-files", files=upload, data=data)
                self.assertEqual(first.status_code, 202, first.text)
                job = first.json()
                self.assertEqual(client.post("/cases/from-files", files=upload, data=data).json()["id"], job["id"])
                service.run(job["id"])
                second = client.post("/cases/from-files", files=upload, data={
                    "case_id": job["case_id"], "request_key": "second", "note": "Received by email"})
                self.assertEqual(second.status_code, 202, second.text)
                service.run(second.json()["id"])
                latest = service.latest(job["case_id"])
                self.assertEqual(latest["status"], "completed", latest)
                self.assertEqual(latest["provenance"]["status"], "completed")
                self.assertEqual(latest["report"]["status"], "completed")
                records = service.cases.list_evidence(job["case_id"])
                self.assertEqual(len(records), 2)
                self.assertEqual(records[-1]["receipt"]["note"], "Received by email")
                with patch.object(service, "relate", return_value={"analysis_id": "batch"}) as compare:
                    batch = client.post("/cases/from-files", files=upload * 2, data={
                        "case_id": job["case_id"], "request_key": "comparison", "batch_only": "true"}).json()
                    service.run(batch["id"])
                    progress = client.get(f"/cases/{job['case_id']}/automation/{batch['id']}").json()["job"]
                    self.assertEqual(progress["provenance"]["result"]["analysis_id"], "batch")
                    self.assertEqual([i["evidence_id"] for i in compare.call_args.args[1]],
                                     [i["evidence_id"] for i in progress["files"]])
                    self.assertEqual(len(progress["files"]), 2)

    def test_upload_is_idempotent_and_resumes_without_duplicate_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            service = self.service(Path(folder))
            raw = zipped([("image-with-wrong-extension.txt", png()), ("copy.png", png())])
            with patch("automation.ProvenanceStore") as storage:
                blob = Path(folder) / "original"
                blob.write_bytes(png())
                storage.return_value.preserve.return_value = "a" * 64
                storage.return_value.blob_path.return_value = blob
                job = service.submit(raw, "Test", "", "Tester", "request-one")
                same = service.submit(raw, "Test", "", "Tester", "request-one")
                self.assertEqual(job["id"], same["id"])
                with self.assertRaises(HTTPException):
                    service.submit(raw, "Another title", "", "Tester", "request-one")
                service.run(job["id"])
                result = service.get(job["id"])
                self.assertEqual(result["status"], "completed", result)
                self.assertEqual(len(service.cases.list_evidence(job["case_id"])), 2)
                self.assertEqual(result["report"]["status"], "completed")
                service.run(job["id"])
                self.assertEqual(len(service.cases.list_evidence(job["case_id"])), 2)

    def test_unsupported_files_are_visible_and_failure_does_not_block_other_steps(self):
        with tempfile.TemporaryDirectory() as folder:
            service = self.service(Path(folder))
            raw = zipped([("image.png", png()), ("readme.txt", b"unsupported note")])
            with patch("automation.ProvenanceStore") as storage:
                blob = Path(folder) / "original"
                blob.write_bytes(png())
                storage.return_value.preserve.return_value = "a" * 64
                storage.return_value.blob_path.return_value = blob
                service.authenticate = lambda *args: (_ for _ in ()).throw(ValueError("metadata unavailable"))
                job = service.submit(raw, "Partial case", "", "Tester", "partial")
                service.run(job["id"])
                result = service.get(job["id"])
                self.assertEqual(result["status"], "partial")
                self.assertEqual(result["files"][1]["status"], "skipped")
                self.assertEqual(result["files"][0]["authentication"]["status"], "failed")
                self.assertEqual(result["report"]["status"], "completed")

                from reports.store import ReportStore
                store = ReportStore(service.cases)
                old_id = result["report"]["result"]["report_id"]
                self.assertIn("readme.txt", str(store.get(old_id)["snapshot"]["intake_gaps"]))
                service.authenticate = lambda *args: {}
                service.retry(job["id"])
                service.run(job["id"])
                new_id = service.get(job["id"])["report"]["result"]["report_id"]
                self.assertNotEqual(old_id, new_id)
                self.assertNotIn("metadata unavailable", str(store.get(new_id)["snapshot"]["intake_gaps"]))
                self.assertIn("metadata unavailable", str(store.get(old_id)["snapshot"]["intake_gaps"]))

    def test_retry_cannot_bypass_media_limit(self):
        with tempfile.TemporaryDirectory() as folder:
            service = self.service(Path(folder))
            raw = zipped([(f"image-{index}.png", png()) for index in range(13)])
            job = service.submit(raw, "Over limit", "", "Tester", "over-limit")
            service.run(job["id"])
            service.retry(job["id"])
            service.run(job["id"])
            self.assertEqual(service.get(job["id"])["status"], "failed")
            self.assertEqual(service.cases.list_evidence(job["case_id"]), [])

    def test_restart_requeues_once_and_reuses_saved_report(self):
        with tempfile.TemporaryDirectory() as folder, patch("automation.ProvenanceStore") as storage:
            service = self.service(Path(folder))
            storage.return_value.preserve.return_value = "a" * 64
            job = service.submit(zipped([("image.png", png())]), "Restart", "", "Tester", "restart-final")
            service.run(job["id"])
            finished = service.get(job["id"])
            report_id = finished["report"]["result"]["report_id"]
            finished.update(status="interrupted", report={"status": "running"})
            service.save(finished)
            with patch.object(service.pool, "submit") as queue:
                service.resume_interrupted()
                service.resume_interrupted()
                queue.assert_called_once_with(service.run, job["id"])
            service.run(job["id"])
            self.assertEqual(service.get(job["id"])["report"]["result"]["report_id"], report_id)
            self.assertEqual(len(service.cases.list_evidence(job["case_id"])), 1)

    def test_restart_marks_pending_job_interrupted(self):
        with tempfile.TemporaryDirectory() as folder:
            service = self.service(Path(folder))
            job = service.submit(zipped([("image.png", png())]), "Case", "", "Tester", "restart")
            replacement = CaseAutomation(service.cases, service.runs, service.worker,
                                         service.authenticate, service.relate)
            try:
                self.assertEqual(replacement.get(job["id"])["status"], "interrupted")
            finally:
                replacement.pool.shutdown()


if __name__ == "__main__":
    unittest.main()
