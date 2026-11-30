"""Languages: every fixed text the terminal app translates has a Vietnamese entry."""

import os
import re
import sys
import unittest

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, ROOT)

from lora_text import i18n  # noqa: E402


def literals(src: str) -> set[str]:
    """First arguments of tr("..."), with adjacent string literals joined."""
    out = set()
    for m in re.finditer(r'\btr\(\s*((?:"(?:[^"\\]|\\.)*"\s*)+)', src):
        parts = re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1))
        out.add("".join(parts).encode().decode("unicode_escape").encode("latin-1").decode("utf-8"))
    return out


class I18nTests(unittest.TestCase):
    def tearDown(self):
        i18n.set_lang("en")

    def test_tr(self):
        i18n.set_lang("vi")
        self.assertEqual(i18n.tr("Settings"), "Cài đặt")
        self.assertEqual(i18n.tr("Found {0} nearby.", "Lan"), "Đã tìm thấy Lan ở gần.")
        self.assertEqual(i18n.tr("no such text"), "no such text")
        i18n.set_lang("en")
        self.assertEqual(i18n.tr("Found {0} nearby.", "Lan"), "Found Lan nearby.")
        self.assertEqual(i18n.set_lang("xx"), "en")

    def test_chat_py_texts_have_vietnamese(self):
        src = open(os.path.join(ROOT, "chat.py"), encoding="utf-8").read()
        missing = sorted(t for t in literals(src) if t not in i18n.VI)
        self.assertEqual(missing, [], "add these to lora_text/i18n.py")

    def test_placeholders_match(self):
        for en, vi in i18n.VI.items():
            self.assertEqual(set(re.findall(r"\{\d\}", en)), set(re.findall(r"\{\d\}", vi)), en)

if __name__ == "__main__":
    unittest.main()
