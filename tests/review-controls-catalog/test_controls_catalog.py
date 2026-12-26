#!/usr/bin/env python3
"""Contract between the CyanideControls Swift sources and Localizable.xcstrings.

AppIntents / ControlWidget strings are looked up by their English source
text, so a renamed string that is not renamed in the catalog silently falls
back to English. Every user-facing literal in CyanideControls/*.swift must be
a catalog key, and the catalog must keep a zh-Hans translation with no old
Cyanide branding left in its keys or values.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "CyanideControls/Localizable.xcstrings"

STR = r'"((?:[^"\\]|\\.)*)"'
PATTERNS = [
    re.compile(r"(?:IntentDescription|\bdescription)\(" + STR + r"\)"),
    re.compile(r"static let title: LocalizedStringResource = " + STR),
    re.compile(r"ControlWidgetToggle\(" + STR),
    re.compile(r"\.displayName\(" + STR + r"\)"),
    re.compile(r"Label\(" + STR + r",\s*systemImage"),
    re.compile(r"@Parameter\(title: " + STR),
    re.compile(r"timeoutMessage: " + STR),
    re.compile(r"finish\(false, " + STR + r"\)"),
    re.compile(r"LocalizedStringKey\s*=\s*\w+\s*\?\s*" + STR + r"\s*:\s*" + STR),
    re.compile(r"CyanideLocationRequestFailure\(message: " + STR + r"\)"),
    # app-side AppIntents (LocationServicesShortcut.swift)
    re.compile(r"TypeDisplayRepresentation\s*=\s*" + STR),
    re.compile(r'^\s*\.\w+: ' + STR + r",\s*$", re.M),
    re.compile(r"shortTitle: " + STR),
]

# The extension's own Swift files plus the app-side AppIntents file, which is
# compiled into the app target and looks up the same catalog at runtime.
SWIFT_SOURCES = sorted((ROOT / "CyanideControls").glob("*.swift")) + [
    ROOT / "Cyanide/LocationServicesShortcut.swift",
]

found = set()
for path in SWIFT_SOURCES:
    text = path.read_text()
    for pattern in PATTERNS:
        for match in pattern.finditer(text):
            for group in match.groups():
                found.add(group.replace('\\"', '"'))

catalog = json.loads(CATALOG.read_text())
strings = catalog["strings"]

missing = sorted(found - set(strings))
assert not missing, f"Swift strings missing from Localizable.xcstrings: {missing}"

branded = [key for key in strings if "Cyanide" in key]
assert not branded, f"old Cyanide key in catalog: {branded}"

for key, entry in strings.items():
    localizations = entry.get("localizations") or {}
    assert "zh-Hans" in localizations, f"no zh-Hans translation for {key!r}"
    value = localizations["zh-Hans"].get("stringUnit", {}).get("value", "")
    assert value, f"empty zh-Hans translation for {key!r}"
    assert "Cyanide" not in value, f"Cyanide branding in zh-Hans translation of {key!r}"

print("controls catalog keys: PASS")
