#!/usr/bin/env python3
"""ntfy_alert_guard 테스트. 실제 네트워크 없음: localhost mock HTTP 서버만 사용.

실행: python3 -I -m unittest discover -s scripts/ops/ntfy_guard -p 'test_*.py' -v
"""
import json
import multiprocessing
import os
import sys
import tempfile
import threading
import unittest
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ntfy_alert_guard import AlertGuard, GuardedSkip, Policy, fingerprint  # noqa: E402


class MockNtfy:
    """programmable: responses 큐(상태코드 또는 'drop')를 순서대로 소비, 비면 200."""

    def __init__(self):
        self.received, self.responses, self.attempts = [], [], 0
        outer = self

        class H(BaseHTTPRequestHandler):
            def do_POST(self):
                outer.attempts += 1
                body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
                nxt = outer.responses.pop(0) if outer.responses else 200
                if nxt == "drop":
                    self.connection.close()
                    return
                code, extra = (nxt if isinstance(nxt, tuple) else (nxt, {}))
                if code == 200:
                    outer.received.append(body.decode())
                self.send_response(code)
                for k, v in extra.items():
                    self.send_header(k, v)
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *a):
                pass

        self.server = HTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.server.server_port}/t"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def sender(self, alert):
        req = urllib.request.Request(self.url, data=str(alert.get("message", "")).encode(), method="POST")
        with urllib.request.urlopen(req, timeout=3) as r:
            if r.status != 200:
                raise RuntimeError(r.status)


class Clock:
    def __init__(self, t=1_800_000_000.0):
        self.t = t

    def __call__(self):
        return self.t


def ts_of(clock, age=0):
    from datetime import datetime, timezone
    return datetime.fromtimestamp(clock.t - age, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S%z")


def alert(clock, msg="GitHub 조회 실패 (권한 확인 필요)", kind="github-access", age=0, **kw):
    return {"kind": kind, "message": msg, "ts": ts_of(clock, age), "id": f"{kind}-{int(clock.t)}", **kw}


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.state = Path(self.tmp.name) / "guard.json"
        self.clock = Clock()
        self.logs = []
        self.mock = MockNtfy()
        self.guard = AlertGuard(self.state, Policy(), now=self.clock, rng=lambda: 0.5, log=self.logs.append)

    def tearDown(self):
        self.mock.close()
        self.tmp.cleanup()

    def run_alert(self, a):
        return self.guard.process_alert(a, self.mock.sender)["action"]


class Scenarios(Base):
    def test_same_alert_repeated_sends_once(self):
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        for _ in range(50):  # 15초 주기 12분
            self.clock.t += 15
            # id/ts 가 매번 바뀌어도(워커가 재기록) 같은 경고로 본다
            self.assertEqual(self.run_alert(alert(self.clock)), "duplicate")
        self.assertEqual(len(self.mock.received), 1)

    def test_warning_reminders_capped(self):
        a = lambda: alert(self.clock)
        sent = 0
        for _ in range(24 * 10):  # 10일, 1시간 간격
            self.clock.t += 3600
            sent += self.run_alert(a()) == "sent"
        self.assertEqual(sent, 1 + Policy().max_reminders["warning"])  # 최초 1 + 재알림 1 (사용자 후보 정책: 24시간 뒤 최대 1회 추가)

    def test_new_alert_sent_immediately(self):
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        self.clock.t += 60
        self.assertEqual(self.run_alert(alert(self.clock, msg="다른 문제", kind="worker-stuck")), "sent")
        self.assertEqual(len(self.mock.received), 2)

    def test_stale_alert_not_sent(self):
        # 실제 사례: 75일 전 경고
        self.assertEqual(self.run_alert(alert(self.clock, age=75 * 86400)), "expired")
        self.assertEqual(self.run_alert(alert(self.clock, age=75 * 86400)), "expired")
        self.assertEqual(self.mock.received, [])
        self.assertEqual(self.mock.attempts, 0)

    def test_critical_not_ignored_and_reminds_faster(self):
        c = lambda: alert(self.clock, kind="db-down", msg="critical", severity="critical")
        self.assertEqual(self.run_alert(c()), "sent")
        self.clock.t += 1800
        self.assertEqual(self.run_alert(c()), "duplicate")
        self.clock.t += 1800
        self.assertEqual(self.run_alert(c()), "sent")  # 1시간 후 재알림 허용
        # 오래된 critical 도 warning TTL(72h)보다 길게(7일) 유효
        self.clock.t += 3600
        self.assertEqual(self.run_alert(alert(self.clock, kind="x", msg="y", severity="critical", age=5 * 86400)), "sent")

    def test_resolved_then_recurs_sends_again(self):
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        self.guard.process_alert(None, self.mock.sender)  # 경고 파일 삭제(해제)
        self.clock.t += 120
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        self.assertEqual(len(self.mock.received), 2)

    def test_network_failure_backoff_and_recovery(self):
        self.mock.responses = ["drop"] * 3
        results = []
        delays = []
        for _ in range(3):
            results.append(self.run_alert(alert(self.clock)))
            delays.append(json.loads(self.state.read_text())["net"]["next_retry_at"] - self.clock.t)
            self.clock.t = json.loads(self.state.read_text())["net"]["next_retry_at"] + 1
        self.assertEqual(results, ["failed"] * 3)
        self.assertEqual([round(d) for d in delays], [30, 60, 120])  # rng=0.5 -> jitter 0
        # 백오프 중 15초 주기 호출은 네트워크를 건드리지 않는다
        self.mock.responses = ["drop"]
        self.run_alert(alert(self.clock))
        attempts = self.mock.attempts
        for _ in range(5):
            self.clock.t += 15
            self.assertEqual(self.run_alert(alert(self.clock)), "backoff")
        self.assertEqual(self.mock.attempts, attempts)
        # 복구
        self.clock.t += 7200
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        self.assertTrue(any("복구" in m for m in self.logs))
        self.assertEqual(json.loads(self.state.read_text())["net"], {})

    def test_backoff_capped(self):
        self.mock.responses = ["drop"] * 30
        for _ in range(15):
            self.run_alert(alert(self.clock))
            self.clock.t = json.loads(self.state.read_text())["net"]["next_retry_at"] + 1
        d = json.loads(self.state.read_text())["net"]["next_retry_at"] - self.clock.t
        self.assertLessEqual(d, Policy().backoff_cap * 1.2 + 1)

    def test_auth_error_is_permanent_pause(self):
        self.mock.responses = [403]
        self.assertEqual(self.run_alert(alert(self.clock)), "failed")
        net = json.loads(self.state.read_text())["net"]
        self.assertEqual(net["class"], "permanent")
        self.clock.t += 3600
        self.assertEqual(self.run_alert(alert(self.clock)), "paused-permanent")
        self.assertEqual(self.mock.attempts, 1)
        self.clock.t += 6 * 3600
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")  # 일시정지 후 재시도(운영자가 고쳤을 수 있음)

    def test_rate_limit_honors_retry_after(self):
        self.mock.responses = [(429, {"Retry-After": "600"})]
        self.assertEqual(self.run_alert(alert(self.clock)), "failed")
        net = json.loads(self.state.read_text())["net"]
        self.assertEqual(net["class"], "transient")
        self.assertGreaterEqual(net["next_retry_at"] - self.clock.t, 600)
        self.clock.t += 300
        self.assertEqual(self.run_alert(alert(self.clock)), "backoff")
        self.clock.t += 400
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")

    def test_server_error_transient(self):
        self.mock.responses = [503]
        self.run_alert(alert(self.clock))
        self.assertEqual(json.loads(self.state.read_text())["net"]["class"], "transient")

    def test_restart_persists_state(self):
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")
        self.guard = AlertGuard(self.state, Policy(), now=self.clock, rng=lambda: 0.5, log=self.logs.append)  # 재시작
        self.clock.t += 15
        self.assertEqual(self.run_alert(alert(self.clock)), "duplicate")
        self.assertEqual(len(self.mock.received), 1)

    def test_corrupt_state_recovers(self):
        self.state.write_text("{not json")
        self.assertEqual(self.run_alert(alert(self.clock)), "sent")

    def test_state_file_mode_and_no_secrets(self):
        self.run_alert(alert(self.clock))
        self.assertEqual(oct(self.state.stat().st_mode & 0o777), "0o600")
        self.assertNotIn("127.0.0.1", self.state.read_text())

    def test_event_path_guarded_send_keeps_cursor(self):
        calls = []

        def send():
            calls.append(1)
            raise ConnectionError("down")

        with self.assertRaises(ConnectionError):
            self.guard.guarded_send(send)
        with self.assertRaises(GuardedSkip):  # 백오프 중: 호출 자체를 하지 않음
            self.guard.guarded_send(send)
        self.assertEqual(len(calls), 1)
        self.clock.t += 3600
        self.assertEqual(self.guard.guarded_send(lambda: "ok"), "ok")


def _worker(args):
    state, url, barrier_path = args
    import time
    while not os.path.exists(barrier_path):
        time.sleep(0.001)
    m = MockSender(url)
    g = AlertGuard(state, Policy(), log=lambda s: None)
    a = {"kind": "github-access", "message": "동시 실행", "ts": __import__("time").strftime("%Y-%m-%dT%H:%M:%S%z")}
    return g.process_alert(a, m.sender)["action"]


class MockSender:
    def __init__(self, url):
        self.url = url

    def sender(self, alert):
        req = urllib.request.Request(self.url, data=b"x", method="POST")
        urllib.request.urlopen(req, timeout=3).read()


class Concurrency(unittest.TestCase):
    def test_parallel_processes_send_once(self):
        with tempfile.TemporaryDirectory() as d:
            mock = MockNtfy()
            try:
                state, barrier = str(Path(d) / "g.json"), str(Path(d) / "go")
                ctx = multiprocessing.get_context("spawn")
                with ctx.Pool(8) as pool:
                    res = pool.map_async(_worker, [(state, mock.url, barrier)] * 8)
                    Path(barrier).write_text("go")
                    actions = res.get(30)
                self.assertEqual(len(mock.received), 1, actions)
                self.assertEqual(actions.count("sent"), 1)
                self.assertTrue(set(actions) <= {"sent", "busy", "duplicate"})
                self.assertEqual(json.loads(Path(state).read_text())["alerts"][fingerprint(
                    {"kind": "github-access", "message": "동시 실행"})]["sent_count"], 1)
            finally:
                mock.close()


if __name__ == "__main__":
    unittest.main()
