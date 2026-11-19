"""Deterministic beginning/middle/end sampling for full-frame video checks."""
from __future__ import annotations


def choose_window_timestamps(
    frame_times_ms: list[int], duration_ms: int, *, frames_per_window: int = 16
) -> list[dict]:
    if duration_ms <= 0 or not frame_times_ms:
        raise ValueError("Video frame timestamps are unavailable")
    if not 2 <= frames_per_window <= 64:
        raise ValueError("frames_per_window must be between 2 and 64")
    times = sorted({int(value) for value in frame_times_ms if 0 <= value <= duration_ms})
    if not times:
        raise ValueError("Video frame timestamps are unavailable")

    # Three equal timeline regions make coverage understandable and avoid only
    # inspecting the opening shot. Nearest real presentation times are retained.
    regions = [(0, duration_ms // 3), (duration_ms // 3, 2 * duration_ms // 3),
               (2 * duration_ms // 3, duration_ms)]
    windows = []
    used: set[int] = set()
    for name, (start, end) in zip(("beginning", "middle", "end"), regions):
        width = max(1, end - start)
        targets = [round(start + (index + .5) * width / frames_per_window)
                   for index in range(frames_per_window)]
        selected = []
        for target in targets:
            nearest = min(times, key=lambda value: abs(value - target))
            if nearest not in used:
                selected.append(nearest)
                used.add(nearest)
        windows.append({"name": name, "start_ms": start, "end_ms": end,
                        "timestamps_ms": selected})
    return windows


def flatten_windows(windows: list[dict]) -> list[int]:
    return [timestamp for window in windows for timestamp in window["timestamps_ms"]]
