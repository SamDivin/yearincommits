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
