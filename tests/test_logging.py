import json
import logging
import math
from pathlib import Path
from urllib.error import HTTPError

import pytest

from app.logging import (
    BOOL_FIELDS,
    ENUM_FIELDS,
    EVENTS,
    FRAME_MODULES,
    MAX_EVENT_BYTES,
    NUMERIC_FIELDS,
    JsonFormatter,
    SafeStreamHandler,
    build_event,
    configure_logging,
    log_event,
    request_id,
    safe_error,
)
from app.perf import RequestTimer, reset_current_timer, set_current_timer

CONTRACT = json.loads((Path(__file__).parent / "fixtures/logging-contract.json").read_text())
CANARY = "private-query-canary token-canary 45.9876543 203.0.113.71\nforged-log"


def test_contract_matches_shared_fixture():
    assert sorted(FRAME_MODULES) == CONTRACT["frame_modules"]
    assert sorted(EVENTS) == CONTRACT["events"]
    assert sorted(NUMERIC_FIELDS) == CONTRACT["numeric_fields"]
    assert sorted(BOOL_FIELDS) == CONTRACT["boolean_fields"]
    assert {key: sorted(value) for key, value in ENUM_FIELDS.items()} == CONTRACT["enum_fields"]


@pytest.mark.parametrize("case", CONTRACT["cases"])
def test_shared_event_contract_and_private_field_exclusion(case):
    result = build_event(case["event"], case["level"], **case["fields"])
    common = {"log_schema_version", "timestamp", "level", "service", "environment", "event"}
    assert {key: value for key, value in result.items() if key not in common} == case["expected"]
    assert result["log_schema_version"] == 1
    assert result["timestamp"].endswith("Z")
    assert result["level"] == case["level"]
    assert result["event"] == (
        case["event"] if case["event"] in EVENTS else "logging_event_rejected"
    )
    assert "canary" not in json.dumps(result)


def test_untrusted_message_args_exception_and_stack_never_reach_formatter():
    try:
        raise RuntimeError(CANARY)
    except RuntimeError:
        import sys

        record = logging.LogRecord(
            "gunicorn.error",
            logging.ERROR,
            __file__,
            1,
            "Error handling request %s",
            (CANARY,),
            sys.exc_info(),
        )
    record.exc_text = CANARY
    record.stack_info = CANARY
    formatted = JsonFormatter().format(record)
    result = json.loads(formatted)
    assert result["event"] == "process_log"
    assert result["error_type"] == "RuntimeError"
    assert result["error_code"] == "operation_failed"
    assert "canary" not in formatted
    assert "45.9876543" not in formatted
    assert "\n" not in formatted


def test_timer_drops_private_keys_values_and_non_finite_numbers(capsys):
    configure_logging()
    timer = RequestTimer(request_id=request_id(), route="index", method="GET", path=CANARY)
    token = set_current_timer(timer)
    try:
        timer.set("remote_addr", CANARY)
        timer.set("geocode_provider", CANARY)
        timer.set("response_content_length", math.inf)
        timer.set(f"context_cache.{CANARY}.hit", True)
        timer.add(f"context_cache.durable_runtime_get:map-context:q={CANARY}.build", 10)
        timer.add("sheet.address", 3.5)
        timer.set("geocode_cache_hit", True)
        timer.log(status_code=200)
    finally:
        reset_current_timer(token)
    result = json.loads(capsys.readouterr().err)
    assert result["steps"] == {"sheet.address": 3.5}
    assert result["attrs"] == {"geocode_cache_hit": True}
    assert "canary" not in json.dumps(result)
    assert result["duration_ms"] >= 0


def test_event_size_bound_and_no_stringification_of_untrusted_objects():
    class Hostile:
        def __str__(self):
            raise AssertionError("must not stringify arbitrary fields")

    from app.perf import STEP_NAMES

    fields = {f"private-{index}-{CANARY}": Hostile() for index in range(1000)}
    fields["steps"] = {**dict.fromkeys(STEP_NAMES, 1e15), CANARY: 123}
    fields["attrs"] = {CANARY: Hostile(), "geocode_provider": Hostile()}
    result = build_event("request_timing", **fields)
    assert len(json.dumps(result).encode()) <= MAX_EVENT_BYTES
    assert "canary" not in json.dumps(result)
    for value in (math.nan, math.inf, -math.inf, -1, True):
        assert "duration_ms" not in build_event("request_timing", duration_ms=value)


def test_logger_failure_and_repeated_configuration_do_not_change_app_behavior(monkeypatch):
    configure_logging()
    first = tuple(logging.getLogger().handlers)
    configure_logging()
    assert tuple(logging.getLogger().handlers) == first
    handler = SafeStreamHandler()
    monkeypatch.setattr(
        handler, "format", lambda _record: (_ for _ in ()).throw(RuntimeError(CANARY))
    )
    handler.emit(logging.LogRecord("pannes", logging.ERROR, __file__, 1, CANARY, (), None))
    monkeypatch.setattr(
        logging.getLogger("pannes.events"),
        "log",
        lambda *_args: (_ for _ in ()).throw(RuntimeError(CANARY)),
    )
    log_event("request_failed", level="ERROR", error=RuntimeError(CANARY))


def test_http_error_keeps_status_but_not_url_or_message():
    result = safe_error(HTTPError(f"https://example.test/?q={CANARY}", 503, CANARY, {}, None))
    assert result == {"error_type": "HTTPError", "error_code": "http_error", "status_code": 503}


def test_request_and_handled_failure_preserve_headers_without_private_logs(
    app_client, monkeypatch, capsys
):
    service = app_client.application.config["APP_SERVICE"]
    monkeypatch.setattr(
        service, "search", lambda **_kwargs: (_ for _ in ()).throw(RuntimeError(CANARY))
    )
    response = app_client.get(
        "/sheet?q=private-query-canary&lang=en",
        headers={
            "X-Request-Id": "token-canary",
            "CF-Connecting-IP": "203.0.113.71",
            "CF-IPCountry": "CA",
            "Authorization": "Bearer token-canary",
            "Cookie": "private-query-canary",
        },
    )
    assert response.status_code == 200
    assert response.headers["Server-Timing"].startswith("app;dur=")
    assert response.headers["X-Pannes-Request-Id"] != "token-canary"
    rows = [json.loads(line) for line in capsys.readouterr().err.splitlines()]
    failure = next(row for row in rows if row["event"] == "sheet_request_failed")
    assert failure["level"] == "ERROR"
    assert failure["request_id"] == response.headers["X-Pannes-Request-Id"]
    assert failure["route"] == "sheet"
    assert "canary" not in json.dumps(rows)
    assert "203.0.113.71" not in json.dumps(rows)


def test_framework_500_does_not_log_private_request_or_exception(app_client, capsys):
    app = app_client.application
    app.config["PROPAGATE_EXCEPTIONS"] = False

    @app.get("/private-query-canary")
    def fail_for_logging_test():
        raise ValueError(CANARY)

    response = app_client.get("/private-query-canary?q=token-canary")
    assert response.status_code == 500
    rows = [json.loads(line) for line in capsys.readouterr().err.splitlines()]
    assert any(row.get("error_type") == "ValueError" for row in rows)
    assert any(row.get("status_code") == 500 for row in rows)
    assert "canary" not in json.dumps(rows)


def test_real_gunicorn_process_access_and_error_logs_are_safe_json(tmp_path):
    """Exercise the actual startup configuration, including inherited access logging."""
    import os
    import signal
    import socket
    import subprocess
    import sys
    import time
    import urllib.error
    import urllib.request

    root = Path(__file__).resolve().parents[1]
    factory = tmp_path / "logging_fixture.py"
    factory.write_text("""
from pathlib import Path
import sys
sys.path.insert(0, str(Path.cwd() / "tests"))
from e2e_fixture_app import E2EStubService
from app import web
from app.config import Settings
web.AppService = E2EStubService
app = web.create_app(Settings(data_dir=Path(__file__).parent / "data", raw_dir=Path(__file__).parent / "raw", db_path=Path(__file__).parent / "fixture.db"))
@app.get("/__test__/private-query-canary")
def fail():
    raise RuntimeError("private-query-canary token-canary 45.9876543")
""")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {
        **os.environ,
        "PYTHONPATH": os.pathsep.join((str(root), str(tmp_path))),
        "GUNICORN_CMD_ARGS": "--access-logfile -",
        "APP_LOG_ENVIRONMENT": "production",
    }
    process = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "gunicorn",
            "--config",
            "python:app.gunicorn_config",
            "--bind",
            f"127.0.0.1:{port}",
            "--workers",
            "1",
            "--threads",
            "2",
            "logging_fixture:app",
        ],
        cwd=root,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        for _attempt in range(100):
            if process.poll() is not None:
                pytest.fail("Gunicorn exited before the liveness probe")
            try:
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/healthz", timeout=1
                ) as response:
                    assert response.status == 200
                break
            except urllib.error.URLError:
                time.sleep(0.05)
        else:
            pytest.fail("Gunicorn did not start within the bounded smoke-check window")
        with pytest.raises(urllib.error.HTTPError) as failed:
            urllib.request.urlopen(
                f"http://127.0.0.1:{port}/__test__/private-query-canary?q=token-canary", timeout=3
            )
        assert failed.value.code == 500
    finally:
        process.send_signal(signal.SIGTERM)
        stdout, stderr = process.communicate(timeout=10)
    assert not stdout.strip()
    rows = [json.loads(line) for line in stderr.splitlines()]
    assert any(row["event"] == "process_log" and row.get("operation") == "startup" for row in rows)
    assert any(row.get("status_code") == 500 for row in rows)
    assert any(row.get("error_type") == "RuntimeError" for row in rows)
    assert all(row["log_schema_version"] == 1 for row in rows)
    assert "canary" not in stderr
    assert "45.9876543" not in stderr


def test_stack_frame_validation_rejects_oversized_names_before_matching():
    from app.logging import safe_frame

    assert not safe_frame("-" * 100_000 + ".py:1")
    assert not safe_frame("web.py:" + "1" * 100_000)
    assert safe_frame("web.py:123")
