"""Optional local OCR for white or amber subtitles and full-frame corrections.

A half-second scan estimates the time of a line. It is not an authoritative
timestamp or a chart reader. No recognized number is added to a candidate.
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path

from collect import ensure, load, save

WIDTH, HEIGHT = 1280, 104
LINE_WIDTH, LINE_HEIGHT = 1920, 80
STEP = 0.5
FULL_WIDTH, FULL_HEIGHT = 1280, 720
FULL_STEP = 1


def white(gray, cv, np):
    """Locate one centred line of bright text with consistent stroke heights."""
    mask = cv.inRange(gray, 225, 255)
    _, _, parts, _ = cv.connectedComponentsWithStats(mask)
    x, y, w, h, area = parts.T
    usable = parts[
        (h >= 9)
        & (h < 51)
        & (w >= 2)
        & (w <= 55)
        & (area >= 16)
        & (y > 2)
        & (y + h < HEIGHT - 2)
    ]
    if len(usable) < 2:
        return
    line_centres = usable[:, 1] + usable[:, 3] * 0.5
    hist = np.bincount(line_centres.astype(int), minlength=HEIGHT)
    centre = np.argmax(np.convolve(hist, np.ones(13), "same"))
    line = usable[np.abs(line_centres - centre) < 8]
    if len(line) < 2:
        return
    size = float(np.percentile(line[:, 3], 80))
    top = max(0, round(centre - 0.72 * size))
    bottom = min(HEIGHT, round(centre + 0.74 * size))
    runs = []
    for x, _, w, _, _ in line[np.argsort(line[:, 0])]:
        if not runs or x - runs[-1][1] > 2.7 * size:
            runs.append([int(x), int(x + w)])
        else:
            runs[-1][1] = max(runs[-1][1], int(x + w))
    left, right = min(
        runs, key=lambda t: abs(t[0] + t[1] - WIDTH) - 0.3 * (t[1] - t[0])
    )
    if abs(left + right - WIDTH) > WIDTH * 0.24 or right - left < 20:
        return
    left, right = (
        max(0, left - round(0.64 * size)),
        min(WIDTH, right + round(0.64 * size)),
    )
    letters = gray[top:bottom, left:right]
    if not letters.size or letters.mean() > 247:
        return
    return letters, mask, (left, top, right, bottom)


def amber(frame, cv, np):
    """Recover older amber subtitles from the red minus blue channel."""
    blue, _, red = cv.split(frame)
    chroma = cv.subtract(red, blue)
    mask = cv.inRange(frame, (0, 118, 154), (166, 246, 255)) & cv.inRange(
        chroma, 91, 255
    )
    mask[:36] = 0
    if cv.countNonZero(mask) < 100:
        return
    ys = np.flatnonzero((mask[:, 340:-340] > 0).sum(axis=1) >= 6)
    if len(ys) < 8:
        return
    centre = int(np.median(ys))
    top, bottom = max(7, centre - 25), min(HEIGHT, centre + 26)
    xs = np.flatnonzero((mask[top:bottom] > 0).sum(axis=0) >= 4)
    if not len(xs):
        return
    runs = np.split(xs, np.flatnonzero(np.diff(xs) > 69) + 1)
    run = min(runs, key=lambda r: abs(r[0] + r[-1] - WIDTH) - 0.45 * len(r))
    if abs(run[0] + run[-1] - WIDTH) > 256 or len(run) < 14:
        return
    left, right = max(0, int(run[0]) - 11), min(WIDTH, int(run[-1]) + 12)
    return (
        cv.multiply(chroma[top:bottom, left:right], 1.52),
        mask,
        (left, top, right, bottom),
    )


def narrow(gray, cv, np, italic):
    """Detect thin, grey or slanted strokes within a manually located white line."""
    if italic:
        # Rectify the glyphs in memory. Never change the original media.
        gray = cv.warpAffine(
            gray, np.float32([[1, 0.14, -5.6], [0, 1, 0]]), (LINE_WIDTH, LINE_HEIGHT)
        )
    kernel = cv.getStructuringElement(cv.MORPH_RECT, (12, 12))
    strokes = cv.morphologyEx(gray, cv.MORPH_TOPHAT, kernel)
    mask = cv.inRange(gray, 147, 255) & cv.inRange(strokes, 45, 255)
    mask[:8] = 0
    mask[-8:] = 0
    columns = cv.reduce(mask, 0, cv.REDUCE_SUM, dtype=cv.CV_32S)[0]
    xs = np.flatnonzero(columns >= 6 * 255)
    if len(xs) < 13:
        return
    runs = np.split(xs, np.flatnonzero(np.diff(xs) > 66) + 1)
    line = min(runs, key=lambda r: abs(r[0] + r[-1] - LINE_WIDTH) - 0.60 * len(r))
    if abs(line[0] + line[-1] - LINE_WIDTH) > 370 or len(line) < 12:
        return
    left, right = max(0, int(line[0]) - 16), min(LINE_WIDTH, int(line[-1]) + 17)
    if right - left < 57:
        return
    text = gray[:, left:right]
    if italic:
        text = cv.resize(
            text,
            (int(text.shape[1] * 1.26), LINE_HEIGHT),
            interpolation=cv.INTER_LINEAR,
        )
    return text, mask, (left, 0, right, LINE_HEIGHT)


def strips(video, a, b, line=None):
    """Stream cropped frames. Do not save the movie or the frame sequence again."""
    size = WIDTH * HEIGHT * 3
    filters = f"fps=2,crop=iw:ih*0.145:0:ih-oh,scale={WIDTH}:{HEIGHT}:flags=fast_bilinear,format=bgr24"
    if line is not None:
        size = LINE_WIDTH * LINE_HEIGHT
        filters = (
            f"fps=2,crop=iw:min(iw/24\\,ih*0.08):0:ih*{line}-oh/2:exact=1,"
            f"scale={LINE_WIDTH}:{LINE_HEIGHT}:flags=bilinear,format=gray"
        )
    yield from stream(video, a, b, filters, size, STEP)


def stream(video, a, b, filters, size, step):
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-hide_banner",
        "-v",
        "error",
        "-filter_threads",
        "1",
        "-threads",
        "2",
        "-ss",
        str(a),
        "-t",
        str(b - a),
        "-i",
        str(Path(video).resolve()),
        "-map",
        "0:v:0",
        "-an",
        "-vf",
        filters,
        "-c:v",
        "rawvideo",
        "-threads",
        "1",
        "-f",
        "rawvideo",
        "-",
    ]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as process:
        try:
            n = 0
            while raw := process.stdout.read(size):
                ensure(len(raw) == size, "字幕画面读取不完整")
                start = a + n * step
                if start < b:
                    yield start, min(start + step, b), raw
                n += 1
            ensure(process.wait() == 0 and n > 0, "请确认有可解码的画面或延长时间窗口")
        finally:
            if process.poll() is None:
                process.terminate()


def segments(chunks, reader, cv, np, line=None, italic=False):
    """Buffer only small groups of distinct subtitle crops before recognition."""
    pending = []
    output = []
    prev = None

    def flush():
        if not pending:
            return
        labels, _ = reader([img for _, _, img in pending])
        for (start, end, _), (txt, score, *_) in zip(pending, labels, strict=True):
            if not txt.strip() or not math.isfinite(score) or score < 0.57:
                continue
            output.append(
                {
                    "start": round(start, 3),
                    "end": round(end, 3),
                    "text": txt.strip(),
                    "confidence": round(float(score), 3),
                }
            )
        pending.clear()

    for a, b, data in chunks:
        if line is not None:
            img = np.frombuffer(data, dtype=np.uint8).reshape(LINE_HEIGHT, LINE_WIDTH)
            result = narrow(img, cv, np, italic)
        else:
            img = np.frombuffer(data, dtype=np.uint8).reshape(HEIGHT, WIDTH, 3)
            result = amber(img, cv, np) or white(
                cv.cvtColor(img, cv.COLOR_BGR2GRAY), cv, np
            )
        if not result:
            prev = None
            continue
        crop, mask, rect = result
        x, y, x2, y2 = rect
        signature = cv.resize(
            mask, (mask.shape[1] // 4, mask.shape[0] // 2), interpolation=cv.INTER_AREA
        )
        if prev is not None and abs(prev[1] - (x2 - x)) < 24 and abs(prev[2] - y) < 10:
            part = np.s_[y // 2 : y2 // 2, x // 4 : x2 // 4]
            if cv.absdiff(prev[0][part], signature[part]).mean() < 17:
                pending[-1][1] = b
                continue
        if len(pending) >= 32:
            flush()
        pending.append([a, b, cv.cvtColor(crop, cv.COLOR_GRAY2BGR)])
        prev = signature, x2 - x, y
    flush()
    return output


def scan(video, a, b, line=None, italic=False):
    import cv2
    import numpy as np
    import rapidocr_onnxruntime as runtime
    from rapidocr_onnxruntime.ch_ppocr_rec.text_recognize import TextRecognizer
    from rapidocr_onnxruntime.utils import read_yaml

    cv2.setNumThreads(1)
    folder = Path(runtime.__file__).resolve().parent
    config = read_yaml(str(folder / "config.yaml"))["Rec"]
    config.update(
        model_path=str(folder / config["model_path"]),
        intra_op_num_threads=1,
        inter_op_num_threads=1,
        rec_batch_num=4,
    )
    return segments(
        strips(video, a, b, line), TextRecognizer(config), cv2, np, line, italic
    )


def full_segments(frames, reader, np):
    """One OCR row per text box, retaining its location in the letterboxed preview."""
    rows = []
    for start, end, raw in frames:
        img = np.frombuffer(raw, dtype=np.uint8).reshape(FULL_HEIGHT, FULL_WIDTH, 3)
        lines, _ = reader(img)
        for polygon, text, confidence in lines or []:
            if not text.strip():
                continue
            x, y = zip(*polygon)
            rows.append(
                {
                    "start": start,
                    "end": end,
                    "text": text.strip(),
                    "box": [round(float(p)) for p in (min(x), min(y), max(x), max(y))],
                    "score": round(float(confidence), 4),
                }
            )
    return rows


def scan_full(video, a, b):
    import cv2
    import numpy as np
    from rapidocr_onnxruntime import RapidOCR

    cv2.setNumThreads(1)
    reader = RapidOCR(
        intra_op_num_threads=1,
        inter_op_num_threads=1,
        use_cls=False,
        det_limit_side_len=640,
        det_limit_type="min",
    )
    filters = (
        f"fps=1:round=up,scale={FULL_WIDTH}:{FULL_HEIGHT}:force_original_aspect_ratio=decrease,"
        f"pad={FULL_WIDTH}:{FULL_HEIGHT}:(ow-iw)/2:(oh-ih)/2,format=bgr24"
    )
    size = FULL_WIDTH * FULL_HEIGHT * 3
    return full_segments(stream(video, a, b, filters, size, FULL_STEP), reader, np)


def run(dst, meta, a, b, whole, line=None, italic=False, full=False):
    ensure(
        not full or (line is None and not italic), "--full 与 --line、--italic 不能合用"
    )
    ensure(line is not None or not italic, "--italic 需要指定 --line")
    stem = "screen-full" if full else "screen"
    if line is not None:
        ensure(
            math.isfinite(line) and 0.04 <= line <= 0.96 and round(line, 3) == line,
            "字幕中心比例应在 0.04 至 0.96 以内，最多三位小数",
        )
        stem += f"-line{round(line * 1000)}" + ("-italic" if italic else "")
    if not whole:
        stem += f"-{round(a * 1000)}-{round(b * 1000)}"
    file = dst / (stem + ".json")
    settings = {
        "bvid": meta["bvid"],
        "start": a,
        "end": b,
        "step": STEP,
        "engine": "rapidocr-1.4.4-subtitles",
    }
    if full:
        settings.update(
            engine="rapidocr-1.4.4-full",
            step=FULL_STEP,
            canvas=[FULL_WIDTH, FULL_HEIGHT],
        )
    if line is not None:
        settings.update(line=line, italic=italic)
    if file.exists():
        old = load(file)
        ensure(
            all(old.get(k) == v for k, v in settings.items())
            and isinstance(old.get("segments"), list),
            "已有不同版本的画面识别，换工作目录或先归档",
        )
        print("复用画面索引", file)
        return
    if full:
        rows = scan_full(meta["video"], a, b)
    elif line is not None:
        rows = scan(meta["video"], a, b, line, italic)
    else:
        rows = scan(meta["video"], a, b)
    save(file, dict(**settings, segments=rows))
    print(file, len(rows), "条，仅作定位，须查原帧。")
    if not rows:
        print("未识别出文字。仍须检查画面、图表与勘误。")
