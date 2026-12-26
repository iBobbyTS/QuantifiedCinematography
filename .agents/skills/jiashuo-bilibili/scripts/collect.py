#!/usr/bin/env python3
"""Bilibili-only media preparation. Does not publish material or modify the site."""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, urlopen

UID = "228311343"
BV = re.compile(r"BV[0-9A-Za-z]{10}\Z")
KINDS = ("camera", "lens", "light", "phone")
HOME = Path(".video-work")
BJT = timezone(timedelta(hours=8))


def ensure(ok, msg):
    if not ok:
        raise ValueError(msg)


def target(value):
    """Accept only a canonical BV or a full Bilibili video link. Never follow pasted redirects."""
    value = value.strip()
    if BV.fullmatch(value):
        return value
    u = urlparse(value)
    ensure(
        u.scheme in ("http", "https")
        and u.netloc.lower() in ("www.bilibili.com", "bilibili.com", "m.bilibili.com"),
        "只接受 B 站原片或 BV 号",
    )
    m = re.fullmatch(r"/video/(BV[0-9a-zA-Z]{10})/?", u.path)
    ensure(m and not u.params, "请提供完整的 B 站视频地址")
    query = parse_qs(u.query, keep_blank_values=True)
    ensure(
        query.get("p", ["1"]) == ["1"],
        "当前站点只支持首 P，禁止用首 P 秒数代替其他分 P",
    )
    return m[1]


def url(bv):
    ensure(BV.fullmatch(bv), "无效 BV 号")
    return "https://www.bilibili.com/video/" + bv + "/"


def read(path):
    return Path(path).read_text(encoding="utf-8-sig")


def load(path):
    return json.loads(read(path))


def save(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    tmp.replace(path)


def timestamp(s):
    n = round(float(s) * 1000)
    return "%02d:%02d:%02d,%03d" % (
        n // 3600000,
        n // 60000 % 60,
        n // 1000 % 60,
        n % 1000,
    )


def seconds(value):
    parts = str(value).split(":")
    ensure(
        len(parts) <= 3 and all(re.fullmatch(r"\d+(\.\d+)?", p) for p in parts),
        "无效时间",
    )
    ensure(
        all(p.isdigit() for p in parts[:-1]) and all(float(p) < 60 for p in parts[1:]),
        "无效分秒",
    )
    return sum(float(p) * 60**i for i, p in enumerate(reversed(parts)))


def manifest(raw, bv, cat, collab=None):
    """Reduce yt-dlp info to metadata. Keep the source's release date in China time."""
    ensure(cat in KINDS, "无效类别")
    ident = str(raw.get("id", ""))
    ensure(ident == bv or ident == bv + "_p1", "BV 号或分 P 不符")
    owner = str(raw.get("uploader_id", ""))
    person = str(raw.get("uploader") or "").strip()
    ensure(person and owner.isdigit(), "未取得作者身份")
    if raw.get("timestamp"):
        date = datetime.fromtimestamp(float(raw["timestamp"]), BJT).date().isoformat()
    else:
        date = datetime.strptime(raw.get("date", ""), "%Y-%m-%d").date().isoformat()
    dur = float(raw["duration"])
    ensure(math.isfinite(dur) and dur > 0, "无效时长")
    title = str(raw.get("title") or "").strip()
    ensure(title, "缺少原片标题")
    if ident.endswith("_p1"):
        title = re.sub(r"^(.+?) p0?1(?:\s.*)?$", r"\1", title, flags=re.IGNORECASE)
    desc = str(raw.get("description") or "")
    data = dict(
        bvid=bv,
        url=url(bv),
        title=title,
        date=date,
        duration=dur,
        category=cat,
        uploader=person,
        uid=owner,
        description=desc,
        pin={"status": "unchecked"},
    )
    if owner != UID:
        ensure(
            collab and len(collab) == 3 and str(collab[0]) == owner,
            "作者不符。联合投稿须核实署名并提供投稿 UID 和家硕负责的时间段",
        )
        lo, hi = map(int, collab[1:])
        ensure(0 <= lo < hi <= dur and "家硕" in desc, "联合投稿缺少署名或时间段无效")
        data["collaboration"] = dict(uploader=person, start=lo, end=hi)
    elif collab:
        raise ValueError("本人投稿无需联合投稿参数")
    aid = raw.get("aid")
    if not aid:
        for key in raw.get("_old_archive_ids", []) or []:
            match = re.fullmatch(r"bilibili (\d+)_part1", str(key), re.IGNORECASE)
            if match:
                aid = match[1]
                break
    if aid:
        ensure(re.fullmatch(r"[1-9][0-9]*", str(aid)), "无效 AV 号")
        data["aid"] = str(aid)
    return data


def probe(file):
    ensure(file.is_file(), "未找到媒体文件 " + str(file))
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-of",
        "json",
        "-show_entries",
        "format=duration:stream=codec_type",
        str(file.resolve()),
    ]
    p = json.loads(subprocess.check_output(cmd))
    return float(p["format"]["duration"]), {i.get("codec_type") for i in p["streams"]}


def initialize(dst, source, video, audio=None):
    """Write paths, not copies of the private files. Never overwrite a candidate."""
    vd, streams = probe(video)
    ensure("video" in streams, "视频轨缺失")
    ad, audio_streams = probe(audio) if audio else (vd, streams)
    ensure("audio" in audio_streams, "没有音频轨，请指定 --audio")
    for length in [vd, ad]:
        ensure(
            abs(source["duration"] - length) <= 2.5,
            "媒体和元数据时长不一致，请核实原片与分 P",
        )
    dst.mkdir(parents=True, exist_ok=True)
    source.update(video=str(video.resolve()), audio=str((audio or video).resolve()))
    meta = dst / "source.json"
    if meta.exists():
        old = load(meta)
        for k in (
            "bvid",
            "title",
            "uid",
            "date",
            "duration",
            "category",
            "collaboration",
        ):
            ensure(
                old.get(k) == source.get(k),
                "已有工作目录的来源或类别不同，请另设 --work",
            )
        if old.get("aid") and source.get("aid") not in (None, old["aid"]):
            raise ValueError("AV 号不符")
        source["pin"] = old.get("pin", source["pin"])
        if old.get("aid"):
            source["aid"] = old["aid"]
    save(meta, source)
    if not (dst / "candidate.json").exists():
        draft = {
            k: source[k]
            for k in ("bvid", "title", "date", "duration", "category", "collaboration")
            if k in source
        }
        save(dst / "candidate.json", dict(draft, devices=[]))
    print(meta, source["title"], source["uid"], timestamp(source["duration"]))


@contextmanager
def rate_limit(work):
    """Serialize network operations and enforce a minimum interval in this workspace."""
    work.mkdir(parents=True, exist_ok=True)
    lock, history = work / ".request-lock", work / "requests.json"
    try:
        lock.mkdir()
    except FileExistsError:
        raise ValueError(
            "另一个任务正在请求 B 站，请先完成该请求。若曾中断，请先核实进程再清理锁。"
        )
    try:
        record = load(history) if history.exists() else {}
        wait = max(record.get("next", 0) - time.time(), 0)
        if wait:
            print("请求间隔，等待约", math.ceil(wait), "秒", flush=True)
            time.sleep(wait)
        start = time.time()
        save(history, {"next": start + 105})
        try:
            yield
        except BaseException:
            save(history, {"next": time.time() + 900})
            raise
        else:
            save(history, {"next": max(start + 105, time.time() + 48)})
    finally:
        lock.rmdir()


def fetch(args, dst, bv):
    import yt_dlp

    if (dst / "source.json").exists():
        old = load(dst / "source.json")
        ensure(
            old.get("bvid") == bv and old.get("category") == args.category,
            "已有来源与请求不同",
        )
        ensure(
            all(Path(old[k]).is_file() for k in ("video", "audio")),
            "缓存缺少媒体，请检查工作目录",
        )
        print("复用本机缓存", dst)
        return
    dst.mkdir(parents=True, exist_ok=True)
    ensure(
        not list(dst.glob("media.*")),
        "已有媒体文件，请核实后用 local 导入或更换 --work",
    )

    def allowed(info, *, incomplete=False):
        if incomplete:
            return
        manifest(info, bv, args.category, args.collaboration)
        return

    opts = {
        "outtmpl": str(dst.resolve() / "media.%(ext)s"),
        "noplaylist": True,
        "playlist_items": "1",
        "overwrites": False,
        "continuedl": False,
        "format": "bestvideo[height<=1080]+bestaudio/best[height<=1080]",
        "merge_output_format": "mkv",
        "match_filter": allowed,
        "socket_timeout": 35,
        "concurrent_fragment_downloads": 1,
        "retries": 0,
        "fragment_retries": 0,
        "extractor_retries": 0,
        "sleep_interval_requests": 1.5,
        "noprogress": True,
    }
    with rate_limit(args.work):
        with yt_dlp.YoutubeDL(opts) as downloader:
            raw = downloader.extract_info(url(bv), download=True)
        if raw and raw.get("_type") == "playlist":
            entries = list(raw.get("entries") or [])
            ensure(len(entries) == 1 and entries[0], "无法确认首 P")
            raw = entries[0]
        ensure(raw and raw.get("_type", "video") == "video", "未取得原片")
        source = manifest(raw, bv, args.category, args.collaboration)
        movies = [
            p
            for p in dst.glob("media.*")
            if p.suffix in (".mp4", ".mkv", ".flv", ".webm")
        ]
        ensure(len(movies) == 1, "无法确认已合并的音视频，请检查本机媒体文件")
        initialize(dst, source, movies[0])


def extract_pin(meta, envelope):
    """Check publisher and video. A viewer's pinned reply is never author evidence."""
    ensure(
        envelope.get("code") == 0 and isinstance(envelope.get("data"), dict),
        "置顶评论接口不可用，标记为未核实，禁止猜测",
    )
    data = envelope["data"]
    upper = data.get("upper") or {}
    ensure(str(upper.get("mid") or "") == meta["uid"], "置顶区与投稿者不符")
    entry = upper.get("top") or (data.get("top") or {}).get("upper")
    if not entry:
        ensure("top" in upper or "top" in data, "返回内容没有置顶区")
        return {"status": "none"}
    ensure(str(entry.get("oid")) == str(meta["aid"]), "评论对应视频不符")
    if str(entry.get("mid")) != UID:
        return {"status": "other"}
    rid = str(entry.get("rpid_str") or entry.get("rpid") or "")
    text = str((entry.get("content") or {}).get("message") or "").strip()
    ensure(re.fullmatch(r"[1-9][0-9]{0,23}", rid) and text, "无法核实评论 ID 或正文")
    return dict(status="author", uid=UID, rpid=rid, text=text)


def pin(args, dst):
    path = dst / "source.json"
    meta = load(path)
    ensure(
        meta.get("aid") and str(meta["aid"]).isdigit(),
        "缺少原片 aid，请在 B 站原片页人工核实并记录",
    )
    ensure(meta["bvid"] == dst.name, "工作目录与 BV 不一致")
    if args.response:
        meta["pin"] = extract_pin(meta, load(args.response))
    else:
        ensure(
            args.online,
            "联网查询需要显式 --online，或用 --response 导入该片的 B 站接口响应",
        )
        request = Request(
            "https://api.bilibili.com/x/v2/reply?pn=1&oid="
            + str(meta["aid"])
            + "&type=1&sort=2",
            headers={"Referer": url(meta["bvid"]), "User-Agent": "Mozilla/5.0"},
        )
        with rate_limit(args.work), urlopen(request, timeout=25) as res:
            ensure(urlparse(res.url).hostname == "api.bilibili.com", "地址异常")
            meta["pin"] = extract_pin(meta, json.load(res))
    save(path, meta)
    print("作者置顶状态", meta["pin"]["status"], "。仅保存作者本人发布的置顶正文。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=HOME)
    cmd = parser.add_subparsers(dest="act", required=True)
    for action in ["local", "download"]:
        c = cmd.add_parser(action)
        c.add_argument("bv", type=target)
        c.add_argument("--category", choices=KINDS, required=True)
        c.add_argument("--collaboration", nargs=3, metavar=("UID", "START", "END"))
        if action == "local":
            c.add_argument("--meta", type=Path, required=True)
            c.add_argument("--video", type=Path, required=True)
            c.add_argument("--audio", type=Path)
    c = cmd.add_parser("pin")
    c.add_argument("bv", type=target)
    group = c.add_mutually_exclusive_group(required=True)
    group.add_argument("--response", type=Path)
    group.add_argument("--online", action="store_true")
    args = parser.parse_args()
    dst = args.work / args.bv
    if args.act == "local":
        initialize(
            dst,
            manifest(load(args.meta), args.bv, args.category, args.collaboration),
            args.video,
            args.audio,
        )
    elif args.act == "download":
        fetch(args, dst, args.bv)
    else:
        pin(args, dst)


if __name__ == "__main__":
    try:
        main()
    except (
        ValueError,
        OSError,
        KeyError,
        subprocess.CalledProcessError,
        ImportError,
    ) as exc:
        sys.exit("未写入站点。" + str(exc))
