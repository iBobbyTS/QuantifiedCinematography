"""Flag possible omissions in short sequences of related tests, without editing the data."""

from __future__ import annotations

import re
import unicodedata
from decimal import Decimal


# Only look for numbers with an explicit unit or field name. Never interpret
# settings (4K, SNR thresholds, ISO, f-numbers) as results in their own right.
NUMBER = r"(?P<number>[+-]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]+)?)"
BEFORE = r"(?<![0-9.+/\-])(?<![0-9],)"
AFTER = r"(?![0-9]|\.[0-9])"
JOIN = r"\s*(?:(?:[=：:]|为|是|在|达到|等于|拿到|拿到了|结果为)\s*)?"
LW = "mtf50 mtf20res local50 local50p center edge rescenter resedge extreme localred localgreen localblue hresapprox hresfloor"
PCT = "sat asymx asymy undersharp smia caarea sharp over under cadist cacrosspct carg cabg displayrec chargelevel"
LUX = "bare reflector lux dimlux bounce"
EV = (
    "pullplus pullminus underlow underhigh pullclean pullloss clipplus pullfail "
    "pullshown shadowtint shadowgrain shadowchroma shadowfixed shadowgreen rednoise "
    "recovercolor texturegap chromasevere highlightmin highlightmax highlight"
)
STOPS = (
    "snr1 snr2 slope drhigh drmedhigh "
    "highlightloss shadowgain eilift wavecount wavelow wavehigh latitude latitudelow latitudehigh"
)


def field(name):
    return name + JOIN + NUMBER + AFTER


def unit(name):
    # In "10.6 和 18.2 lux" the first value has no unit of its own.
    # Exclude the comma to avoid splitting a thousands separator.
    plain = NUMBER.replace("(?P<number>", "(?:")
    series = plain + r"(?:\s*(?:[、与和及至到~～]|或者是?)\s*" + plain + r")*"
    return BEFORE + "(?P<series>" + series + r")\s*(?:" + name + r")(?![a-z])"


THIRDS = re.compile(
    r"(?<![\d./])(?P<sign>[+-]?)\s*(?:(?P<whole>\d+)(?:\s*又\s*|\s+))?"
    r"(?P<part>[12])\s*/\s*3(?=\s*(?:EV(?![a-z])|档|[、与和及至到~～]|或者))",
    re.I,
)


def third(match):
    numerator = int(match["whole"] or 0) * 3 + int(match["part"])
    # Match the exact number used by JSON/JavaScript, without rounding other decimals.
    return ("-" if match["sign"] == "-" else "") + str(numerator / 3)


RULES = [
    (re.compile(pattern, re.IGNORECASE), tuple(keys.split()))
    for pattern, keys in [
        (field(r"SNR\s*(?:[=:]|等于)?\s*1"), "snr1"),
        (field(r"SNR\s*(?:[=:]|等于)?\s*2"), "snr2"),
        (field(r"Slope(?:[- ]?base[d]?)?(?:\s*DR)?"), "slope"),
        (field(r"(?<![a-z-])High\s*[:=]"), "drhigh"),
        (field(r"(?:M-H|Med-High)\s*[:=]"), "drmedhigh"),
        (unit(r"毫秒|ms"), "readout"),
        (unit(r"EV"), EV),
        (unit(r"档(?!位)"), STOPS + " " + EV),
        (unit(r"lx|lux|勒克斯"), LUX),
        (unit(r"nm|纳米"), "wave waveapprox"),
        (unit(r"LW\s*/\s*PH|线宽/图高"), LW),
        (unit(r"%"), PCT),
        (field(r"(?:Δ|D)[′’']?uv"), "duv"),
        (field("TLCI"), "tlci"),
        (field("SSI"), "ssi"),
        (field(r"(?<![a-z])(?:CRI\s*)?Ra"), "ra"),
        (field(r"显色指数"), "ra"),
        (field(r"(?:实测色温|测得色温|实际色温|CCT)"), "cct lensct screencct"),
        (field(r"SMIA(?:\s*(?:TV|distortion|畸变))*"), "smia"),
        (field(r"(?:斜率法|斜率法动态范围)"), "slope"),
    ]
]


def readings(text):
    text = text.replace("⅓", " 1/3").replace("⅔", " 2/3")
    body = unicodedata.normalize("NFKC", text).replace("−", "-").replace("⁄", "/")
    body = THIRDS.sub(third, body)
    # OCR sometimes fuses MTF50 to the result. Split the label only
    # before an explicit LW/PH unit and at least three digits.
    body = re.sub(
        r"(MTF(?:50|20))(?=\d{3,5}(?:\.\d+)?\s*LW\s*/\s*PH)",
        r"\1 ",
        body,
        flags=re.IGNORECASE,
    )
    for pattern, keys in RULES:
        for match in pattern.finditer(body):
            if "series" in match.groupdict():
                for part in re.finditer(NUMBER, match["series"]):
                    value = Decimal(part["number"].replace(",", ""))
                    if keys[0] == "snr1" and abs(value) > 36:
                        continue
                    yield keys, value
                continue
            number = Decimal(match["number"].replace(",", ""))
            # Joined OCR like "SNR=114.5" is common. A lone "SNR=1"
            # does not qualify. Avoid interpreting a threshold like 1.5.
            if keys[0] in ("snr1", "snr2") and not 0 < number <= 36:
                continue
            yield keys, number


def matches(row, keys, number):
    values = row.get("values", {})
    if any(
        key in values and values[key] is not None and Decimal(str(values[key])) == number
        for key in keys
    ):
        return True
    if row.get("roi") and (
        (keys == tuple(LW.split()) and row.get("roiUnit", "LW/PH") == "LW/PH")
        or (keys == tuple(PCT.split()) and row.get("roiUnit") == "%Ctr-Cor")
    ):
        return any(
            value is not None and Decimal(str(value)) == number for value in row["roi"]
        )
    return False


def missing(segment, rows, radius):
    found = list(readings(segment["text"]))
    if not found:
        return False
    close = [
        row
        for row in rows
        if segment["start"] - radius <= row["at"] <= segment["end"] + radius
    ]
    return any(
        not any(matches(row, keys, number) for row in close) for keys, number in found
    )
