#!/usr/bin/env python3
"""Transcribe, search, extract source frames and listen to Bilibili measurements locally."""

from __future__ import annotations

import argparse
import math
import re
import subprocess
import sys
from pathlib import Path

from collect import HOME, ensure, load, save, seconds, target, timestamp, url
from readings import missing

CONTEXT = {
    "camera": "动态范围，宽容度，信噪比，读出时间，基准感光度，曝光指数，过热，噪声。",
    "lens": "画面中心，边缘，光圈，分辨率，色散，畸变，呼吸效应，焦距，像场，线对。",
    "light": "照度，调光，色温，光谱，显色指数，SSI，TLCI，勒克斯，瓦。",
    "phone": "超广角，主摄，长焦，影像，光圈，分辨率，信噪比，动态范围，显示屏。",
}
CORRECTION = r"[勘刊][误誤]|更正|訂正|订正|口[误誤]|[实實][际際][应應][为為]|修正|[图圖]已[更替][换換]|[图圖]素材已|[数數][据據]有[误誤]|[记記算打标標写寫说說][错錯]|[误誤]植|以(?:字幕|图表|圖表|画面|畫面)[为為][准準]|[纠糾]正|有[误誤]|[计計]算[错錯][误誤]"
DEFAULT = (
    CORRECTION
    + r"|实测|测下来|我们测|色温|照度|显色|分辨率|动态范围|信噪|宽容度|噪声|读出|毫秒|续航|充电|电量|拍了[一两二三四五六七八九十\d]+(?:百|千|张)|D[′’\x27]?uv|均匀度|[\d.]+\s*(?:nm|%|小时|mins?|fps)|畸变|拉回|[档檔]|色差|过热|ISO|SNR|MTF|CRI|SSI|lux|[0-9]\s*(?:[Ee][Vv]|ms|lx|[分秒度倍米瓦帧])"
)


def ffmpeg(path, at, *options, capture=False, duration=None):
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-hide_banner",
        "-v",
        "error",
        "-y",
        "-threads",
        "1",
        "-ss",
        str(at),
        *(["-t", str(duration)] if duration is not None else []),
        "-i",
        str(Path(path).resolve()),
        *map(str, options),
    ]
    return subprocess.run(
        cmd, stdout=subprocess.PIPE if capture else None, check=True
    ).stdout


def interval(source, a=None, b=None):
    segment = source.get("collaboration") or {}
    lo, hi = segment.get("start", 0), segment.get("end", source["duration"])
    a = lo if a is None else a
    b = hi if b is None else b
    ensure(lo <= a < b <= hi, "范围超出原片或家硕负责的测试片段")
    return a, b


def transcribe(args, dst, meta):
    import numpy as np
    from faster_whisper import WhisperModel

    a, b = interval(meta, args.start, args.end)
    stem = (
        "whisper"
        if (a, b) == interval(meta)
        else f"clip-{round(a * 1000)}-{round(b * 1000)}"
    )
    srt = dst / (stem + ".srt")
    info = dst / (stem + ".json")
    if srt.exists() or info.exists():
        ensure(info.exists() and srt.exists(), "识别结果不完整，请核对本机文件")
        old = load(info)
        ensure(
            old.get("bvid") == meta["bvid"]
            and old.get("model") == args.model
            and old.get("start") == a
            and old.get("end") == b,
            "已有另一版识别结果，换工作目录或先归档",
        )
        print("复用转写", srt)
        return
    samples = ffmpeg(
        meta["audio"],
        a,
        "-t",
        b - a,
        "-map",
        "0:a:0",
        "-vn",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-f",
        "s16le",
        "-",
        capture=True,
    )
    pcm = np.frombuffer(samples, dtype="<i2").astype("float32") / 32768
    model = WhisperModel(
        args.model,
        device=args.device,
        compute_type="float16" if args.device == "cuda" else "int8",
        cpu_threads=args.threads,
        local_files_only=args.offline,
    )
    gen, _ = model.transcribe(
        pcm,
        language="zh",
        beam_size=args.beam,
        temperature=0,
        initial_prompt="大家好，我是家硕。"
        + meta["title"]
        + "。"
        + CONTEXT[meta["category"]],
        condition_on_previous_text=False,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 750},
    )
    result = []
    tmp = srt.with_suffix(".srt.part")
    with tmp.open("w", encoding="utf-8") as out:
        for x in gen:
            lo, hi = round(max(a, a + x.start), 3), round(min(b, a + x.end), 3)
            body = x.text.strip()
            if hi <= lo or not body:
                continue
            result.append(
                {
                    "start": lo,
                    "end": hi,
                    "text": body,
                    "avg_logprob": round(x.avg_logprob, 4),
                }
            )
            print(
                len(result),
                timestamp(lo) + " --> " + timestamp(hi),
                body,
                "",
                sep="\n",
                file=out,
                flush=True,
            )
    ensure(result, "该时间段无可识别语音，请直接听音并检查画面")
    save(
        info,
        {
            "bvid": meta["bvid"],
            "model": args.model,
            "start": a,
            "end": b,
            "segments": result,
        },
    )
    tmp.replace(srt)
    print(srt, len(result), "条。机器识别仅用于定位，须回听并看图。")


def screen(args, dst, meta):
    from screen import run

    a, b = interval(meta, args.start, args.end)
    run(
        dst,
        meta,
        a,
        b,
        (a, b) == interval(meta),
        getattr(args, "line", None),
        getattr(args, "italic", False),
        getattr(args, "full", False),
    )


def candidates(dst, meta):
    candidate = load(dst / "candidate.json")
    ensure(candidate["bvid"] == meta["bvid"], "候选数据与原片不符")
    return [r for d in candidate["devices"] for r in d["measurements"]]


def find(args, dst, meta):
    a, b = interval(meta, args.start, args.end)
    file = dst / (args.track + ".json")
    ensure(file.resolve().parent == dst.resolve(), "请选择工作目录内的转写")
    sub = load(file)
    ensure(sub["bvid"] == meta["bvid"], "字幕与原片不符")
    query = re.compile(args.pattern, re.IGNORECASE)
    near = getattr(args, "uncovered", None)
    radius = getattr(args, "unmatched", None)
    check = near is not None or radius is not None
    rows = candidates(dst, meta) if check else []
    times = [r["at"] for r in rows]
    if radius is not None:
        ensure(0 <= radius <= 120, "数值比对半径应在 0 至 120 秒内")
    if near is not None:
        ensure(0 <= near <= 120, "跳过已登记片段的半径应在 0 至 120 秒内")
    # Full-frame OCR returns one box per line. Do not hide a corrected
    # number merely because the word 勘误 occupies a separate box.
    notices = (
        {x["start"] for x in sub["segments"] if re.search(CORRECTION, x["text"])}
        if sub.get("engine") == "rapidocr-1.4.4-full"
        else set()
    )
    for x in sub["segments"]:
        if x["end"] <= a or x["start"] >= b:
            continue
        correction = (
            x["start"] in notices or re.search(CORRECTION, x["text"]) is not None
        )
        if (
            near is not None
            and not correction
            and any(x["start"] - near <= t <= x["end"] + near for t in times)
        ):
            continue
        if radius is not None and not correction:
            if not missing(x, rows, radius):
                continue
            if args.pattern != DEFAULT and not query.search(x["text"]):
                continue
        elif not query.search(x["text"]) and not (check and correction):
            continue
        sec = math.floor(max(x["start"], a))
        print(
            timestamp(x["start"]),
            url(meta["bvid"]) + "?t=" + str(sec),
            x["text"],
            sep="\t",
        )


def frames(args, dst, meta):
    a, b = interval(meta)
    folder = dst / "frames"
    folder.mkdir(exist_ok=True)
    chosen = set()
    for at in args.times:
        ensure(a <= at < b, "时间码超出允许范围")
        for k in range(-args.around, args.around + 1):
            n = round(at + k * args.step, 3)
            if a <= n < b:
                chosen.add(n)
    for at in sorted(chosen):
        path = folder / f"{round(at * 1000):09d}.png"
        if not path.exists() or path.stat().st_size == 0:
            ffmpeg(
                meta["video"],
                at,
                "-map",
                "0:v:0",
                "-frames:v",
                "1",
                "-threads",
                "1",
                path,
            )
        ensure(
            path.exists() and path.stat().st_size > 0, "该时刻未解出画面，请检查前后帧"
        )
        print(path, timestamp(at), url(meta["bvid"]) + "?t=" + str(math.floor(at)))


def listen(args, dst, meta):
    a, b = interval(meta, args.start, args.end)
    folder = dst / "audio"
    folder.mkdir(exist_ok=True)
    out = folder / f"{round(a * 1000):09d}-{round(b * 1000):09d}.wav"
    ffmpeg(
        meta["audio"],
        a,
        "-t",
        b - a,
        "-map",
        "0:a:0",
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        out,
    )
    print(out, url(meta["bvid"]) + "?t=" + str(math.floor(a)))


def boards(args, dst, meta):
    """Compact review sheets. Boundaries are for navigation, not for publishing timestamps."""
    a, b = interval(meta, args.start, args.end)
    step = args.step
    ensure(1 <= step <= 60, "缩略图间隔需要 1 至 60 秒")
    folder = dst / f"overview-{round(a * 1000)}-{round(b * 1000)}-{step}s"
    folder.mkdir(exist_ok=True)
    # Each sheet contains up to 20 frames. Index file is independent of fonts or drawtext.
    fmt = f"fps=1/{step}:start_time=0:round=up,scale=360:-2,tile=4x5:padding=3:margin=3"
    ffmpeg(
        meta["video"],
        a,
        "-an",
        "-vf",
        fmt,
        "-threads",
        "1",
        "-q:v",
        "3",
        folder / "%04d.jpg",
        duration=b - a,
    )
    shots = sorted(folder.glob("*.jpg"))
    ensure(shots, "抽帧失败，请核对是否有可解码的图像")
    lines = ["图号\t行\t列\t大致位置\t原片"]
    for idx in range(math.ceil((b - a) / step)):
        n = a + idx * step
        lines.append(
            f"{1 + idx // 20:04d}.jpg\t{1 + idx % 20 // 4}\t{1 + idx % 4}\t{timestamp(n)}\t{url(meta['bvid'])}?t={int(n)}"
        )
    (folder / "index.tsv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(folder, len(shots), "张。逐格位置见 index.tsv，正式出处须再用 frames 核实。")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--work", type=Path, default=HOME)
    commands = p.add_subparsers(dest="action", required=True)
    for name in ("transcribe", "screen", "find", "frames", "listen", "boards"):
        c = commands.add_parser(name)
        c.add_argument("bv", type=target)
        if name == "frames":
            c.add_argument("times", type=seconds, nargs="+")
            c.add_argument("--around", type=int, choices=range(11), default=0)
            c.add_argument("--step", type=float, default=0.5)
        elif name == "listen":
            c.add_argument("start", type=seconds)
            c.add_argument("end", type=seconds)
        else:
            c.add_argument("--start", type=seconds)
            c.add_argument("--end", type=seconds)
        if name == "boards":
            c.add_argument("--step", type=int, default=10)
        if name == "screen":
            c.add_argument(
                "--full",
                action="store_true",
                help="每秒识别一次整个画面，含顶部、侧边和红字说明。耗时较长，建议限定时间段",
            )
            c.add_argument(
                "--line",
                type=float,
                metavar="RATIO",
                help="只识别一行白字，指定字幕中心距画面顶部的比例，例如 0.86",
            )
            c.add_argument(
                "--italic",
                action="store_true",
                help="配合 --line 校正窄体斜字，仅用于识别副本",
            )
        if name == "transcribe":
            c.add_argument("--model", default="small")
            c.add_argument("--offline", action="store_true")
            c.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
            c.add_argument("--threads", type=int, default=4)
            c.add_argument("--beam", type=int, default=3)
        if name == "find":
            c.add_argument("pattern", nargs="?", default=DEFAULT)
            c.add_argument("--track", default="whisper")
            filters = c.add_mutually_exclusive_group()
            filters.add_argument(
                "--uncovered",
                type=int,
                metavar="SECONDS",
                help="查找远离候选读数的片段，附近勘误也一并保留",
            )
            filters.add_argument(
                "--unmatched",
                type=int,
                metavar="SECONDS",
                help="按字段与原始数值排查连续测试中遗漏的项目，保留勘误",
            )
    args = p.parse_args()
    dst = args.work / args.bv
    meta = load(dst / "source.json")
    ensure(meta["bvid"] == args.bv, "当前工作目录与 BV 号不同")
    ensure(
        Path(meta["audio"]).is_file() and Path(meta["video"]).is_file(),
        "找不到本地媒体",
    )
    if args.action == "frames":
        ensure(0 < args.step <= 60, "相邻帧间隔应大于 0 且不超过 60 秒")
    if args.action == "transcribe":
        ensure(args.threads > 0 and args.beam > 0, "线程和 beam 必须为正数")
    actions = {
        "transcribe": transcribe,
        "screen": screen,
        "find": find,
        "frames": frames,
        "listen": listen,
        "boards": boards,
    }
    actions[args.action](args, dst, meta)


if __name__ == "__main__":
    try:
        main()
    except (
        ValueError,
        KeyError,
        OSError,
        ImportError,
        subprocess.CalledProcessError,
        re.error,
    ) as exc:
        sys.exit("无法处理。" + str(exc))
