#!/usr/bin/env python3
"""Localization path contracts: why a translated key can still show English.

The runtime translates by exact lookup of the English source text
(Cyanide/Localization-zh-Hans.plist). Three places escape that lookup even
when the key itself is translated:

1. C string tables (`static const struct table[] = { "Title", "Detail", ... }`)
   displayed through -[NSString stringWithUTF8String:]. They are not
   @"..." literals and must still be keys in the zh-Hans table.
2. UIListContentConfiguration.text / secondaryText (Settings, Lara, Process
   Viewer, ...): they do not pass through UILabel -setText:, so the runtime
   swizzles -setText: / -setSecondaryText: in CyanideLanguage.m.
3. UIButtonConfiguration.title and composed table footers/headers
   (`componentsJoinedByString:` joined status + about + credit): a joined
   string has no single key, and a button configuration title does not reach
   UIButton's -setTitle:forState:.

Known gaps live in pending_paths.json and must shrink. Set DUMP_PENDING=1 to
rewrite the baseline after a fix (review it before committing).
"""
import json
import os
import plistlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "Cyanide"
PLIST = SRC / "Localization-zh-Hans.plist"
LANG_IMPL = SRC / "Localization/CyanideLanguage.m"
PENDING = Path(__file__).with_name("pending_paths.json")

EXCLUDE_DIRS = ("terminus", "kexploit", "TaskRop", "kpf", "research", "utils", "docs")

# Product / model names shown in pickers: kept in English on every language.
PRODUCT_NAMES = {
    "iPhone 15 Pro", "iPhone 15 Pro Max", "iPhone 16", "iPhone 16 Plus",
    "iPhone 16 Pro", "iPhone 16 Pro Max", "iPhone 17", "iPhone 17 Pro",
    "iPhone 17 Pro Max", "iPhone Air",
    "iPad Pro 11-inch (M4)", "iPad Pro 11-inch (M4, Cellular)",
    "iPad Pro 11-inch (4th generation)", "iPad Pro 11-inch (4th generation, Cellular)",
}

TABLE = re.compile(r"static const [A-Za-z_][A-Za-z0-9_ ]*\[\]\s*=\s*\{(.*?)\n\};", re.S)
C_LITERAL = re.compile(r'(?<!@)"((?:[^"\\]|\\.)*)"')
FULL = re.compile(r"^[A-Z][A-Za-z0-9+ -]*$")
CODE_LIKE = re.compile(r"[{}<>]|^\s*[A-Za-z_]+\(|function|var |const |=\s*[A-Za-z]")
FOOTER = re.compile(
    r"- \(NSString \*\)tableView:\(UITableView \*\)tableView "
    r"titleFor(?:Footer|Header)InSection:\(NSInteger\)section\s*\{(.*?)\n\}",
    re.S,
)


def unescape(raw: str) -> str:
    out = []
    i = 0
    while i < len(raw):
        c = raw[i]
        if c == "\\" and i + 1 < len(raw):
            n = raw[i + 1]
            out.append({"n": "\n", "t": "\t", '"': '"', "\\": "\\"}.get(n, "\\" + n))
            i += 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def ui_like(text: str) -> bool:
    """A display string, not a key, symbol name, path or code fragment."""
    if not re.search(r"[A-Za-z]{2,}", text):
        return False
    if "://" in text or "\n" in text or "\\" in text:
        return False
    if " " in text:
        return not CODE_LIKE.search(text)
    # Single word: Title-case display text such as "Full", "EDR", "Hardware".
    if not FULL.match(text):
        return False
    if re.search(r"[a-z][A-Z]", text):   # camelCase identifier / preference key
        return False
    return len(text) >= 2


def source_files(suffixes):
    for path in sorted(SRC.rglob("*")):
        if path.suffix not in suffixes:
            continue
        rel = path.relative_to(SRC)
        if rel.parts and rel.parts[0] in EXCLUDE_DIRS:
            continue
        yield path, rel


data = plistlib.load(open(PLIST, "rb"))
strings = data["strings"]
patterns = [re.compile(p["pattern"]) for p in data["patterns"]]


def translated(text: str) -> bool:
    return text in strings or any(rx.search(text) for rx in patterns)


gaps = {}

# ---- 1. C string tables ------------------------------------------------

for path, rel in source_files({".m", ".c"}):
    src = path.read_text()
    for m in TABLE.finditer(src):
        line = src[:m.start()].count("\n") + 1
        for lit in C_LITERAL.finditer(m.group(1)):
            text = unescape(lit.group(1))
            if not ui_like(text) or text in PRODUCT_NAMES:
                continue
            if not translated(text):
                gaps[f"table:{rel}:{line}: {text}"] = (
                    f"C string table text missing from zh-Hans plist: {rel}:{line}: {text!r}"
                )

# ---- 2. UIListContentConfiguration / UIButtonConfiguration paths -------

lang = LANG_IMPL.read_text()

# UIListContentConfiguration.text / secondaryText bypass UILabel -setText:.
list_content_swizzled = (
    "UIListContentConfiguration" in lang
    and "@selector(setText:)" in lang
    and "@selector(setSecondaryText:)" in lang
    and re.search(r"CYSwizzleInstance\([^;]*setSecondaryText:", lang, re.S) is not None
)
if not list_content_swizzled:
    for path, rel in source_files({".m"}):
        src = path.read_text()
        if "UIListContentConfiguration" not in src:
            continue
        for m in re.finditer(r"\b(?:c|cfg|config)\.(?:text|secondaryText)\s*=\s*([^;]*);", src):
            if '@"' in m.group(1) and "CyanideLocalized" not in m.group(1):
                line = src[:m.start()].count("\n") + 1
                gaps[f"listcfg:{rel}:{line}"] = (
                    f"UIListContentConfiguration text/secondaryText not localized: {rel}:{line}"
                )

# UIButtonConfiguration.title never reaches UIButton -setTitle:forState:.
button_cfg_swizzled = (
    "UIButtonConfiguration" in lang
    and re.search(r"CYSwizzleInstance\([^;]*UIButtonConfiguration", lang, re.S) is not None
)
if not button_cfg_swizzled:
    for path, rel in source_files({".m"}):
        src = path.read_text()
        for m in re.finditer(r"\b\w*[Cc]fg\.title\s*=\s*([^;]*);", src):
            rhs = m.group(1)
            if '@"' in rhs and "CyanideLocalized" not in rhs:
                line = src[:m.start()].count("\n") + 1
                gaps[f"buttoncfg:{rel}:{line}"] = (
                    f"UIButtonConfiguration.title not localized: {rel}:{line}: {rhs.strip()[:60]}"
                )

# ---- 3. Composed table footers / headers -------------------------------

composed = []
for path, rel in source_files({".m"}):
    src = path.read_text()
    for m in FOOTER.finditer(src):
        if "componentsJoinedByString" in m.group(1):
            composed.append(f"{rel}:{src[:m.start()].count(chr(10)) + 1}")
if composed:
    # A joined footer has no single plist key; CyanideLocalized must split
    # composed text on newlines and translate line by line.
    if 'componentsSeparatedByString:@"\\n"' not in lang:
        for site in composed:
            gaps[f"footer:{site}"] = (
                "joined table footer/header cannot match a plist key and "
                f"CyanideLocalized does not translate line by line: {site}"
            )

if os.environ.get("DUMP_PENDING"):
    json.dump(gaps, open(PENDING, "w"), ensure_ascii=False, indent=1, sort_keys=True)
    print(f"pending_paths.json rewritten: {len(gaps)} entries")
    sys.exit(0)

pending = json.loads(PENDING.read_text()) if PENDING.exists() else {}
new = sorted(k for k in gaps if k not in pending)
stale = sorted(k for k in pending if k not in gaps)
assert not new, "unlocalized path gaps not in pending_paths.json:\n  " + "\n  ".join(
    gaps[k] for k in new
)
assert not stale, "pending_paths.json entries are fixed or gone; prune them:\n  " + "\n  ".join(
    stale
)
print(
    f"localization paths: PASS ({len(strings)} strings, {len(patterns)} patterns, "
    f"{len(pending)} pending; list-content "
    f"{'swizzled' if list_content_swizzled else 'call-site wrapped'}, button-config "
    f"{'swizzled' if button_cfg_swizzled else 'call-site wrapped'}, "
    f"{len(composed)} composed footer/header methods)"
)
