"""Add, update or remove a pull request's line in CHANGELOG.md.

Usage: python3 changelog.py add|remove
Env: TITLE, NUMBER, URL, AUTHOR, DATE (YYYY-MM-DD)
"""
import os
import re
import sys

PATH = "CHANGELOG.md"
HEADINGS = {
    "feat": "Features", "fix": "Fixes", "docs": "Docs", "style": "Style",
    "refactor": "Refactor", "perf": "Performance", "test": "Tests", "build": "Build",
    "ci": "CI", "chore": "Chores", "revert": "Reverts",
}

mode = sys.argv[1]
num = os.environ["NUMBER"]
tag = f"([#{num}]("

text = open(PATH, encoding="utf-8").read() if os.path.exists(PATH) else "# Changelog\n"
lines = [l for l in text.rstrip("\n").split("\n") if tag not in l]

if mode == "add":
    title, url = os.environ["TITLE"], os.environ["URL"]
    author, date = os.environ["AUTHOR"], os.environ["DATE"]
    m = re.match(r"^(\w+)(\(([^)]*)\))?!?:\s*(.+)$", title)
    kind, scope, desc = (m.group(1), m.group(3), m.group(4)) if m else ("other", None, title)
    section = f"### {HEADINGS.get(kind, 'Other')}"
    entry = f"- {desc}{f' ({scope})' if scope else ''} ([#{num}]({url})) by @{author}"
    day = f"## {date}"
    if day not in lines:
        first = next((i for i, l in enumerate(lines) if l.startswith("## ")), len(lines))
        lines[first:first] = [day, "", section, "", entry, ""]
    else:
        start = lines.index(day)
        end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
        if section in lines[start:end]:
            lines.insert(lines.index(section, start) + 2, entry)
        else:
            lines[start + 1:start + 1] = ["", section, "", entry]

# Drop headings left empty after a removal.
out = []
for i, l in enumerate(lines):
    if l.startswith("#"):
        level = len(l) - len(l.lstrip("#"))
        nxt = next((x for x in lines[i + 1:] if x.strip()), "")
        if level >= 2 and (not nxt or (nxt.startswith("#") and len(nxt) - len(nxt.lstrip("#")) <= level)):
            continue
    out.append(l)
text = re.sub(r"\n{3,}", "\n\n", "\n".join(out)).rstrip("\n") + "\n"
open(PATH, "w", encoding="utf-8").write(text)
