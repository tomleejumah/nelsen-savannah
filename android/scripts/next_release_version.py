#!/usr/bin/env python3
"""Choose the next Android versionName and versionCode.

Display names use major.minor.patch. The patch is two digits, from 01 to 99.
After .99 the next number increases and the patch returns to 01:
0.1.99 -> 0.2.01, and 0.99.99 -> 1.0.01.

versionCode always increases. Installed apps compare that number, so it must
stay above the last published release even when the display name restarts.
"""

from __future__ import annotations

import argparse
import json
import re
import urllib.request
from pathlib import Path

NEW_NAME = re.compile(r"^(\d+)\.(\d+)\.(\d{2})$")
FIRST_NAME = "0.1.01"
MIN_NEXT_CODE = 1775


def parse_properties(path: Path) -> tuple[str, int, list[str]]:
    lines = path.read_text().splitlines()
    name = "1.0"
    code = 1
    for line in lines:
        if line.startswith("VERSION_NAME="):
            name = line.split("=", 1)[1].strip()
        elif line.startswith("VERSION_CODE="):
            code = int(line.split("=", 1)[1].strip())
    return name, code, lines


def write_properties(path: Path, lines: list[str], name: str, code: int) -> None:
    updated = []
    saw_name = False
    saw_code = False
    for line in lines:
        if line.startswith("VERSION_NAME="):
            updated.append(f"VERSION_NAME={name}")
            saw_name = True
        elif line.startswith("VERSION_CODE="):
            updated.append(f"VERSION_CODE={code}")
            saw_code = True
        else:
            updated.append(line)
    if not saw_name:
        updated.append(f"VERSION_NAME={name}")
    if not saw_code:
        updated.append(f"VERSION_CODE={code}")
    path.write_text("\n".join(updated) + "\n")


def is_new_scheme(name: str) -> bool:
    match = NEW_NAME.fullmatch(name.strip())
    if not match:
        return False
    patch = int(match.group(3))
    return 1 <= patch <= 99


def increment_name(name: str) -> str:
    if not is_new_scheme(name):
        return FIRST_NAME
    major, minor, patch = (int(part) for part in name.split("."))
    if patch < 99:
        patch += 1
    else:
        patch = 1
        if minor < 99:
            minor += 1
        else:
            minor = 0
            major += 1
    return f"{major}.{minor}.{patch:02d}"


def next_release(published_name: str | None, published_code: int | None, file_name: str, file_code: int) -> tuple[str, int]:
    published_code = int(published_code or 0)
    if published_code >= file_code:
        name = increment_name(published_name or "")
        code = published_code + 1
    elif is_new_scheme(file_name) and file_code > published_code:
        name = file_name
        code = file_code
    else:
        name = FIRST_NAME
        code = max(file_code, published_code + 1, MIN_NEXT_CODE)
    if code <= published_code:
        raise SystemExit(f"Release code {code} must exceed published {published_code}")
    if code < MIN_NEXT_CODE:
        code = MIN_NEXT_CODE
    return name, code


def fetch_published(url: str) -> tuple[str, int]:
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "nelsen-android-ci",
        },
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = json.load(response)
    data = payload.get("data") or {}
    name = str(data.get("versionName") or "")
    code = int(data.get("versionCode") or 0)
    if code <= 0:
        raise SystemExit(f"Published release at {url} has no versionCode")
    return name, code


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--properties", default="version.properties")
    parser.add_argument("--from-published")
    parser.add_argument("--bump-file", action="store_true")
    args = parser.parse_args()

    path = Path(args.properties)
    file_name, file_code, lines = parse_properties(path)

    if args.from_published:
        published_name, published_code = fetch_published(args.from_published)
        name, code = next_release(published_name, published_code, file_name, file_code)
    elif args.bump_file:
        name = increment_name(file_name)
        code = max(file_code + 1, MIN_NEXT_CODE)
    else:
        raise SystemExit("Pass --from-published URL or --bump-file")

    write_properties(path, lines, name, code)
    print(f"Release version {name} (code {code})")


if __name__ == "__main__":
    main()
