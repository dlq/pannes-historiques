from __future__ import annotations

import contextlib
import contextvars
import time
from collections.abc import Iterator
from typing import Any

from .logging import log_event

# Fixed names only: cache keys can contain URLs/query text and must not become log keys.
STEP_NAMES = frozenset(
    "sheet.address sheet.explore index.render_template sheet.render_template search.sheet search.render_template debug_search.service map_context_geometries.layers map_context_geometries.payload map_layer.service search_location.sheet search_location.render_template autocomplete.suggest geocode.cache_lookup geocode.context_cache_lookup geocode.store_cache geocode.nominatim geocode.context_nominatim geocode.fallback_city geocode.context_fallback_city search.normalize_address search.collector_status search.coverage_stats search.auto_refresh_collect search.geocode search.geocode_dict search.durable_nearby_fetch search.durable_history_fetch current_layers.durable_hydro_fetch".split()
)
STEP_SUFFIXES = frozenset(
    "upsert_address find_current_matches current_map_layers previous_map_layers published_map_layers split_current_matches find_archived_outage_matches save_matches previous_outage_groups record_query coverage_stats".split()
)
CACHE_NAMES = frozenset(
    "collector_status coverage_stats current_operational_map_layers previous_operational_map_layers disclosure_map_layers regional_metric_map_layers previous_operational_archive_summary durable_runtime_get".split()
)


def safe_step_name(name: str) -> bool:
    return (
        name in STEP_NAMES
        or any(
            name == f"{prefix}.{suffix}"
            for prefix in ("search", "search_location")
            for suffix in STEP_SUFFIXES
        )
        or any(name == f"context_cache.{key}.build" for key in CACHE_NAMES)
    )


def safe_timer_attr(key, value) -> bool:
    if type(key) is not str:
        return False
    if any(
        key == f"context_cache.{name}.{suffix}"
        for name in CACHE_NAMES
        for suffix in ("hit", "expired")
    ):
        return type(value) is bool
    if key in {"geocode_cache_hit"} or any(
        key == f"{prefix}.{suffix}"
        for prefix in ("search", "search_location")
        for suffix in ("address_cache_hit", "address_persistence_available")
    ):
        return type(value) is bool
    if key == "geocode_provider":
        return type(value) is str and value in {
            "nominatim",
            "fallback_city",
            "fallback_city_centroid",
        }
    if key in {
        "query_string_length",
        "response_content_length",
        "search.query_length",
        "search.radius_m",
        "search.days",
    } or any(
        key == f"{prefix}.{suffix}"
        for prefix in ("search", "search_location")
        for suffix in (
            "match_count",
            "archived_outage_match_count",
            "current_map_layer_count",
            "disclosure_layer_count",
            "regional_metric_layer_count",
            "durable_nearby_count",
            "durable_history_count",
        )
    ):
        import math

        return type(value) in (int, float) and math.isfinite(value) and 0 <= value <= 1e15
    return False


MAX_STEP_HEADER_ITEMS = 6
_CURRENT_TIMER: contextvars.ContextVar[RequestTimer | None] = contextvars.ContextVar(
    "pannes_request_timer",
    default=None,
)


class NullTimer:
    @contextlib.contextmanager
    def step(self, _name: str) -> Iterator[None]:
        yield

    def add(self, _name: str, _elapsed_ms: float) -> None:
        return None

    def set(self, _key: str, _value: Any) -> None:
        return None

    def snapshot(self) -> dict[str, Any]:
        return {}

    def slowest_steps(self, *, limit: int = MAX_STEP_HEADER_ITEMS) -> list[tuple[str, float]]:
        return []


class RequestTimer:
    def __init__(self, *, request_id: str, route: str, method: str, path: str) -> None:
        self.request_id = request_id
        self.route = route
        self.method = method
        self.path = path
        self.started = time.perf_counter()
        self.steps: dict[str, float] = {}
        self.attrs: dict[str, Any] = {}

    @contextlib.contextmanager
    def step(self, name: str) -> Iterator[None]:
        started = time.perf_counter()
        try:
            yield
        finally:
            self.add(name, (time.perf_counter() - started) * 1000)

    def add(self, name: str, elapsed_ms: float) -> None:
        if not safe_step_name(name):
            return
        self.steps[name] = round(self.steps.get(name, 0.0) + elapsed_ms, 2)

    def set(self, key: str, value: Any) -> None:
        if safe_timer_attr(key, value):
            self.attrs[key] = value

    def snapshot(self) -> dict[str, Any]:
        total_ms = round((time.perf_counter() - self.started) * 1000, 2)
        return {
            "request_id": self.request_id,
            "route": self.route,
            "method": self.method,
            "path": self.path,
            "total_ms": total_ms,
            "steps": dict(sorted(self.steps.items())),
            "attrs": self.attrs,
        }

    def slowest_steps(self, *, limit: int = MAX_STEP_HEADER_ITEMS) -> list[tuple[str, float]]:
        return sorted(self.steps.items(), key=lambda item: item[1], reverse=True)[:limit]

    def log(self, *, status_code: int | None = None, error: BaseException | None = None) -> None:
        payload = self.snapshot()
        payload["duration_ms"] = payload.pop("total_ms")
        log_event(
            "request_timing",
            level="ERROR" if error is not None or (status_code or 0) >= 500 else "INFO",
            status_code=status_code,
            error=error,
            **payload,
        )


def current_timer() -> RequestTimer | NullTimer:
    return _CURRENT_TIMER.get() or NullTimer()


def set_current_timer(timer: RequestTimer):
    return _CURRENT_TIMER.set(timer)


def reset_current_timer(token) -> None:
    _CURRENT_TIMER.reset(token)
