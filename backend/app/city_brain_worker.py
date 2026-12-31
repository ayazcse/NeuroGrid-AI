"""Durable NEUROGRID City Brain queue consumer.

Run as a dedicated Render background worker:
    python -m app.city_brain_worker
"""
from __future__ import annotations

import logging
import signal
import threading
import time

from app.city_brain import brain
from app.storage import claim_city_brain_job, finish_city_brain_job, storage_enabled

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("neurogrid.city_brain.worker")
stop_event = threading.Event()


def _stop(signum, _frame):
    log.info("Received signal %s; draining current City Brain job.", signum)
    stop_event.set()


def run_worker(poll_seconds: float = 1.0) -> None:
    if not storage_enabled():
        raise RuntimeError("DATABASE_URL is required by the City Brain worker")
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    log.info("NEUROGRID durable City Brain worker started.")
    while not stop_event.is_set():
        job = claim_city_brain_job(lease_seconds=300)
        if job is None:
            stop_event.wait(poll_seconds)
            continue
        log.info("Claimed City Brain job %s (attempt %s).", job["request_id"], job["attempts"])
        try:
            brain.refresh_from_storage()
            result = brain.run(
                job["command"],
                job.get("scenario"),
                request_id=job["request_id"],
            )
            finish_city_brain_job(job_id=job["id"], status="completed", result=result)
            log.info("Completed City Brain job %s at revision %s.", job["request_id"], result["snapshot"]["revision"])
        except Exception as exc:
            attempts = int(job.get("attempts") or 1)
            terminal = attempts >= 3
            delay = min(60, 2 ** attempts)
            finish_city_brain_job(
                job_id=job["id"],
                status="failed" if terminal else "retry",
                error=f"{type(exc).__name__}: {exc}",
                retry_delay_seconds=delay,
            )
            log.exception("City Brain job %s failed (terminal=%s).", job["request_id"], terminal)
    log.info("City Brain worker stopped cleanly.")


if __name__ == "__main__":
    run_worker()
