"""Offline tests only. Input objects are fixtures, never publication evidence."""

import argparse
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect as c
import evidence as e

BV = "BV1cj411x7hK"
RAW = {
    "id": BV,
    "title": "测试用原片",
    "uploader_id": c.UID,
    "uploader": "家硕_JiashuoMedia",
    "description": "简介测试",
    "duration": 601.123,
    "timestamp": 1704040200,
    "_old_archive_ids": ["bilibili 449586949_part1"],
}


class SourceTests(unittest.TestCase):
    def test_url_allowlist_and_first_page(self):
        for x in (
            BV,
            c.url(BV),
            c.url(BV) + "?t=513#reply123",
            "https://m.bilibili.com/video/" + BV + "?p=1",
        ):
            self.assertEqual(c.target(x), BV)
        for x in (
            BV + "/..",
            c.url(BV) + "?p=2",
            c.url(BV) + "?p=1&p=3",
            c.url(BV) + "?p=",
            "https://example.org/video/" + BV,
            "https://www.bilibili.com.example.org/video/" + BV,
            "https://www.bilibili.com@else.invalid/video/" + BV,
            "file:///video/" + BV,
        ):
            with self.subTest(x=x), self.assertRaises(ValueError):
                c.target(x)

    def test_metadata_bjt_and_no_raw_media_urls(self):
        meta = c.manifest({**RAW, "url": "https://example.org"}, BV, "camera")
        self.assertEqual(meta["uid"], c.UID)
        self.assertEqual(meta["aid"], "449586949")
        self.assertEqual(meta["date"], "2024-01-01")
        self.assertEqual(meta["url"], c.url(BV))
        self.assertEqual(meta["pin"], {"status": "unchecked"})
        p = c.manifest(
            {**RAW, "id": BV + "_p1", "title": RAW["title"] + " p01 片名"}, BV, "lens"
        )
        self.assertEqual(p["title"], RAW["title"])

    def test_owner_duration_category_and_part(self):
        for raw in (
            {"uploader_id": "5566"},
            {"uploader_id": None},
            {"duration": float("inf")},
            {"duration": 0},
            {"id": BV + "_p2"},
            {"title": ""},
            {"aid": "xx"},
        ):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                c.manifest({**RAW, **raw}, BV, "camera")
        with self.assertRaises(ValueError):
            c.manifest(RAW, BV, "monitor")

    def test_collaboration_has_attribution_and_exclusive_end(self):
        raw = {
            **RAW,
            "uploader_id": "123",
            "uploader": "合作投稿者",
            "description": "00:50 @家硕_JiashuoMedia 技术测试",
        }
        meta = c.manifest(raw, BV, "lens", ["123", 50, 110])
        self.assertEqual(e.interval(meta), (50, 110))
        for points in [(49, 100), (51, 111), (110, 110)]:
            with self.assertRaises(ValueError):
                e.interval(meta, *points)
        for collab in (None, ["123", 50, 700], ["777", 50, 110], ["123", 110, 50]):
            with self.assertRaises(ValueError):
                c.manifest(raw, BV, "lens", collab)
        with self.assertRaises(ValueError):
            c.manifest({**raw, "description": "无署名"}, BV, "lens", ["123", 50, 110])

    def test_pinned_author_only(self):
        meta = c.manifest(RAW, BV, "camera")
        entry = {
            "mid": int(c.UID),
            "oid": int(meta["aid"]),
            "rpid_str": "9007199254740993",
            "content": {"message": "本人原文"},
        }

        def envelope(repl):
            return {"code": 0, "data": {"upper": {"mid": int(c.UID), "top": repl}}}

        pin = c.extract_pin(meta, envelope(entry))
        self.assertEqual(
            pin,
            {
                "status": "author",
                "uid": c.UID,
                "rpid": "9007199254740993",
                "text": "本人原文",
            },
        )
        self.assertEqual(c.extract_pin(meta, envelope(None)), {"status": "none"})
        self.assertEqual(
            c.extract_pin(meta, envelope({**entry, "mid": 789})), {"status": "other"}
        )
        fallback = envelope(None)
        fallback["data"]["top"] = {"upper": entry}
        self.assertEqual(c.extract_pin(meta, fallback), pin)
        for resp in (
            {"code": -403},
            {"code": 0, "data": {}},
            envelope({**entry, "oid": 777}),
            envelope({**entry, "rpid_str": "a"}),
            envelope({**entry, "content": {}}),
        ):
            with self.assertRaises(ValueError):
                c.extract_pin(meta, resp)

    def test_non_destructive_cache_and_duration(self):
        with (
            tempfile.TemporaryDirectory() as td,
            patch.object(c, "probe", return_value=(601, {"video", "audio"})) as probe,
            redirect_stdout(StringIO()),
        ):
            where = Path(td) / BV

            def make(cat="camera"):
                c.initialize(where, c.manifest(RAW, BV, cat), Path(td) / "v.mkv")

            make()
            c.save(where / "candidate.json", {"important": "保留"})
            make()
            self.assertEqual(c.load(where / "candidate.json"), {"important": "保留"})
            with self.assertRaises(ValueError):
                make("phone")
            probe.return_value = (12, {"video", "audio"})
            with self.assertRaises(ValueError):
                make()
            probe.return_value = (601, {"video"})
            with self.assertRaises(ValueError):
                make()

    def test_rate_limit_no_network(self):
        with (
            tempfile.TemporaryDirectory() as td,
            patch.object(c.time, "sleep") as sleep,
            patch.object(c.time, "time", return_value=1000),
            redirect_stdout(StringIO()),
        ):
            where = Path(td)
            with c.rate_limit(where), self.assertRaises(ValueError), c.rate_limit(where):
                self.fail()
            self.assertEqual(c.load(where / "requests.json")["next"], 1105)
            with self.assertRaises(OSError), c.rate_limit(where):
                raise OSError("interrupted")
            sleep.assert_called_once_with(105)
            self.assertEqual(c.load(where / "requests.json")["next"], 1900)
            self.assertFalse((where / ".request-lock").exists())

    def test_timestamps_include_hours(self):
        self.assertEqual(c.seconds("8:33"), 513)
        self.assertEqual(c.seconds("1:08:33.5"), 4113.5)
        self.assertEqual(c.timestamp(4113.5), "01:08:33,500")
        self.assertEqual(c.seconds("69:01"), 4141)
        for t in ("-1", "4:60", "2:12:66", "1.5:22", "00::02", "x", ""):
            with self.assertRaises(ValueError):
                c.seconds(t)

    def test_find_preserves_source_seconds(self):
        with tempfile.TemporaryDirectory() as td, redirect_stdout(StringIO()) as sink:
            directory = Path(td)
            c.save(
                directory / "clip.json",
                {
                    "bvid": BV,
                    "segments": [
                        {"start": 513.6, "end": 515, "text": "读出"},
                        {"start": 519, "end": 522, "text": "读出"},
                    ],
                },
            )
            args = argparse.Namespace(start=510, end=517, pattern="读出", track="clip")
            e.find(args, directory, c.manifest(RAW, BV, "camera"))
            self.assertIn("?t=513", sink.getvalue())
            self.assertNotIn("?t=519", sink.getvalue())
            args.track = "../outside"
            with self.assertRaises(ValueError):
                e.find(args, directory, c.manifest(RAW, BV, "camera"))


if __name__ == "__main__":
    unittest.main()
