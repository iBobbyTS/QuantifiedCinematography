"""Use tiny fixtures to check OCR track boundaries, unmatched cues and cache isolation."""

import argparse
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect
import evidence
import screen

BV = "BV1cj411x7hK"
META = {"video": "example.mp4", "bvid": BV, "duration": 600}
ROWS = [
    {"start": 512.5, "end": 515, "text": "28.25 毫秒（勘误）"},
    {"start": 516, "end": 518, "text": "这一项的读出时间"},
    {"start": 560, "end": 562, "text": "读出速度"},
    {"start": 564, "end": 565, "text": "记错了"},
]


class ScreenTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.dst = Path(temp.name)
        collect.save(self.dst / "screen.json", {"bvid": BV, "segments": ROWS})
        self.candidate = self.dst / "candidate.json"
        collect.save(
            self.candidate, {"bvid": BV, "devices": [{"measurements": [{"at": 513}]}]}
        )
        self.args = argparse.Namespace(
            start=None, end=None, pattern="读出", track="screen", uncovered=12
        )

    def run_search(self):
        with redirect_stdout(StringIO()) as stdout:
            evidence.find(self.args, self.dst, META)
            return stdout.getvalue()

    def test_uncovered_always_keeps_corrections(self):
        old = self.candidate.read_bytes()
        result = self.run_search()
        self.assertIn("勘误", result)
        self.assertIn("记错了", result)
        self.assertNotIn("?t=516", result)
        self.assertIn("?t=560", result)
        self.assertEqual(self.candidate.read_bytes(), old)
        self.args.uncovered = None
        self.assertNotIn("勘误", self.run_search())
        self.assertIn("?t=516", self.run_search())

    def test_full_frame_keeps_other_boxes_with_correction_headline(self):
        rows = [
            {"start": 512, "end": 513, "text": "刊误"},
            {"start": 512, "end": 513, "text": "4K 超采样"},
            {"start": 513, "end": 514, "text": "其他页"},
        ]
        with (
            patch.object(screen, "scan_full", return_value=rows) as reader,
            redirect_stdout(StringIO()),
        ):
            for _ in range(2):
                screen.run(self.dst, META, 510, 515, False, full=True)
            reader.assert_called_once_with("example.mp4", 510, 515)
            for settings in ({"line": 0.86}, {"italic": True}):
                with self.assertRaises(ValueError):
                    screen.run(self.dst, META, 510, 515, False, full=True, **settings)
        self.args.track = "screen-full-510000-515000"
        data = collect.load(self.dst / (self.args.track + ".json"))
        self.assertEqual(data["canvas"], [1280, 720])
        self.assertEqual(data["step"], 1)
        result = self.run_search()
        self.assertIn("刊误", result)
        self.assertIn("4K 超采样", result)
        self.assertNotIn("其他页", result)
        self.assertIn("?t=512", result)
        self.assertEqual(collect.load(self.dst / "screen.json")["segments"], ROWS)
        self.args.uncovered = None
        self.assertNotIn("4K 超采样", self.run_search())

    def test_search_includes_battery_observations_and_caption_variants(self):
        import re

        for text in (
            "勘误",
            "刊误",
            "口誤",
            "记错了",
            "圖已更換",
            "以字幕为准",
            "修正",
        ):
            self.assertRegex(text, evidence.CORRECTION)
        for text in (
            "电量",
            "充电",
            "续航",
            "拍了两千张",
            "D′uv",
            "450 nm",
            "不足一小时，59%",
        ):
            self.assertRegex(text, re.compile(evidence.DEFAULT, re.IGNORECASE))

    def test_candidate_bv_and_range(self):
        self.args.uncovered = -1
        with self.assertRaises(ValueError):
            self.run_search()
        self.args.uncovered = 12
        collect.save(self.candidate, {"bvid": "BV1Pj411Q7Q4", "devices": []})
        with self.assertRaises(ValueError):
            self.run_search()

    def test_screen_clip_reuse_and_no_whisper_overwrite(self):
        original = self.dst / "whisper.json"
        collect.save(original, {"example": "test"})
        initial = original.read_bytes()
        with (
            patch.object(screen, "scan", return_value=ROWS) as scan,
            redirect_stdout(StringIO()),
        ):
            for _ in range(2):
                screen.run(self.dst, META, 510, 570, False)
            scan.assert_called_once_with("example.mp4", 510, 570)
        info = collect.load(self.dst / "screen-510000-570000.json")
        self.assertEqual(info["segments"], ROWS)
        self.assertEqual(info["step"], 0.5)
        self.assertEqual(initial, original.read_bytes())
        with self.assertRaises(ValueError):
            screen.run(self.dst, {**META, "bvid": "BV1Pj411Q7Q4"}, 510, 570, False)

    def test_inset_and_italic_lines_get_independent_caches(self):
        with (
            patch.object(screen, "scan", return_value=ROWS) as scan,
            redirect_stdout(StringIO()),
        ):
            for _ in range(2):
                screen.run(self.dst, META, 510, 570, False, 0.86, False)
                screen.run(self.dst, META, 510, 570, False, 0.86, True)
            self.assertEqual(scan.call_count, 2)
            scan.assert_called_with("example.mp4", 510, 570, 0.86, True)
        for suffix in ["", "-italic"]:
            data = collect.load(self.dst / f"screen-line860{suffix}-510000-570000.json")
            self.assertEqual(data["line"], 0.86)
            self.assertEqual(data["italic"], bool(suffix))
        self.assertNotIn("line", collect.load(self.dst / "screen.json"))

    def test_inset_line_limits_checked_before_invoking_ffmpeg(self):
        for value in [None, 0.02, 0.975, float("nan"), float("inf"), 0.8599]:
            with self.assertRaises(ValueError):
                screen.run(self.dst, META, 510, 570, False, value, True)

    def test_collaboration_video_limits_and_empty_scan(self):
        meta = {**META, "collaboration": {"start": 500, "end": 525}}
        args = argparse.Namespace(start=None, end=None)
        with (
            patch.object(screen, "scan", return_value=[]) as scan,
            redirect_stdout(StringIO()),
        ):
            (self.dst / "screen.json").unlink()
            evidence.screen(args, self.dst, meta)
            scan.assert_called_once_with("example.mp4", 500, 525)
            self.assertEqual(collect.load(self.dst / "screen.json")["segments"], [])
            args.end = 526
            with self.assertRaises(ValueError):
                evidence.screen(args, self.dst, meta)
            self.assertEqual(scan.call_count, 1)


if __name__ == "__main__":
    unittest.main()
