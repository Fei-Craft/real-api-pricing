# -*- coding: utf-8 -*-
"""Regression checks for script-safe JSON embedding in scripts/build_html.py."""
from __future__ import annotations

import csv
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import build_html  # noqa: E402

INERT_MARKER = "VERIFY_MARKER_79"
INERT_INPUT = f"</script><!--{INERT_MARKER}-->"


class ScriptBreakoutParser(HTMLParser):
    """Track whether an injected comment marker ever appears outside <script>."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.in_script = False
        self.marker_comments_outside_script: list[str] = []
        self.script_chunks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "script":
            self.in_script = True

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "script":
            self.in_script = False

    def handle_data(self, data: str) -> None:
        if self.in_script:
            self.script_chunks.append(data)

    def handle_comment(self, data: str) -> None:
        if INERT_MARKER in data and not self.in_script:
            self.marker_comments_outside_script.append(data)


class BuildHtmlEscapingTest(unittest.TestCase):
    def test_json_for_script_escapes_html_and_line_separators(self) -> None:
        payload = {
            "closing": "</script></SCRIPT></ScRiPt>",
            "html": "<b>a & b</b>",
            "separators": "line\u2028para\u2029",
            "zh": "帕累托前沿",
        }
        serialized = build_html.json_for_script(payload)
        for forbidden in ("<", ">", "&", "\u2028", "\u2029"):
            self.assertNotIn(forbidden, serialized)
        self.assertIn("帕累托前沿", serialized)
        self.assertEqual(json.loads(serialized), payload)

    def test_render_html_single_pass_avoids_placeholder_collision(self) -> None:
        data = {
            "note": f"{INERT_INPUT} literal __COLORS__ and __DATA__",
            "boards": {},
            "points": [],
            "configuration_points": [],
            "mix": {"cache": 0.8, "input": 0.1, "output": 0.1},
        }
        colors = {"OpenAI": "#10a37f", "other": "#888888", "sentinel": "__DATA__"}
        html = build_html.render_html(data, colors)

        parser = ScriptBreakoutParser()
        parser.feed(html)
        parser.close()

        self.assertEqual(parser.marker_comments_outside_script, [])
        script_body = "\n".join(parser.script_chunks)
        self.assertIn(INERT_MARKER, script_body)
        self.assertNotIn("</script>", script_body.lower())

        match_data = re.search(r"const DATA = (.*?);\nconst VENDOR_COLOR = (.*?);", script_body, flags=re.S)
        self.assertIsNotNone(match_data)
        assert match_data is not None
        parsed_data = json.loads(match_data.group(1))
        parsed_colors = json.loads(match_data.group(2))
        self.assertEqual(parsed_data["note"], data["note"])
        self.assertEqual(parsed_colors, colors)

    def test_end_to_end_pipeline_blocks_script_breakout_and_collision(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            shutil.copytree(ROOT / "data", tmp_root / "data")
            shutil.copytree(ROOT / "config", tmp_root / "config")
            shutil.copytree(ROOT / "scripts", tmp_root / "scripts")

            adopted_path = tmp_root / "data" / "adopted.csv"
            with adopted_path.open("r", encoding="utf-8", newline="") as fh:
                reader = csv.DictReader(fh)
                fieldnames = reader.fieldnames
                assert fieldnames is not None
                rows = list(reader)
            self.assertGreater(len(rows), 0)

            injected = f"{INERT_INPUT} __COLORS__"
            rows[0]["decision_note"] = f"{rows[0].get('decision_note', '')} {injected}"
            with adopted_path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.DictWriter(fh, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(rows)

            subprocess.run(
                [sys.executable, str(tmp_root / "scripts" / "compute.py")],
                cwd=tmp_root,
                check=True,
                capture_output=True,
                text=True,
            )
            subprocess.run(
                [sys.executable, str(tmp_root / "scripts" / "build_html.py")],
                cwd=tmp_root,
                check=True,
                capture_output=True,
                text=True,
            )

            html_path = tmp_root / "_build" / "帕累托交互图.html"
            html = html_path.read_text(encoding="utf-8")
            self.assertIn(INERT_MARKER, html)

            parser = ScriptBreakoutParser()
            parser.feed(html)
            parser.close()

            self.assertEqual(
                parser.marker_comments_outside_script,
                [],
                f"Injected marker escaped <script>: {parser.marker_comments_outside_script}",
            )
            script_body = "\n".join(parser.script_chunks)
            self.assertIn(INERT_MARKER, script_body)
            self.assertNotIn("</script>", script_body.lower())

            # Verify the generated inline script is syntactically valid JavaScript.
            js_path = tmp_root / "_build" / "check_script.js"
            js_path.write_text(script_body, encoding="utf-8")
            subprocess.run(["node", "--check", str(js_path)], check=True)

            # Verify runtime JSON preserves both the closing-tag payload and literal __COLORS__.
            match_data = re.search(r"const DATA = (.*?);\nconst VENDOR_COLOR = (.*?);", script_body, flags=re.S)
            self.assertIsNotNone(match_data)
            assert match_data is not None
            embedded_data = json.loads(match_data.group(1))
            notes = [p.get("note", "") for p in embedded_data["points"]]
            self.assertTrue(
                any(injected in note for note in notes),
                "Expected injected payload with __COLORS__ to survive intact in embedded DATA",
            )


if __name__ == "__main__":
    unittest.main()
