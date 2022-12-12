#!/usr/bin/env python3
"""
YearInCommits — Python 3.13 Git Commit DAG & Portfolio Retrospective Analyzer.
Aggregates live 2022 repository milestones, commit timestamps, and C17 LOC telemetry.
"""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path


def scan_repo_commits(repo_dir: Path) -> list[dict]:
    git_dir = repo_dir / ".git"
    if not git_dir.exists():
        return []
    try:
        out = subprocess.check_output(
            ["git", "-C", str(repo_dir), "log", "--format=%H\t%aI\t%s"],
            text=True,
            stderr=subprocess.DEVNULL,
        )
    except Exception:
        return []

    commits = []
    for line in out.splitlines():
        parts = line.split("\t", 2)
        if len(parts) == 3:
            commits.append({"sha": parts[0][:8], "authorDate": parts[1], "subject": parts[2]})
    return commits


def run_c17_scanner(scanner_bin: Path, target_dir: Path) -> dict:
    out = subprocess.check_output([str(scanner_bin), str(target_dir)], text=True)
    return json.loads(out)


def main() -> None:
    req = json.loads(sys.stdin.read())
    repos_root = Path(req["reposRoot"])
    scanner_bin = Path(req["scannerBin"])

    repo_dirs = sorted(
        [
            p
            for p in repos_root.iterdir()
            if p.is_dir() and p.name.startswith("2022-")
        ],
        key=lambda p: p.name,
    )

    monthly_milestones = []
    total_commits = 0

    for rdir in repo_dirs:
        month_code = rdir.name[:7]  # e.g. 2022-01
