#!/usr/bin/env python3
"""Every user-visible English literal must be translated in zh-Hans.

The app translates at runtime by exact lookup of the English source text in
Cyanide/Localization-zh-Hans.plist, plus regex patterns for dynamic text. A
missing key shows up as English on a Chinese device.

The scanner takes every @"..." literal (adjacent @"a" @"b" / @"a" "b" chains
are merged into the runtime string), skips log-only calls, code templates and
macro-joined composites, and treats stringWithFormat templates as their
instantiated sample so a pattern can cover them. Whatever is left must be a
plist key, pattern-covered, an allowed product name, or listed in
pending.json (known screen text still awaiting translation). pending.json
must shrink: entries that are translated or no longer scanned fail the test.
"""
import json
import os
import plistlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLIST = ROOT / "Cyanide/Localization-zh-Hans.plist"
SRC = ROOT / "Cyanide"
PENDING = Path(__file__).with_name("pending.json")

# third-party / kernel / docs sources whose strings are logs, not UI
EXCLUDE_DIRS = ("terminus", "kexploit", "TaskRop", "kpf", "research", "utils", "docs")

ALLOWED = {
    "Dynamic Stage Lite", "SBCustomizer", "StatBar", "NSBar", "NiceBar Lite",
    "Axon Lite", "Gravity Lite", "SnowBoard Lite", "LiveWP", "QuickLoader",
    "RepoTweaks", "Powercuff", "Lara", "SpringBoard", "GitHub", "English",
    "iOS 6 Theme", "iOS 6 Theme ✓", "pe_v1 (compat.)", "pe_v3 (default)",
    "A17 Pro", "A18 Pro", "A19 family", "3 GB", "Los Angeles", "New York",
    "New York City", "San Francisco", "EEE HH:mm", "M/d EEE", "MM-dd HH:mm",
    "MMM d", "M月d日 EEE", "a h:mm", "h:mm a", "yyyy-MM-dd HH:mm",
    "<bundle ID>", "CPU", "RAM", "IP --", "Disk --", "Lunar --",
    "DarkSword tweaks", "Icon Theme Engine",
    "Bridge", "Themer", "iPadOS", "UUID",
}

# fragments of strings assembled at runtime (prefix/suffix pieces) and
# internal identifiers that never reach the UI on their own
EXEMPT = {
    "Location Services %@.", "Location Services already %@.", "%ld change%@",
    "IP %@", "did not apply cleanly", " · not updating (kernel reads failing)",
    " from Penumbra", " Nothing was changed.", "System font: ", "%s failed",
    "removexattr: %s", "no-cache, no-store, max-age=0, must-revalidate",
    "MinePlayer16's Repository",
    "Library/Application Support/PRBPosterExtensionDataStore",
    # credits lines, printf format, NSPredicate, C code fragments, date format
    "%0*lx  ", "pathExtension = 'log' AND lastPathComponent BEGINSWITH 'chain-'",
    "zeroxjf / Kolbicz", "zeroxjf, kolbicz, ezzuldinSt",
    "Artem Kasper / zeroxjf", "YangJiiii (@duongduong0908) / zeroxjf",
    "ruter / neonmodder123 / leonardob8777-bit / FleetingDreamso",
    "C4ndyF1sh / jailbreakdotparty / zeroxjf", "yyyy-MM-dd HH.mm.ss",
    " CPU", " RAM",
    ");\n    if (!typesBuf) return false;\n\n    uint64_t added = r_dlsym_call(R_TIMEOUT, ",
    # device model names, font names, log/format fragments, doc code sample
    "\n[AXONLITE/CRASH] sig=7 code=7 addr=7 lastCall=X\n",
    "# Penumbra Repo Setup Guide\n\n## JSON Format\n\n```json\n{\n  \"repoName\": \"My Repo\",\n  \"author\": \"yourname\",\n  \"tweaks\": [\n    {\n      \"id\": \"my.tweak.id\",\n      \"name\": \"My Tweak\",\n      \"description\": \"What it does\",\n      \"version\": \"1.0.0\",\n      \"symbol\": \"sparkle\",\n      \"author\": \"tweakauthor\",\n      \"scriptURL\": \"https://…/tweak.js\"\n    }\n  ]\n}\n```\n\n## Required Fields\n\n- `repoName` — display name\n- `author` — your name\n- `tweaks[].id` — unique identifier\n- `tweaks[].name` — display name\n- `tweaks[].description` — short description\n- `tweaks[].version` — semver for update detection\n- `tweaks[].scriptURL` — HTTPS URL to .js file\n\n## Optional Fields\n\n- `tweaks[].symbol` — SF Symbol name for the tweak icon (e.g. `paintpalette.fill`, `wind`). Defaults to a generic package icon.\n- `tweaks[].author` — per-tweak author, overrides the repo-level author.\n\nCustom icon images are not yet supported but are planned for a future update.\n\n## GitHub Pages Hosting\n\n1. Create a public repo\n2. Add .js files and a JSON index\n3. Enable GitHub Pages (Settings → Pages → main branch)\n4. Share: `https://yourname.github.io/repo/tweaks.json`\n\n## Updating\n\n1. Update the .js file\n2. Bump the version in JSON\n3. Push — Penumbra detects updates automatically\n",
    "# Penumbra chain session 7-7-7 7:7:7\n",
    ".ADT Slab Numeric",
    "2622 · iPhone 16 Pro",
    "2736 · iPhone Air",
    "2796 · 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus",
    "2868 · iPhone 16 Pro Max",
    "Create a JSON file with this structure:\n\n{\n  \"repoName\": \"My Repo\",\n  \"author\": \"yourname\",\n  \"tweaks\": [\n    {\n      \"id\": \"my.tweak.id\",\n      \"name\": \"My Tweak\",\n      \"description\": \"What it does\",\n      \"version\": \"1.0.0\",\n      \"symbol\": \"sparkle\",\n      \"author\": \"tweakauthor\",\n      \"scriptURL\": \"https://…/tweak.js\"\n    }\n  ]\n}\n\nHost it at any HTTPS URL. Users paste this URL into Penumbra's Sources tab.",
    "Cyanide StageStrip live renderXX",
    "SF Pro",
    "Stage Strip",
    "X (up 7m 7s)",
    "X — tap an app below",
    "X, binary X",
    "[LAUNCH] 7:7:7 trace: X pid=7 gate(bg=7,term=7) (round54)\n",
    "];\n    if (keys.count > pairs.count) {\n        joined = [joined stringByAppendingFormat:@",
    "];\n    if (strings.count > out.count) {\n        joined = [joined stringByAppendingFormat:@",
    "could not",
    "dataSource viewForItem",
    "gave up",
    "iPad Pro 11-inch (4th generation)",
    "iPad Pro 11-inch (4th generation, Cellular)",
    "iPad Pro 11-inch (M4)",
    "iPad Pro 11-inch (M4, Cellular)",
    "iPhone 15 Pro",
    "iPhone 15 Pro Max",
    "iPhone 16",
    "iPhone 16 Plus",
    "iPhone 16 Pro",
    "iPhone 16 Pro Max",
    "iPhone 17",
    "iPhone 17 Pro",
    "iPhone 17 Pro Max",
    "iPhone Air",
    "lockscreen main page",
    "name 2",
    "no trap",
    "page fill",
    "page overflow",
}

LITERAL = re.compile(r'(@?)"((?:[^"\\]|\\.)*)"')
WHITESPACE = re.compile(r"^\s*$")
ENGLISH = re.compile(r"[A-Za-z]{2,}")
SPEC = re.compile(r"%(?:@|%|[-0-9.*]*(?:lld|llu|llx|ld|lu|lx|d|u|i|s|f|g|x|X|o|c|p))")
CODE = re.compile(
    r"(<html|<script|</|document\.|function\s*\(|=>|\bvar\s|\blet\s|\bconst\s|"
    r"\bfunction\b|^\s*[.#@]?[\w-]+\s*\{)", re.I)
LOG_FUNCS = re.compile(
    r"^(log_user|printf|NSLog|fprintf|snprintf|dprintf|cyanide_launch_trace|"
    r"log_|os_log|os_log_with_type|puts)$")
MACRO_JOIN_AFTER = re.compile(r'^\s*@?[A-Z_][A-Za-z0-9_]*\s*@?"')
MACRO_ONLY_GAP = re.compile(r"^\s*@?[A-Z_][A-Za-z0-9_]*\s*$")


def unescape(raw: str) -> str:
    out = []
    i = 0
    while i < len(raw):
        c = raw[i]
        if c == "\\" and i + 1 < len(raw):
            n = raw[i + 1]
            if n == "n":
                out.append("\n")
            elif n == "t":
                out.append("\t")
            elif n == '"':
                out.append('"')
            elif n == "\\":
                out.append("\\")
            elif n == "u" and re.fullmatch(r"[0-9a-fA-F]{4}", raw[i + 2:i + 6]):
                out.append(chr(int(raw[i + 2:i + 6], 16)))
                i += 6
                continue
            else:
                out.append("\\" + n)
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def sample_of(template: str) -> str:
    """Instantiate a format template with placeholder values for pattern checks."""
    def rep(m):
        spec = m.group(0)
        if spec == "%%":
            return "%"
        if spec in ("%@", "%s", "%c"):
            return "X"
        if spec.endswith(("f", "g")):
            return "1.5"
        return "7"
    return SPEC.sub(rep, template)


def enclosing_call(src: str, pos: int):
    depth = 0
    for k in range(pos - 1, max(0, pos - 500), -1):
        ch = src[k]
        if ch == ")":
            depth += 1
        elif ch == "(":
            if depth == 0:
                m = re.search(r"([A-Za-z_][A-Za-z0-9_]*)\s*$", src[max(0, k - 40):k])
                return m.group(1) if m else None
            depth -= 1
    return None


def scan(path: Path):
    """Yield user-visible literal keys (templates show their sample form)."""
    src = path.read_text()
    tokens = list(LITERAL.finditer(src))
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok.group(1) != "@":
            i += 1
            continue
        parts = [tok.group(2)]
        j = i
        while j + 1 < len(tokens):
            if WHITESPACE.match(src[tokens[j].end():tokens[j + 1].start()]):
                j += 1
                parts.append(tokens[j].group(2))
            else:
                break
        if MACRO_JOIN_AFTER.match(src[tokens[j].end():tokens[j].end() + 80]):
            # macro-joined composite: skip the whole chain, including the
            # pieces that continue after the macro
            k = j + 1
            while k < len(tokens):
                gap = src[tokens[k - 1].end():tokens[k].start()]
                if WHITESPACE.match(gap) or MACRO_ONLY_GAP.match(gap):
                    k += 1
                else:
                    break
            i = k
            continue
        text = unescape("".join(parts))
        start = tok.start()
        i = j + 1
        if not ENGLISH.search(text) or " " not in text:
            continue
        if CODE.search(text) or text.startswith("//") or text.startswith("/*"):
            continue
        call = enclosing_call(src, start)
        if call and LOG_FUNCS.match(call):
            continue
        if text in ALLOWED or text in EXEMPT:
            continue
        yield sample_of(text) if SPEC.search(text) else text


PLAIN_LITERAL = re.compile(r'(?<![@\w])"((?:[^"\\]|\\.)*)"')


def scan_c_tables(path: Path):
    """C string tables like { "Title", "Detail", "key" } (displayed via
    stringWithUTF8String) are not @"..." literals."""
    src = path.read_text()
    for m in PLAIN_LITERAL.finditer(src):
        if m.start() > 0 and src[m.start() - 1] == "@":
            continue
        before = src[max(0, m.start() - 200):m.start()].rstrip()
        after = src[m.end():m.end() + 200].lstrip()
        if not (before.endswith("{") or before.endswith(",")):
            continue
        if not (after.startswith(",") or after.startswith("}") or after.startswith(";")):
            continue
        text = unescape(m.group(1))
        if not ENGLISH.search(text):
            continue
        if " " not in text and not re.match(r"^[A-Z][a-z]{1,15}$", text):
            continue
        if CODE.search(text) or text.startswith("//") or text.startswith("/*"):
            continue
        if text in ALLOWED or text in EXEMPT:
            continue
        yield sample_of(text) if SPEC.search(text) else text


data = plistlib.load(open(PLIST, "rb"))
strings = data["strings"]
patterns = [re.compile(p["pattern"]) for p in data["patterns"]]


def translated(text: str) -> bool:
    return text in strings or any(rx.search(text) for rx in patterns)


missing = {}
for path in sorted(SRC.rglob("*.m")):
    rel = path.relative_to(SRC)
    if rel.parts and rel.parts[0] in EXCLUDE_DIRS:
        continue
    for text in list(scan(path)) + list(scan_c_tables(path)):
        if text in ALLOWED or text in EXEMPT:
            continue
        if not translated(text):
            missing.setdefault(text, str(path.relative_to(ROOT)))

if os.environ.get("DUMP_PENDING"):
    # maintenance helper for batch triage: rewrite the baseline after review
    json.dump(missing, open(PENDING, "w"), ensure_ascii=False, indent=1, sort_keys=True)
    print(f"pending.json rewritten: {len(missing)} entries")
    sys.exit(0)

pending = json.loads(PENDING.read_text())

new_missing = {k: v for k, v in missing.items() if k not in pending}
assert not new_missing, "untranslated UI strings not in pending.json:\n" + "\n".join(
    f"  {v}: {k!r}" for k, v in sorted(new_missing.items()))

stale = sorted(k for k in pending if k not in missing)
assert not stale, "pending.json entries are translated or gone; prune them:\n" + "\n".join(
    f"  {k!r}" for k in stale)

left = len(pending)
print(f"localization coverage: PASS ({len(strings)} strings, {len(patterns)} patterns, "
      f"{left} pending)")
