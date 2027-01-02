#!/usr/bin/env python3
"""ntfy 시스템 경고 중복 차단 + 실패 백오프 모듈 (표준 라이브러리만 사용).

호스트 모니터(notify/qa_monitor.py)에서 import 해서 쓴다. 이 모듈은 토픽/URL/토큰을 알지 못한다
(sender 콜백이 발송을 담당). 네트워크 호출을 하지 않는다.

정책 요약
- 경고 식별자(fingerprint) = kind + 메시지 해시. id/ts 는 매번 바뀔 수 있어 식별에 쓰지 않는다.
- 새 fingerprint 는 즉시 발송. 같은 fingerprint 는 심각도별 재알림 간격/횟수 상한 내에서만 재발송.
  critical 은 간격이 짧고 횟수가 많다(일괄 무시하지 않음).
- TTL 이 지난 오래된 경고는 (한 번도 보내지 않았다면) 발송하지 않는다.
- 경고 파일이 사라지면(해제) 상태를 정리 -> 재발생 시 다시 정상 발송.
- 발송 실패: 영구(4xx, 429/408 제외) vs 일시(네트워크/타임아웃/429/5xx) 구분.
  일시 -> 지수 백오프(+jitter, 상한, Retry-After 존중). 영구 -> 일정 시간 일시정지.
- 상태 파일: 원자적 rename + flock 으로 다중 프로세스 안전.
"""
from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import os
import random
import tempfile
import time
import urllib.error
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Callable, Optional

SEVERITIES = ("info", "warning", "critical")


@dataclass
class Policy:
    # 심각도별 재알림 간격(초) / 최대 재알림 횟수(최초 발송 제외) / TTL(초)
    remind_interval: dict = field(default_factory=lambda: {"info": 7 * 86400, "warning": 24 * 3600, "critical": 3600})
    max_reminders: dict = field(default_factory=lambda: {"info": 0, "warning": 1, "critical": 12})
    ttl: dict = field(default_factory=lambda: {"info": 24 * 3600, "warning": 72 * 3600, "critical": 7 * 86400})
    backoff_base: float = 30.0
    backoff_cap: float = 1800.0
    jitter: float = 0.2
    permanent_pause: float = 6 * 3600.0
    resolved_retention: float = 7 * 86400.0


class GuardedSkip(Exception):
    """백오프/일시정지 중이라 발송을 건너뜀(이벤트 경로에서 커서를 전진시키지 않기 위한 신호)."""


def _parse_ts(value) -> Optional[float]:
    if not value:
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%dT%H:%M:%S%z").timestamp()
    except ValueError:
        try:
            return datetime.fromisoformat(str(value)).timestamp()
        except ValueError:
            return None


def fingerprint(alert: dict) -> str:
    kind = str(alert.get("kind", "unknown"))[:40]
    digest = hashlib.sha256(str(alert.get("message", "")).encode("utf-8")).hexdigest()[:12]
    return f"{kind}:{digest}"


def severity_of(alert: dict) -> str:
    sev = str(alert.get("severity", "warning")).lower()
    return sev if sev in SEVERITIES else "warning"


def classify_error(exc: BaseException) -> tuple[str, Optional[float]]:
    """('permanent'|'transient', retry_after_seconds|None)"""
    if isinstance(exc, urllib.error.HTTPError):
        code = exc.code
        retry_after = None
        try:
            raw = exc.headers.get("Retry-After") if exc.headers else None
            retry_after = float(raw) if raw is not None else None
        except (TypeError, ValueError):
            retry_after = None
        if code in (408, 429) or code >= 500:
            return "transient", retry_after
        return "permanent", None  # 400/401/403/404 등: 재시도해도 성공하지 않음
    return "transient", None  # URLError, TimeoutError, ConnectionError, OSError ...


class AlertGuard:
    def __init__(self, state_path, policy: Policy | None = None,
                 now: Callable[[], float] = time.time, rng: Callable[[], float] = random.random,
                 log: Callable[[str], None] | None = None):
        self.path = Path(state_path)
        self.policy = policy or Policy()
        self.now = now
        self.rng = rng
        self.log = log or (lambda msg: print(msg, flush=True))

    # ---- 락 / 상태 -----------------------------------------------------
    @contextlib.contextmanager
    def locked(self):
        """비차단 flock. 다른 프로세스가 잡고 있으면 False 를 yield(호출자는 이번 주기를 건너뜀)."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(str(self.path) + ".lock", os.O_CREAT | os.O_RDWR, 0o600)
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError:
                yield False
                return
            try:
                yield True
            finally:
                fcntl.flock(fd, fcntl.LOCK_UN)
        finally:
            os.close(fd)

    def _load(self) -> dict:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("alerts", {})
                data.setdefault("net", {})
                return data
        except (OSError, ValueError):
            pass  # 손상/없음 -> 빈 상태(중복 발송 가능성보다 알림 유실이 더 나쁘다고 판단)
        return {"version": 1, "alerts": {}, "net": {}}

    def _save(self, state: dict) -> None:
        fd, tmp = tempfile.mkstemp(prefix=".ntfy-guard-", dir=str(self.path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(state, f, ensure_ascii=False, sort_keys=True)
                f.flush()
                os.fsync(f.fileno())
            os.chmod(tmp, 0o600)
            os.replace(tmp, self.path)
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)

    # ---- 백오프 ---------------------------------------------------------
    def gate(self, state: dict | None = None) -> tuple[bool, str]:
        net = (state or self._load())["net"]
        now = self.now()
        until = float(net.get("next_retry_at", 0))
        if now < until:
            return False, ("paused-permanent" if net.get("class") == "permanent" else "backoff")
        return True, "ok"

    def _record_failure(self, state: dict, exc: BaseException) -> str:
        net = state["net"]
        cls, retry_after = classify_error(exc)
        n = int(net.get("fail_count", 0)) + 1
        now = self.now()
        if cls == "permanent":
            delay = self.policy.permanent_pause
        else:
            delay = min(self.policy.backoff_cap, self.policy.backoff_base * (2 ** (n - 1)))
            delay *= 1 + self.policy.jitter * (2 * self.rng() - 1)
            if retry_after is not None:
                delay = max(delay, min(retry_after, self.policy.backoff_cap))
            delay = min(delay, self.policy.backoff_cap * (1 + self.policy.jitter))
        net["fail_count"] = n
        net["class"] = cls
        net["last_error"] = type(exc).__name__ + (f":{exc.code}" if isinstance(exc, urllib.error.HTTPError) else "")
        net["first_failure_at"] = net.get("first_failure_at", now)
        net["last_failure_at"] = now
        net["next_retry_at"] = now + delay
        self.log(f"ntfy 발송 실패[{cls}] {net['last_error']} 연속 {n}회, {int(delay)}초 후 재시도")
        return cls

    def _record_success(self, state: dict) -> None:
        net = state["net"]
        if net.get("fail_count"):
            self.log(f"ntfy 발송 복구: 연속 실패 {net['fail_count']}회 후 성공 (마지막 오류 {net.get('last_error')})")
        state["net"] = {}

    # ---- 이벤트 경로(커서 기반)용 ---------------------------------------
    def guarded_send(self, sender: Callable, *args, **kwargs):
        """백오프 중이면 GuardedSkip. 아니면 발송하고 성공/실패를 기록. 실패는 예외를 그대로 재전파."""
        with self.locked() as ok:
            if not ok:
                raise GuardedSkip("busy")
            state = self._load()
            allowed, reason = self.gate(state)
            if not allowed:
                raise GuardedSkip(reason)
            try:
                result = sender(*args, **kwargs)
            except Exception as exc:
                self._record_failure(state, exc)
                self._save(state)
                raise
            self._record_success(state)
            self._save(state)
            return result

    # ---- 시스템 경고 경로 -----------------------------------------------
    def process_alert(self, alert: Optional[dict], sender: Callable[[dict], None],
                      file_mtime: Optional[float] = None) -> dict:
        """alert=None 이면 경고 파일이 없는 것(해제). 반환: {'action': ...}"""
        with self.locked() as ok:
            if not ok:
                return {"action": "busy"}
            state = self._load()
            now = self.now()
            alerts = state["alerts"]

            # 해제된 경고 정리
            if alert is None:
                for fp, rec in list(alerts.items()):
                    if not rec.get("resolved_at"):
                        rec["resolved_at"] = now
                for fp, rec in list(alerts.items()):
                    if rec.get("resolved_at") and now - rec["resolved_at"] > self.policy.resolved_retention:
                        del alerts[fp]
                self._save(state)
                return {"action": "none"}

            fp = fingerprint(alert)
            sev = severity_of(alert)
            rec = alerts.get(fp)
            if rec and rec.get("resolved_at"):
                rec = None  # 해제 후 재발생 = 새 경고
                alerts.pop(fp, None)

            # TTL: 경고 자체의 나이(ts, 없으면 파일 mtime)
            born = _parse_ts(alert.get("ts")) or file_mtime
            age = (now - born) if born else 0
            if age > self.policy.ttl[sev]:
                if not rec:
                    alerts[fp] = {"severity": sev, "sent_count": 0, "expired_at": now}
                    self.log(f"만료된 경고 건너뜀: {fp.split(':')[0]} (경과 {int(age // 3600)}시간)")
                    self._save(state)
                return {"action": "expired"}

            if rec and rec.get("expired_at") and not rec.get("sent_count"):
                return {"action": "expired"}

            if rec and rec.get("sent_count", 0) > 0:
                reminders = rec["sent_count"] - 1
                due = now - float(rec["last_sent"]) >= self.policy.remind_interval[sev]
                if reminders >= self.policy.max_reminders[sev] or not due:
                    return {"action": "duplicate"}

            allowed, reason = self.gate(state)
            if not allowed:
                return {"action": reason}

            try:
                sender(alert)
            except Exception as exc:
                self._record_failure(state, exc)
                self._save(state)
                return {"action": "failed"}
            self._record_success(state)
            rec = rec or {"severity": sev, "sent_count": 0, "first_sent": now}
            rec.update(severity=sev, last_sent=now, sent_count=rec.get("sent_count", 0) + 1)
            alerts[fp] = rec
            self._save(state)
            self.log(f"시스템 경고 발송: {fp.split(':')[0]} ({sev}, {rec['sent_count']}회차)")
            return {"action": "sent"}
