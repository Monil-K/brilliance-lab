import threading
import time
import unittest
from unittest.mock import patch

from fastapi import HTTPException

import app


FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


class FakeInference:
    def __init__(self, failures=0, delay=0):
        self.failures = failures
        self.delay = delay
        self.calls = 0

    def inference_each(self, *_args):
        self.calls += 1
        if self.delay:
            time.sleep(self.delay)
        if self.calls <= self.failures:
            raise RuntimeError("transient model failure")
        return {"e2e4": 0.5}, 0.52


class MaiaServiceReliabilityTests(unittest.TestCase):
    def setUp(self):
        with app._state_lock:
            for key in app._state:
                app._state[key] = 0

    def request(self):
        return app.PredictionRequest(fen=FEN, active_elo=1500, opponent_elo=1500)

    def test_retries_one_transient_inference_failure(self):
        inference = FakeInference(failures=1)
        with patch.object(app, "load_runtime", return_value=(object(), object(), inference)):
            result = app.predict(self.request())
        self.assertEqual(result["moves"][0]["move"], "e2e4")
        self.assertEqual(inference.calls, 2)
        self.assertEqual(app.health()["requests"]["completed"], 1)

    def test_releases_capacity_after_permanent_failure(self):
        inference = FakeInference(failures=10)
        with patch.object(app, "load_runtime", return_value=(object(), object(), inference)):
            with self.assertRaises(HTTPException) as failure:
                app.predict(self.request())
        self.assertEqual(failure.exception.status_code, 503)
        self.assertEqual(app.health()["capacity"]["active"], 0)
        self.assertEqual(app.health()["requests"]["failures"], 1)

    def test_rejects_excess_work_instead_of_queueing_without_bound(self):
        original_capacity = app._capacity
        app._capacity = threading.BoundedSemaphore(1)
        inference = FakeInference(delay=0.15)
        first_result = []
        try:
            with patch.object(app, "load_runtime", return_value=(object(), object(), inference)):
                worker = threading.Thread(target=lambda: first_result.append(app.predict(self.request())))
                worker.start()
                time.sleep(0.03)
                with self.assertRaises(HTTPException) as overloaded:
                    app.predict(self.request())
                worker.join()
            self.assertEqual(overloaded.exception.status_code, 429)
            self.assertEqual(overloaded.exception.headers["Retry-After"], "1")
            self.assertEqual(len(first_result), 1)
            self.assertEqual(app.health()["requests"]["rejected"], 1)
        finally:
            app._capacity = original_capacity


class ModelStartupTests(unittest.TestCase):
    def test_concurrent_first_requests_use_one_model(self):
        from functools import lru_cache

        loads = []

        @lru_cache(maxsize=1)
        def slow_load():
            loads.append(True)
            time.sleep(0.03)
            return object()

        with patch.object(app, "load_runtime", slow_load):
            threads = [threading.Thread(target=app.runtime) for _ in range(4)]
            for worker in threads:
                worker.start()
            for worker in threads:
                worker.join()
            self.assertEqual(len(loads), 1)
            self.assertEqual(app.health()["runtime"], "ready")

    def test_rejects_impossible_position(self):
        with self.assertRaises(HTTPException) as failure:
            app.predict(app.PredictionRequest(fen="8/8/8/8/8/8/8/8 w - - 0 1",active_elo=1500,opponent_elo=1500))
        self.assertEqual(failure.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
