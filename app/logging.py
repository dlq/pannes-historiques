"""Bounded operational events. Never serialize arbitrary messages or exception text."""

from __future__ import annotations

import json
import logging
import math
import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError
from uuid import uuid4

MAX_EVENT_BYTES = 8192
EVENTS = frozenset(
    "request_timing request_failed container_fetch_completed container_fetch_failed container_started container_stopped container_failed dependency_retry dependency_failed job_failed summary_publication_failed maintenance_step_failed ingestion_unhealthy health_check_failed archive_refresh_started archive_refresh_completed collection_failed sheet_request_failed usage_write_failed usage_read_failed unknown_cron process_log unstructured_log logging_event_rejected".split()
)
ROUTES = frozenset(
    "unmatched container blocked cost_health usage_evidence usage_collection ingestion_health durable_hydro durable_status durable_nearby durable_history_nearby durable_runtime index search_map_alias sheet about robots_txt sitemap_xml well_known_security_txt security_txt_alias humans_txt llms_txt healthz favicon_alias leaflet_css_tombstone leaflet_js_tombstone service_worker search debug_timing_search map_context_geometries map_layer search_location autocomplete collect collect_changed collect_bis collect_aip collect_disclosures cron_hydro cron_hydro_durable_fetch cron_disclosures cron_disclosures_batch cron_disclosures_parse_source internal_disclosures_export internal_disclosure_source_file internal_raw_snapshot static".split()
)
OPERATIONS = frozenset(
    "container_fetch container_hydro_sync municipal_archive archive_health derived_hydro_feed_history geocode_cache usage_evidence ingestion_health archive_summary d1_idempotent durable_runtime durable_nearby durable_history durable_hydro hydro_schedule maintenance_schedule disclosure_sync startup listen worker_start worker_exit shutdown signal worker_timeout".split()
)
ERROR_TYPES = frozenset(
    "Error TypeError RangeError SyntaxError ReferenceError URIError AggregateError TimeoutError AbortError HTTPError URLError ValueError RuntimeError OSError ConnectionError JSONDecodeError OperationalError DatabaseError exception".split()
)
ERROR_CODES = frozenset(
    "operation_failed timeout aborted http_error invalid_data d1_overloaded".split()
)
JOB_NAMES = frozenset(
    "hydro_changed maintenance disclosures disclosures_batch disclosure_sync disclosure_archive".split()
)
NUMERIC_FIELDS = frozenset(
    "duration_ms attempt delay_ms processed_count error_count snapshot_age_minutes consecutive_failures".split()
)
BOOL_FIELDS = frozenset("has_query has_coordinates".split())
ENUM_FIELDS = {
    "route": ROUTES,
    "operation": OPERATIONS,
    "error_type": ERROR_TYPES,
    "error_code": ERROR_CODES,
    "job_name": JOB_NAMES,
    "method": frozenset("GET HEAD POST PUT PATCH DELETE OPTIONS".split()),
    "domain": frozenset("current planned archive context overview".split()),
    "scope": frozenset("local province".split()),
    "language": frozenset(("fr", "en")),
    "source": frozenset(("bis", "aip")),
}
REQUEST_ID = re.compile(
    r"(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-f0-9]{16,32}-[A-Z0-9]{3})\Z"
)

FRAME_MODULES = frozenset(
    "web.py perf.py services.py hydro.py disclosures.py durable_runtime.py geocoding.py safe_files.py db.py logging.py worker.js container.js container-proxy.js usage-evidence.js d1-retry.js logging.js".split()
)
FRAME = re.compile(r"([a-z0-9_-]{1,64}\.(?:py|js)):[1-9][0-9]{0,6}(?::[1-9][0-9]{0,5})?\Z")
CURSOR = re.compile(r"bispoly:[0-9]{14}:[0-9]{1,10}\Z")


def safe_frame(value) -> bool:
    match = FRAME.fullmatch(value) if type(value) is str and len(value) <= 80 else None
    return bool(match and match[1] in FRAME_MODULES)


def request_id(value: str | None = None) -> str:
    return value if isinstance(value, str) and REQUEST_ID.fullmatch(value) else uuid4().hex


def safe_error(error: BaseException | None) -> dict:
    kind = type(error).__name__
    kind = kind if kind in ERROR_TYPES else "exception"
    code = "timeout" if isinstance(error, TimeoutError) else "operation_failed"
    if isinstance(error, HTTPError):
        code = "http_error"
    elif isinstance(error, (ValueError, TypeError)):
        code = "invalid_data"
    result = {"error_type": kind, "error_code": code}
    if isinstance(error, HTTPError) and type(error.code) is int and 100 <= error.code <= 599:
        result["status_code"] = error.code
    frames = []
    tb = error.__traceback__ if isinstance(error, BaseException) else None
    while tb is not None and len(frames) < 20:
        filename = Path(tb.tb_frame.f_code.co_filename)
        if filename.parent == Path(__file__).parent and filename.name in FRAME_MODULES:
            frames.append(f"{filename.name}:{tb.tb_lineno}")
        tb = tb.tb_next
    if frames:
        result["error_frames"] = frames
    return result


def _number(value) -> bool:
    return type(value) in (int, float) and math.isfinite(value) and 0 <= value <= 1e15


def build_event(event: str, level: str = "INFO", **fields) -> dict:
    payload = {
        "log_schema_version": 1,
        "timestamp": datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "level": level if level in {"DEBUG", "INFO", "WARN", "ERROR"} else "INFO",
        "event": event if event in EVENTS else "logging_event_rejected",
        "service": "web",
        "environment": "production"
        if os.environ.get("APP_LOG_ENVIRONMENT") == "production"
        else "development",
    }
    if event not in EVENTS:
        return payload
    for key, value in fields.items():
        if key in ENUM_FIELDS and type(value) is str and value in ENUM_FIELDS[key]:
            payload[key] = value
        elif key in NUMERIC_FIELDS and _number(value):
            payload[key] = value
        elif key in BOOL_FIELDS and type(value) is bool:
            payload[key] = value
        elif key == "status_code" and type(value) is int and 100 <= value <= 599:
            payload[key] = value
        elif key == "request_id" and type(value) is str and REQUEST_ID.fullmatch(value):
            payload[key] = value
        elif key == "run_id" and type(value) is int and 0 < value <= 1e15:
            payload[key] = value
        elif key == "source_cursor" and type(value) is str and CURSOR.fullmatch(value):
            payload[key] = value
        elif key == "error_frames" and type(value) is list:
            payload[key] = [frame for frame in value[:20] if safe_frame(frame)]
        elif key == "steps" and type(value) is dict:
            from .perf import safe_step_name

            payload[key] = {
                k: v
                for k, v in list(value.items())[:64]
                if type(k) is str and safe_step_name(k) and _number(v)
            }
        elif key == "attrs" and type(value) is dict:
            from .perf import safe_timer_attr

            payload[key] = {k: v for k, v in list(value.items())[:64] if safe_timer_attr(k, v)}
    if len(json.dumps(payload, ensure_ascii=True).encode()) > MAX_EVENT_BYTES:
        payload.pop("steps", None)
        payload.pop("attrs", None)
        payload["truncated"] = True
    return payload


class JsonFormatter(logging.Formatter):
    def format(self, record):
        # Rebuild even structured records; no raw getMessage(), args, stack or locals.
        fields = record.msg if type(record.msg) is dict else {}
        fields = dict(fields)
        event = fields.pop(
            "event", "process_log" if record.name.startswith("gunicorn") else "unstructured_log"
        )
        fields.pop("level", None)
        if type(record.msg) is str and record.name.startswith("gunicorn"):
            for prefix, operation in {
                "Starting gunicorn": "startup",
                "Listening at:": "listen",
                "Booting worker": "worker_start",
                "Worker exiting": "worker_exit",
                "Shutting down": "shutdown",
                "Handling signal": "signal",
                "WORKER TIMEOUT": "worker_timeout",
            }.items():
                if record.msg.startswith(prefix):
                    fields["operation"] = operation
                    break
        if record.exc_info and record.exc_info[1] is not None:
            fields.update(safe_error(record.exc_info[1]))
        level = (
            "WARN"
            if record.levelno == logging.WARNING
            else "ERROR"
            if record.levelno >= logging.ERROR
            else "DEBUG"
            if record.levelno < logging.INFO
            else "INFO"
        )
        return json.dumps(
            build_event(event, level, **fields), ensure_ascii=True, separators=(",", ":")
        )


class SafeStreamHandler(logging.StreamHandler):
    def emit(self, record):
        try:
            # Resolve stderr at emission, including after test/server stream replacement.
            sys.stderr.write(self.format(record) + "\n")
        except Exception:
            # Logging must never fail a request or print the original unsafe record.
            pass


def logging_config() -> dict:
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"json": {"()": JsonFormatter}},
        "handlers": {"json": {"()": SafeStreamHandler, "formatter": "json"}},
        "root": {"level": "INFO", "handlers": ["json"]},
        "loggers": {
            name: {"handlers": [], "propagate": True, "level": "INFO"}
            for name in ("gunicorn.error", "gunicorn.access", "werkzeug", "flask.app")
        },
    }


def configure_logging() -> None:
    import logging.config

    if not any(isinstance(handler, SafeStreamHandler) for handler in logging.getLogger().handlers):
        logging.config.dictConfig(logging_config())


def log_event(
    event: str, *, level: str = "INFO", error: BaseException | None = None, **fields
) -> None:
    try:
        from .perf import current_timer

        timer = current_timer()
        if hasattr(timer, "request_id"):
            fields.setdefault("request_id", timer.request_id)
            fields.setdefault("route", timer.route)
        if error is not None:
            fields.update(safe_error(error))
        logging.getLogger("pannes.events").log(
            {
                "DEBUG": logging.DEBUG,
                "INFO": logging.INFO,
                "WARN": logging.WARNING,
                "ERROR": logging.ERROR,
            }.get(level, logging.INFO),
            build_event(event, level, **fields),
        )
    except Exception:
        pass
