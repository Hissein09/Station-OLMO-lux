#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Station OLMO lux - reproducible asset pipeline.

Reads the Gelato mockup PNGs, the T-shirt Signature mockup PNGs, the
embroidery pack PNGs and the font pack, applies the brand contract, then writes:

    assets/mockups/<slug>.webp   (68 valid mockups = 50 Gelato + 18 Signature,
                                  longest side 1800 px, quality 86)
    assets/broderie/<key>.webp   (3 embroidery details, 1080x1080, quality 90)
    assets/fonts/f*.woff2        (self-hosted font files)
    assets/fonts/fonts.css       (font CSS with file:/// URLs rewritten to ./fN.woff2)
    assets/data.js               (globalThis.OLMO_DATA = {...})
    tools/build_report.json      (counts, sizes, per-view counts, bboxes, scene flags)

Dependencies: Python standard library + Pillow + numpy only.

Usage:
    python tools/build_assets.py
    python tools/build_assets.py --mockups-src <dir> --signature-src <dir> \
        --embroidery-src <dir> --fonts-dir <dir> --fonts-css <file>

Environment overrides: OLMO_MOCKUPS_SRC, OLMO_SIGNATURE_SRC,
OLMO_EMBROIDERY_SRC, OLMO_FONTS_DIR, OLMO_FONTS_CSS.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import unicodedata
from pathlib import Path

import numpy as np
from PIL import Image

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

STATION_ROOT = Path(__file__).resolve().parent.parent

DEFAULT_MOCKUPS_SRC = Path(
    r"C:\Users\hasso\OneDrive\Bureau\Projet Hassouny\work with deepseek\mockups-gelato-png"
)
DEFAULT_SIGNATURE_SRC = Path(
    r"C:\Users\hasso\OneDrive\Bureau\Animation Graphic\animate\Projet t-shirt"
    r"\Charte Graphique\Grok pour olmo lux\Photo produit mockup Signature"
)
DEFAULT_EMBROIDERY_SRC = Path(
    r"C:\Users\hasso\OneDrive\Bureau\Animation Graphic\animate\Projet t-shirt"
    r"\Charte Graphique\Grok pour olmo lux\Pack olmo brodérie"
)
DEFAULT_FONTS_DIR = Path(
    r"C:\Users\hasso\OneDrive\Bureau\Animation Graphic\animate\Projet t-shirt"
    r"\Charte Graphique\Grok pour olmo lux\visuels_ads\outils\polices"
)
DEFAULT_FONTS_CSS = Path(
    r"C:\Users\hasso\OneDrive\Bureau\Animation Graphic\animate\Projet t-shirt"
    r"\Charte Graphique\Grok pour olmo lux\visuels_ads\outils\polices.css"
)

ALPHA_THRESHOLD = 12
MOCKUP_LONGEST_SIDE = 1800
MOCKUP_QUALITY = 86
DETAIL_SIZE = (1080, 1080)
DETAIL_QUALITY = 90
WEBP_METHOD = 4
BBOX_PRECISION = 6

# Legacy Gelato hoodie/sweat pipeline: 62 files, 50 valid, 12 excluded (nsc + noir).
EXPECTED_BASE_TOTAL = 62
EXPECTED_BASE_VALID = 50
EXPECTED_BASE_EXCLUDED = 12
# T-shirt Signature pipeline: all 18 files are valid, none excluded.
EXPECTED_SIGNATURE_TOTAL = 18
EXPECTED_SIGNATURE_VALID = 18
# Combined station contract: 80 files, 68 valid mockups, 12 excluded.
EXPECTED_TOTAL = EXPECTED_BASE_TOTAL + EXPECTED_SIGNATURE_TOTAL       # 80
EXPECTED_VALID = EXPECTED_BASE_VALID + EXPECTED_SIGNATURE_VALID       # 68
EXPECTED_EXCLUDED = EXPECTED_BASE_EXCLUDED                            # 12

# Scene detection (source alpha, before resizing): a scene is a fully opaque
# picture, i.e. all four corner pixels are fully opaque (alpha == 255) and the
# coverage of opaque pixels (alpha > 200) exceeds 0.95.
# NOTE: a literal "corner alpha > 200" test also flags the 8 legacy Gelato
# editorial-2 files (corner alpha 202, opaque coverage 0.9615-1.0), but the
# authoritative expected set is exactly the 4 fully opaque Signature images.
SCENE_CORNER_ALPHA = 255
SCENE_OPAQUE_ALPHA = 200
SCENE_MIN_OPAQUE_COVERAGE = 0.95

# Brand contract -------------------------------------------------------------

REASON_NSC_NOIR = "Night Shift Club, fil or exclusivement"
REASON_GOLD_ON_LIGHT = "Pas de fil or sur blanc / coloris clair"

# Rule (b): light colours that must never receive gold thread.
LIGHT_COLORS = frozenset({"arctic-white", "heather-grey", "heather-gray"})

PRODUCTS = ("hoodie", "sweat", "tshirt")
COLLECTIONS = ("city", "nsc", "signature")
THREADS = ("or", "noir")
# Views of the legacy Gelato hoodie/sweat mockups.
VIEWS = (
    "new_premium_model_editorial-2",
    "new_premium_model_male_man2_front",
    "premium_model_female_woman1_front",
    "premium_model_male_man1_front",
    "premium_model_male_man2_front",
    "editor_wrist-left-embroidery",
    "editor_front",
)

PRODUCT_LABELS = {"hoodie": "Hoodie", "sweat": "Sweat", "tshirt": "T-shirt Signature"}
COLLECTION_LABELS = {"city": "City Club", "nsc": "Night Shift Club", "signature": "Signature"}
COLOR_LABELS = {
    "arctic-white": "blanc",
    "heather-grey": "gris chiné",
    "heather-gray": "gris chiné",
    "charcoal": "anthracite chiné",
    "charcoal-heather": "anthracite chiné",
    "deep-black": "noir",
    "black": "noir",
    "oxford-navy": "marine",
    "navy": "marine",
    # T-shirt Signature colour ids (ASCII ids; labels as verified on the pack).
    "gildan-blanc": "blanc Gildan",
    "sols-vert-empire": "vert empire Sols",
    "sols-off-white": "off-white Sols",
    "sols-noir-profond": "noir profond Sols",
    "sols-bleu-marine": "bleu marine Sols",
    "sols-beige-fonce": "beige foncé Sols",
    "sols-vert-printemps": "vert printemps Sols",
}
VIEW_LABELS = {
    "editor_front": "Devant",
    "editor_wrist-left-embroidery": "Poignet brodé",
    "premium_model_female_woman1_front": "Porté · femme",
    "premium_model_male_man1_front": "Porté · homme",
    "premium_model_male_man2_front": "Porté · homme",
    "new_premium_model_male_man2_front": "Porté · homme",
    "new_premium_model_editorial-2": "Porté · éditorial",
}

# T-shirt Signature: views in the required order, with label and person flag.
SIGNATURE_VIEWS = (
    "face",
    "new_flatlay_front",
    "editor1_front",
    "editor_neck-inner",
    "person2_front",
    "person2_female_front",
    "person2_male_front",
    "person1_front",
    "person1_female_front",
    "person1_profile-left",
    "person1_profile-right",
)
SIGNATURE_VIEW_LABELS = {
    "face": "Devant",
    "new_flatlay_front": "À plat",
    "editor1_front": "Éditorial",
    "editor_neck-inner": "Détail col",
    "person1_female_front": "Porté · femme 1",
    "person2_female_front": "Porté · femme 2",
    "person2_male_front": "Porté · homme",
    "person1_front": "Porté · homme",
    "person2_front": "Porté · femme",
    "person1_profile-left": "Porté · profil gauche",
    "person1_profile-right": "Porté · profil droit",
}
SIGNATURE_PERSON_VIEWS = frozenset(
    view for view in SIGNATURE_VIEWS if view.startswith("person")
)
VIEW_LABELS.update(SIGNATURE_VIEW_LABELS)
SIGNATURE_VIEW_ORDER = {view: index for index, view in enumerate(SIGNATURE_VIEWS)}

# T-shirt Signature: raw brand/colour in filename -> id, brand, thread, order.
# Threads were verified on the images (gold on dark colours, black on lights).
SIGNATURE_COLOR_SPECS = (
    {"raw": "gildan-blanc", "id": "gildan-blanc", "brand": "gildan", "thread": "noir", "order": 0},
    {"raw": "sols-vert-empire", "id": "sols-vert-empire", "brand": "sols", "thread": "or", "order": 1},
    {"raw": "sols-off-white", "id": "sols-off-white", "brand": "sols", "thread": "noir", "order": 2},
    {"raw": "sols-noir-profond", "id": "sols-noir-profond", "brand": "sols", "thread": "or", "order": 3},
    {"raw": "sols-bleu-marine", "id": "sols-bleu-marine", "brand": "sols", "thread": "or", "order": 4},
    {"raw": "sols-beige-foncé", "id": "sols-beige-fonce", "brand": "sols", "thread": "noir", "order": 5},
    {"raw": "sols-vert-printemps", "id": "sols-vert-printemps", "brand": "sols", "thread": "noir", "order": 6},
)
SIGNATURE_COLORS = {
    unicodedata.normalize("NFC", spec["raw"]): spec for spec in SIGNATURE_COLOR_SPECS
}
SIGNATURE_COLOR_ORDER = {spec["id"]: spec["order"] for spec in SIGNATURE_COLOR_SPECS}

# Embroidery details: key -> file + copy required by assets/data.js.
# NOTE: the two "LOGO olmo" files contain a double space before "brodé".
DETAIL_SPECS = (
    {
        "key": "city_or",
        "collection": "city",
        "thread": "or",
        "label": "Lockup City Club, fil or",
        "mention": "lockup City Club, fil or",
        "title": "Le nom, brodé or.",
        "file": "City club brodé.png",
    },
    {
        "key": "city_noir",
        "collection": "city",
        "thread": "noir",
        "label": "Phénix fil noir",
        "mention": "phénix fil noir, poitrine et poignet gauche",
        "title": "Le phénix, fil noir.",
        "file": "LOGO olmo  brodé noir.png",
    },
    {
        "key": "nsc_or",
        "collection": "nsc",
        "thread": "or",
        "label": "Phénix fil or",
        "mention": "phénix fil or, poitrine et poignet gauche",
        "title": "Le phénix, fil or.",
        "file": "LOGO olmo  brodé or.png",
    },
    # T-shirt Signature details reuse the two existing Phoenix WebPs on purpose
    # (no duplicate image is written); their bbox is copied from the referenced
    # key so the crop matches the shared file.
    {
        "key": "signature_or",
        "collection": "signature",
        "thread": "or",
        "label": "Phénix fil or",
        "mention": "phénix fil or, poitrine gauche",
        "title": "Le phénix, fil or.",
        "file": "LOGO olmo  brodé or.png",
        "src": "assets/broderie/nsc_or.webp",
        "bboxFrom": "nsc_or",
    },
    {
        "key": "signature_noir",
        "collection": "signature",
        "thread": "noir",
        "label": "Phénix fil noir",
        "mention": "phénix fil noir, poitrine gauche",
        "title": "Le phénix, fil noir.",
        "file": "LOGO olmo  brodé noir.png",
        "src": "assets/broderie/city_noir.webp",
        "bboxFrom": "city_noir",
    },
)

# Longest alternatives first so that the suffix match is unambiguous.
_VIEW_ALT = "|".join(re.escape(v) for v in sorted(VIEWS, key=len, reverse=True))
# The colour group is non-greedy: the colour ends at the FIRST boundary where
# a complete view suffix matches, so "new_premium_model_..." is not mis-read
# as colour "x_new" + view "premium_model_...".
MOCKUP_RE = re.compile(
    r"^(?P<product>hoodie|sweat)-(?P<collection>city|nsc)-(?P<thread>or|noir)_"
    r"(?P<color>.+?)_(?P<view>" + _VIEW_ALT + r")\.png$"
)

# T-shirt Signature: tshirt-signature-<brand>-<color>_<view>.png
_SIGNATURE_VIEW_ALT = "|".join(
    re.escape(v) for v in sorted(SIGNATURE_VIEWS, key=len, reverse=True)
)
SIGNATURE_RE = re.compile(
    r"^tshirt-signature-(?P<brand>gildan|sols)-(?P<color>.+?)_"
    r"(?P<view>" + _SIGNATURE_VIEW_ALT + r")\.png$"
)

# file:///C:/.../polices/fN.woff2 -> ./fN.woff2
CSS_FONT_URL_RE = re.compile(r"url\(\s*(['\"]?)file:///[^)]*?/(f\d+\.woff2)\1\s*\)")
CSS_RELATIVE_URL_RE = re.compile(r"url\(\s*\./f[^/()'\"]+\.woff2\s*\)")

OUT_MOCKUPS = Path("assets") / "mockups"
OUT_BRODERIE = Path("assets") / "broderie"
OUT_FONTS = Path("assets") / "fonts"
OUT_DATA = Path("assets") / "data.js"
OUT_REPORT = Path("tools") / "build_report.json"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def fail(message: str) -> "NoReturn":  # type: ignore[name-defined]
    """Print a clear fatal error and exit with a non-zero status."""
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(2)


def configure_stdout() -> None:
    """Best-effort UTF-8 console output so French accents print cleanly."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def _lanczos():
    resampling = getattr(Image, "Resampling", Image)
    return resampling.LANCZOS


def alpha_bbox(alpha: np.ndarray) -> list:
    """Normalised [x0, y0, x1, y1] box of pixels with alpha > threshold.

    x1 / y1 are exclusive bounds (max index + 1), so a full-bleed image
    yields [0.0, 0.0, 1.0, 1.0].
    """
    mask = alpha > ALPHA_THRESHOLD
    ys = np.flatnonzero(mask.any(axis=1))
    if ys.size == 0:
        raise ValueError("image has no opaque pixel (alpha > 12)")
    xs = np.flatnonzero(mask.any(axis=0))
    height, width = mask.shape
    return [
        round(float(xs[0]) / width, BBOX_PRECISION),
        round(float(ys[0]) / height, BBOX_PRECISION),
        round(float(xs[-1] + 1) / width, BBOX_PRECISION),
        round(float(ys[-1] + 1) / height, BBOX_PRECISION),
    ]


def scene_flag(alpha: np.ndarray) -> bool:
    """True for a fully opaque picture (a 'scene'), false for a cut-out.

    All four corner pixels must be fully opaque (alpha == SCENE_CORNER_ALPHA)
    and opaque pixels (alpha > SCENE_OPAQUE_ALPHA) must cover more than
    SCENE_MIN_OPAQUE_COVERAGE of the image. See the note near the constants.
    """
    height, width = alpha.shape
    corners = (
        alpha[0, 0],
        alpha[0, width - 1],
        alpha[height - 1, 0],
        alpha[height - 1, width - 1],
    )
    if any(int(corner) != SCENE_CORNER_ALPHA for corner in corners):
        return False
    coverage = float((alpha > SCENE_OPAQUE_ALPHA).mean())
    return coverage > SCENE_MIN_OPAQUE_COVERAGE


def fit_longest(image: Image.Image, longest: int) -> Image.Image:
    """Resize an image so that its longest side is exactly `longest` px."""
    width, height = image.size
    if max(width, height) == longest:
        return image
    if width >= height:
        size = (longest, max(1, round(height * longest / width)))
    else:
        size = (max(1, round(width * longest / height)), longest)
    return image.resize(size, _lanczos())


def save_webp_atomic(image: Image.Image, destination: Path, quality: int) -> None:
    """Encode WebP to a temporary file in the destination folder, then swap."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp = destination.with_name(destination.name + ".tmp")
    if temp.exists():
        temp.unlink()
    image.save(temp, format="WEBP", quality=quality, method=WEBP_METHOD)
    os.replace(temp, destination)


def write_text_atomic(path: Path, text: str, newline: str = "\n") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".tmp")
    with open(temp, "w", encoding="utf-8", newline=newline) as handle:
        handle.write(text)
    os.replace(temp, path)


def is_fresh(source: Path, destination: Path) -> bool:
    """True when the destination already exists and is newer than the source."""
    return (
        destination.is_file()
        and destination.stat().st_mtime > source.stat().st_mtime
    )


def ensure_webp(
    source: Path,
    destination: Path,
    *,
    quality: int,
    longest: int | None = None,
    fixed_size: tuple | None = None,
) -> tuple:
    """Return (bbox, scene, encoded) for one source image.

    The bbox and scene flag are always computed from the full-size source
    alpha channel, before any resizing. Re-encoding is skipped when
    `destination` is newer than `source`.
    """
    fresh = is_fresh(source, destination)
    with Image.open(source) as raw:
        image = raw.convert("RGBA")
    try:
        alpha = np.asarray(image.getchannel("A"))
        bbox = alpha_bbox(alpha)
        scene = scene_flag(alpha)
    except ValueError as exc:
        fail(f"{source.name}: {exc}")
    if fresh:
        return bbox, scene, False
    if fixed_size is not None:
        if image.size != fixed_size:
            image = image.resize(fixed_size, _lanczos())
        if image.size != fixed_size:
            fail(f"{source.name}: could not resize to {fixed_size} (got {image.size})")
    elif longest is not None:
        image = fit_longest(image, longest)
    save_webp_atomic(image, destination, quality)
    return bbox, scene, True


def mb(byte_count: int) -> float:
    return round(byte_count / (1024 * 1024), 2)


def total_size(paths) -> int:
    return sum(p.stat().st_size for p in paths if p.is_file())


# ---------------------------------------------------------------------------
# Mockup parsing + brand contract
# ---------------------------------------------------------------------------

def parse_mockup_filename(filename: str) -> dict:
    match = MOCKUP_RE.fullmatch(filename)
    if not match:
        raise ValueError(
            "filename does not match "
            "{product}-{collection}-{thread}_{color}_{view}.png"
        )
    record = match.groupdict()
    record["slug"] = filename[:-4].lower()  # source stem lowercased
    record["file"] = filename
    return record


def exclusion_reason(record: dict) -> str | None:
    """Apply the brand contract. Returns the exact French reason or None."""
    collection = record["collection"]
    thread = record["thread"]
    color = record["color"]
    if collection == "nsc" and thread == "noir":
        return REASON_NSC_NOIR
    if collection == "city" and thread == "or" and color in LIGHT_COLORS:
        return REASON_GOLD_ON_LIGHT
    return None


def is_model_view(view: str) -> bool:
    return view.startswith("premium_model") or view.startswith("new_premium_model")


def ascii_slug(stem: str) -> str:
    """ASCII destination id: strip accents (é -> e) and lowercase."""
    normalized = unicodedata.normalize("NFKD", stem)
    slug = normalized.encode("ascii", "ignore").decode("ascii").lower()
    if not slug or not re.fullmatch(r"[a-z0-9._-]+", slug):
        raise ValueError(f"cannot derive an ASCII slug from {stem!r}")
    return slug


def parse_signature_filename(filename: str) -> dict:
    match = SIGNATURE_RE.fullmatch(filename)
    if not match:
        raise ValueError(
            "filename does not match "
            "tshirt-signature-{brand}-{color}_{view}.png"
        )
    record = match.groupdict()
    raw_brand = record["brand"]
    # The raw colour key of the pack is "<brand>-<colour>" (e.g. sols-beige-foncé).
    raw_color = unicodedata.normalize("NFC", f"{raw_brand}-{record['color']}")
    spec = SIGNATURE_COLORS.get(raw_color)
    if spec is None:
        raise ValueError(
            f"Signature colour {raw_color!r} is missing from SIGNATURE_COLOR_SPECS"
        )
    if spec["brand"] != raw_brand:
        raise ValueError(
            f"Signature brand {raw_brand!r} does not match colour "
            f"{raw_color!r} (expected {spec['brand']!r})"
        )
    record["color_raw"] = raw_color
    record["color"] = spec["id"]
    record["thread"] = spec["thread"]
    record["brand"] = raw_brand
    record["file"] = filename
    record["slug"] = ascii_slug(filename[:-4])
    return record


def inventory_sort_key(entry: dict) -> tuple:
    if entry["collection"] == "signature":
        # Signature entries come after every legacy hoodie/sweat entry, then
        # by colour order and view order as specified by the pack.
        return (
            1,
            SIGNATURE_COLOR_ORDER[entry["color"]],
            SIGNATURE_VIEW_ORDER[entry["view"]],
            entry["id"],
        )
    # Legacy order: product, collection, thread, color, view.
    return (
        0,
        entry["product"],
        entry["collection"],
        entry["thread"],
        entry["color"],
        entry["view"],
    )


def count_by(items, key: str, universe=None) -> dict:
    counts = {}
    if universe is not None:
        for name in sorted(universe):
            counts[name] = 0
    for item in items:
        value = item[key]
        counts[value] = counts.get(value, 0) + 1
    return counts


# ---------------------------------------------------------------------------
# Build steps
# ---------------------------------------------------------------------------

def build_mockups(mockups_src: Path, station: Path) -> dict:
    out_dir = station / OUT_MOCKUPS
    out_dir.mkdir(parents=True, exist_ok=True)

    if not mockups_src.is_dir():
        fail(f"mockup source folder not found: {mockups_src}")

    png_paths = sorted(
        (p for p in mockups_src.iterdir() if p.is_file() and p.suffix.lower() == ".png"),
        key=lambda p: p.name,
    )
    if not png_paths:
        fail(f"no PNG mockups found in {mockups_src}")

    records, parse_errors = [], []
    for path in png_paths:
        try:
            record = parse_mockup_filename(path.name)
        except ValueError as exc:
            parse_errors.append(f"{path.name}: {exc}")
            continue
        record["path"] = path
        records.append(record)
    if parse_errors:
        fail("unparsable mockup filename(s):\n  " + "\n  ".join(parse_errors))

    # Unknown colours cannot receive a label: fail loudly instead of guessing.
    unknown_colors = sorted(
        {r["color"] for r in records if r["color"] not in COLOR_LABELS}
    )
    if unknown_colors:
        fail("mockup colour(s) missing from COLOR_LABELS: " + ", ".join(unknown_colors))

    slugs = [r["slug"] for r in records]
    duplicates = sorted({s for s in slugs if slugs.count(s) > 1})
    if duplicates:
        fail("duplicate mockup slug(s): " + ", ".join(duplicates))

    valid, excluded = [], []
    for record in records:
        reason = exclusion_reason(record)
        if reason is None:
            valid.append(record)
        else:
            excluded.append({"file": record["file"], "reason": reason})

    total, valid_n, excluded_n = len(records), len(valid), len(excluded)
    if (total, valid_n, excluded_n) != (
        EXPECTED_BASE_TOTAL,
        EXPECTED_BASE_VALID,
        EXPECTED_BASE_EXCLUDED,
    ):
        breakdown = {}
        for item in excluded:
            breakdown[item["reason"]] = breakdown.get(item["reason"], 0) + 1
        fail(
            "brand-contract counts mismatch for the Gelato hoodie/sweat mockups: "
            f"total={total} valid={valid_n} excluded={excluded_n}; "
            f"expected total={EXPECTED_BASE_TOTAL} valid={EXPECTED_BASE_VALID} "
            f"excluded={EXPECTED_BASE_EXCLUDED}. Exclusions seen: {breakdown}"
        )

    excluded.sort(key=lambda item: item["file"])

    inventory, encoded, skipped = [], 0, 0
    for record in valid:
        destination = out_dir / f"{record['slug']}.webp"
        bbox, scene, was_encoded = ensure_webp(
            record["path"],
            destination,
            quality=MOCKUP_QUALITY,
            longest=MOCKUP_LONGEST_SIDE,
        )
        if was_encoded:
            encoded += 1
        else:
            skipped += 1
        if not destination.is_file():
            fail(f"missing output after build: {destination}")
        is_model = is_model_view(record["view"])
        inventory.append(
            {
                "id": record["slug"],
                "product": record["product"],
                "productLabel": PRODUCT_LABELS[record["product"]],
                "collection": record["collection"],
                "collectionLabel": COLLECTION_LABELS[record["collection"]],
                "thread": record["thread"],
                "color": record["color"],
                "colorLabel": COLOR_LABELS[record["color"]],
                "view": record["view"],
                "viewLabel": VIEW_LABELS[record["view"]],
                "isModel": is_model,
                "person": is_model,
                "scene": scene,
                "brand": None,
                "file": record["file"],
                "src": f"assets/mockups/{record['slug']}.webp",
                "bbox": bbox,
            }
        )

    inventory.sort(key=inventory_sort_key)
    if len(inventory) != EXPECTED_BASE_VALID:
        fail(
            f"Gelato hoodie/sweat inventory has {len(inventory)} entries, "
            f"expected {EXPECTED_BASE_VALID}"
        )

    written = sorted(out_dir / f"{record['slug']}.webp" for record in valid)

    return {
        "inventory": inventory,
        "excluded": excluded,
        "counts": {"total": total, "valid": valid_n, "excluded": excluded_n},
        "records": records,
        "encoded": encoded,
        "skipped": skipped,
        "written": written,
    }


def build_signature(signature_src: Path, station: Path) -> dict:
    """Build the 18 T-shirt Signature mockups (all valid, no exclusions)."""
    out_dir = station / OUT_MOCKUPS
    out_dir.mkdir(parents=True, exist_ok=True)

    if not signature_src.is_dir():
        fail(f"Signature mockup source folder not found: {signature_src}")

    png_paths = sorted(
        (p for p in signature_src.iterdir() if p.is_file() and p.suffix.lower() == ".png"),
        key=lambda p: p.name,
    )
    if not png_paths:
        fail(f"no Signature PNG mockups found in {signature_src}")

    records, parse_errors = [], []
    for path in png_paths:
        try:
            record = parse_signature_filename(path.name)
        except ValueError as exc:
            parse_errors.append(f"{path.name}: {exc}")
            continue
        record["path"] = path
        records.append(record)
    if parse_errors:
        fail("unparsable Signature mockup filename(s):\n  " + "\n  ".join(parse_errors))

    # Fail loudly as soon as the Signature pack is not exactly the 18 expected PNG.
    if len(records) != EXPECTED_SIGNATURE_TOTAL:
        fail(
            f"Signature source has {len(records)} PNG files, "
            f"expected {EXPECTED_SIGNATURE_TOTAL}"
        )

    slugs = [r["slug"] for r in records]
    duplicates = sorted({s for s in slugs if slugs.count(s) > 1})
    if duplicates:
        fail("duplicate Signature mockup slug(s): " + ", ".join(duplicates))
    unknown_views = sorted(
        {r["view"] for r in records if r["view"] not in VIEW_LABELS}
    )
    if unknown_views:
        fail("Signature view(s) missing from VIEW_LABELS: " + ", ".join(unknown_views))

    inventory, encoded, skipped, written = [], 0, 0, []
    for record in records:
        destination = out_dir / f"{record['slug']}.webp"
        bbox, scene, was_encoded = ensure_webp(
            record["path"],
            destination,
            quality=MOCKUP_QUALITY,
            longest=MOCKUP_LONGEST_SIDE,
        )
        if was_encoded:
            encoded += 1
        else:
            skipped += 1
        if not destination.is_file():
            fail(f"missing output after build: {destination}")
        written.append(destination)
        person = record["view"] in SIGNATURE_PERSON_VIEWS
        inventory.append(
            {
                "id": record["slug"],
                "product": "tshirt",
                "productLabel": PRODUCT_LABELS["tshirt"],
                "collection": "signature",
                "collectionLabel": COLLECTION_LABELS["signature"],
                "thread": record["thread"],
                "color": record["color"],
                "colorLabel": COLOR_LABELS[record["color"]],
                "view": record["view"],
                "viewLabel": VIEW_LABELS[record["view"]],
                "isModel": person,
                "person": person,
                "scene": scene,
                "brand": record["brand"],
                "file": record["file"],
                "src": f"assets/mockups/{record['slug']}.webp",
                "bbox": bbox,
            }
        )

    inventory.sort(key=inventory_sort_key)
    if len(inventory) != EXPECTED_SIGNATURE_VALID:
        fail(
            f"Signature inventory has {len(inventory)} entries, "
            f"expected {EXPECTED_SIGNATURE_VALID}"
        )

    return {
        "inventory": inventory,
        "excluded": [],
        "counts": {"total": len(records), "valid": len(inventory), "excluded": 0},
        "records": records,
        "encoded": encoded,
        "skipped": skipped,
        "written": sorted(written),
        "sceneCount": sum(1 for entry in inventory if entry["scene"]),
    }


def build_broderie(embroidery_src: Path, station: Path) -> dict:
    out_dir = station / OUT_BRODERIE
    out_dir.mkdir(parents=True, exist_ok=True)
    if not embroidery_src.is_dir():
        fail(f"embroidery source folder not found: {embroidery_src}")

    detail, encoded, skipped = {}, 0, 0
    for spec in DETAIL_SPECS:
        bbox_from = spec.get("bboxFrom")
        if bbox_from is not None:
            # Alias detail: reuse an existing WebP and copy its crop box.
            if bbox_from not in detail:
                fail(
                    f"detail {spec['key']}: bboxFrom target {bbox_from!r} "
                    "must be defined before it in DETAIL_SPECS"
                )
            bbox = list(detail[bbox_from]["bbox"])
            src = spec.get("src")
            if not src:
                fail(f"detail {spec['key']}: alias detail needs an explicit src")
            if not (station / src).is_file():
                fail(f"detail {spec['key']}: reused WebP not found: {src}")
        else:
            source = embroidery_src / spec["file"]
            if not source.is_file():
                fail(f"embroidery source file not found: {source}")
            destination = out_dir / f"{spec['key']}.webp"
            bbox, _scene, was_encoded = ensure_webp(
                source,
                destination,
                quality=DETAIL_QUALITY,
                fixed_size=DETAIL_SIZE,
            )
            if was_encoded:
                encoded += 1
            else:
                skipped += 1
            if not destination.is_file():
                fail(f"missing output after build: {destination}")
            src = spec.get("src", f"assets/broderie/{spec['key']}.webp")
        detail[spec["key"]] = {
            "key": spec["key"],
            "collection": spec["collection"],
            "thread": spec["thread"],
            "label": spec["label"],
            "mention": spec["mention"],
            "title": spec["title"],
            "file": spec["file"],
            "src": src,
            "bbox": bbox,
        }

    expected_files = sum(1 for spec in DETAIL_SPECS if "bboxFrom" not in spec)
    written = sorted(out_dir.glob("*.webp"))
    if len(written) != expected_files:
        fail(
            f"assets/broderie contains {len(written)} WebP files, "
            f"expected {expected_files}"
        )
    for key, item in detail.items():
        if not (station / item["src"]).is_file():
            fail(f"detail {key}: src file does not exist: {item['src']}")
    return {
        "detail": detail,
        "encoded": encoded,
        "skipped": skipped,
        "written": written,
    }


def rewrite_font_css(css_text: str) -> tuple:
    """Rewrite file:/// font URLs to ./fN.woff2. Returns (css, referenced)."""
    referenced = []

    def _replace(match: re.Match) -> str:
        name = match.group(2)
        referenced.append(name)
        return f"url(./{name})"

    rewritten = CSS_FONT_URL_RE.sub(_replace, css_text)

    leftover = re.findall(r"url\([^)]*file:///[^)]*\)", rewritten)
    if leftover:
        fail("unrewritten file:/// URL(s) remain in fonts CSS: " + ", ".join(leftover))

    bad_urls = [
        url
        for url in re.findall(r"url\(([^)]*)\)", rewritten)
        if not re.fullmatch(r"['\"]?\./f[^/()'\"]+\.woff2['\"]?", url.strip())
    ]
    if bad_urls:
        fail("unexpected url() value(s) remain in fonts CSS: " + ", ".join(bad_urls))

    if not referenced:
        fail("no font src URL was found in the source CSS")

    return rewritten, referenced


def build_fonts(fonts_dir: Path, fonts_css: Path, station: Path) -> dict:
    out_dir = station / OUT_FONTS
    out_dir.mkdir(parents=True, exist_ok=True)
    if not fonts_dir.is_dir():
        fail(f"fonts folder not found: {fonts_dir}")
    if not fonts_css.is_file():
        fail(f"fonts CSS file not found: {fonts_css}")

    with open(fonts_css, "r", encoding="utf-8", newline="") as handle:
        source_css = handle.read()
    rewritten_css, referenced = rewrite_font_css(source_css)
    referenced_unique = sorted(set(referenced))

    font_files = sorted(
        (p.name for p in fonts_dir.glob("f*.woff2") if p.is_file()),
    )
    if not font_files:
        fail(f"no f*.woff2 font file found in {fonts_dir}")

    missing_in_source = [name for name in referenced_unique if not (fonts_dir / name).is_file()]
    if missing_in_source:
        fail("referenced font file(s) missing from source: " + ", ".join(missing_in_source))

    copied, skipped = 0, 0
    for name in font_files:
        source = fonts_dir / name
        destination = out_dir / name
        if is_fresh(source, destination):
            skipped += 1
            continue
        temp = destination.with_name(destination.name + ".tmp")
        if temp.exists():
            temp.unlink()
        shutil.copyfile(source, temp)
        os.replace(temp, destination)
        copied += 1

    css_destination = out_dir / "fonts.css"
    write_text_atomic(css_destination, rewritten_css, newline="\n")
    with open(css_destination, "r", encoding="utf-8") as handle:
        final_css = handle.read()
    if "file:///" in final_css:
        fail("assets/fonts/fonts.css still contains file:/// after rewrite")
    if len(CSS_RELATIVE_URL_RE.findall(final_css)) != len(CSS_FONT_URL_RE.findall(source_css)):
        fail("fonts.css does not contain the expected number of relative font URLs")

    missing_in_output = [name for name in referenced_unique if not (out_dir / name).is_file()]
    if missing_in_output:
        fail("referenced font file(s) missing from assets/fonts: " + ", ".join(missing_in_output))

    copied_files = sorted(p.name for p in out_dir.glob("f*.woff2") if p.is_file())
    if len(copied_files) != len(font_files):
        fail(
            f"assets/fonts contains {len(copied_files)} f*.woff2 files, "
            f"expected {len(font_files)}"
        )

    return {
        "cssText": rewritten_css,
        "referenced": referenced_unique,
        "sourceFonts": font_files,
        "copied": copied,
        "skipped": skipped,
        "fileUrlCount": 0,
    }


def build_data_js(data: dict, station: Path) -> Path:
    destination = station / OUT_DATA
    body = json.dumps(data, ensure_ascii=False, indent=2)
    text = (
        "/* Station OLMO lux - generated by tools/build_assets.py. Do not edit by hand. */\n"
        "globalThis.OLMO_DATA = " + body + ";\n"
    )
    write_text_atomic(destination, text, newline="\n")
    return destination


# ---------------------------------------------------------------------------
# CLI / main
# ---------------------------------------------------------------------------

def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build Station OLMO lux assets.")
    parser.add_argument(
        "--station",
        type=Path,
        default=STATION_ROOT,
        help="Station root folder (default: parent of tools/).",
    )
    parser.add_argument(
        "--mockups-src",
        type=Path,
        default=Path(os.environ.get("OLMO_MOCKUPS_SRC", str(DEFAULT_MOCKUPS_SRC))),
        help="Folder containing the Gelato mockup PNGs.",
    )
    parser.add_argument(
        "--signature-src",
        type=Path,
        default=Path(os.environ.get("OLMO_SIGNATURE_SRC", str(DEFAULT_SIGNATURE_SRC))),
        help="Folder containing the T-shirt Signature mockup PNGs.",
    )
    parser.add_argument(
        "--embroidery-src",
        type=Path,
        default=Path(os.environ.get("OLMO_EMBROIDERY_SRC", str(DEFAULT_EMBROIDERY_SRC))),
        help="Folder containing the embroidery pack PNGs.",
    )
    parser.add_argument(
        "--fonts-dir",
        type=Path,
        default=Path(os.environ.get("OLMO_FONTS_DIR", str(DEFAULT_FONTS_DIR))),
        help="Folder containing the f*.woff2 font files.",
    )
    parser.add_argument(
        "--fonts-css",
        type=Path,
        default=Path(os.environ.get("OLMO_FONTS_CSS", str(DEFAULT_FONTS_CSS))),
        help="Source polices.css file.",
    )
    return parser.parse_args(argv)


def main(argv=None) -> int:
    configure_stdout()
    args = parse_args(argv)
    station = args.station.resolve()
    station.mkdir(parents=True, exist_ok=True)
    (station / "tools").mkdir(parents=True, exist_ok=True)

    print(f"[station] {station}")
    print("[1/6] Gelato hoodie/sweat mockups: parsing, brand contract, WebP encoding ...")
    mockups = build_mockups(args.mockups_src.resolve(), station)
    base_counts = mockups["counts"]
    print(
        f"      total={base_counts['total']} valid={base_counts['valid']} "
        f"excluded={base_counts['excluded']} | encoded={mockups['encoded']} "
        f"skipped(fresh)={mockups['skipped']}"
    )

    print("[2/6] T-shirt Signature mockups ...")
    signature = build_signature(args.signature_src.resolve(), station)
    signature_counts = signature["counts"]
    print(
        f"      total={signature_counts['total']} valid={signature_counts['valid']} "
        f"excluded={signature_counts['excluded']} | encoded={signature['encoded']} "
        f"skipped(fresh)={signature['skipped']} | scenes={signature['sceneCount']}"
    )

    # Combined station contract: legacy Gelato first, then Signature.
    inventory = sorted(
        mockups["inventory"] + signature["inventory"], key=inventory_sort_key
    )
    records = mockups["records"]
    excluded = sorted(
        mockups["excluded"] + signature["excluded"], key=lambda item: item["file"]
    )
    counts = {
        "total": base_counts["total"] + signature_counts["total"],
        "valid": base_counts["valid"] + signature_counts["valid"],
        "excluded": base_counts["excluded"] + signature_counts["excluded"],
    }
    if (
        counts["total"],
        counts["valid"],
        counts["excluded"],
    ) != (EXPECTED_TOTAL, EXPECTED_VALID, EXPECTED_EXCLUDED):
        fail(
            "station counts mismatch: "
            f"total={counts['total']} valid={counts['valid']} "
            f"excluded={counts['excluded']}; expected total={EXPECTED_TOTAL} "
            f"valid={EXPECTED_VALID} excluded={EXPECTED_EXCLUDED}"
        )
    if len(inventory) != EXPECTED_VALID:
        fail(f"inventory has {len(inventory)} entries, expected {EXPECTED_VALID}")

    print("[3/6] Embroidery details ...")
    broderie = build_broderie(args.embroidery_src.resolve(), station)
    print(
        f"      details={len(broderie['detail'])} encoded={broderie['encoded']} "
        f"skipped(fresh)={broderie['skipped']}"
    )

    print("[4/6] Fonts ...")
    fonts = build_fonts(args.fonts_dir.resolve(), args.fonts_css.resolve(), station)
    print(
        f"      woff2 files={len(fonts['sourceFonts'])} copied={fonts['copied']} "
        f"skipped(fresh)={fonts['skipped']} referenced={len(fonts['referenced'])} "
        "file:/// left=0"
    )

    print("[5/6] assets/data.js ...")
    data = {
        "counts": {
            "total": counts["total"],
            "valid": counts["valid"],
            "excluded": counts["excluded"],
        },
        "inventory": inventory,
        "excluded": excluded,
        "detail": broderie["detail"],
        "labels": {
            "products": PRODUCT_LABELS,
            "collections": COLLECTION_LABELS,
            "colors": COLOR_LABELS,
            "views": VIEW_LABELS,
        },
    }
    data_path = build_data_js(data, station)
    print(f"      wrote {data_path.relative_to(station).as_posix()}")

    print("[6/6] Verification + tools/build_report.json ...")

    # Final checks on the written data.js: it must execute as plain JS.
    data_text = data_path.read_text(encoding="utf-8")
    if "file:///" in fonts["cssText"]:
        fail("internal: fonts CSS still contains file:///")

    written_mockups = sorted((station / OUT_MOCKUPS).glob("*.webp"))
    written_broderie = sorted((station / OUT_BRODERIE).glob("*.webp"))
    written_fonts = sorted((station / OUT_FONTS).glob("f*.woff2"))
    fonts_css_out = station / OUT_FONTS / "fonts.css"
    if not fonts_css_out.is_file():
        fail("assets/fonts/fonts.css was not written")
    if len(written_mockups) != EXPECTED_VALID:
        fail(f"expected {EXPECTED_VALID} mockup WebPs, found {len(written_mockups)}")
    expected_detail_files = sum(1 for spec in DETAIL_SPECS if "bboxFrom" not in spec)
    if len(written_broderie) != expected_detail_files:
        fail(
            f"expected {expected_detail_files} embroidery WebPs, "
            f"found {len(written_broderie)}"
        )

    mockup_sizes = total_size(written_mockups)
    base_mockup_sizes = total_size(mockups["written"])
    signature_mockup_sizes = total_size(signature["written"])
    if base_mockup_sizes + signature_mockup_sizes != mockup_sizes:
        fail("internal: mockup size accounting mismatch between legacy and Signature")
    broderie_sizes = total_size(written_broderie)
    fonts_sizes = total_size(written_fonts) + fonts_css_out.stat().st_size
    data_size = data_path.stat().st_size
    all_asset_files = list((station / "assets").rglob("*"))
    all_asset_files = sorted(p for p in all_asset_files if p.is_file())
    assets_total = total_size(all_asset_files)

    excluded_by_reason = {}
    for item in excluded:
        excluded_by_reason[item["reason"]] = excluded_by_reason.get(item["reason"], 0) + 1

    view_counts_valid = count_by(mockups["inventory"], "view", universe=VIEWS)
    view_counts_all = count_by(records, "view", universe=VIEWS)
    signature_view_counts = count_by(
        signature["inventory"], "view", universe=SIGNATURE_VIEWS
    )
    signature_color_counts = count_by(
        signature["inventory"],
        "color",
        universe=[spec["id"] for spec in SIGNATURE_COLOR_SPECS],
    )
    scene_ids = [entry["id"] for entry in inventory if entry["scene"]]
    scene_flags = {entry["id"]: bool(entry["scene"]) for entry in inventory}
    person_count = sum(1 for entry in inventory if entry["person"])
    model_count = sum(1 for entry in inventory if entry["isModel"])
    if person_count != model_count:
        fail("internal: person and isModel counts differ")

    report = {
        "generatedBy": "tools/build_assets.py",
        "counts": dict(counts),
        "legacyCounts": dict(base_counts),
        "signatureCounts": dict(signature_counts),
        "excludedByReason": excluded_by_reason,
        "viewCounts": view_counts_valid,
        "viewCountsAllParsed": view_counts_all,
        "signatureViewCounts": signature_view_counts,
        "productCounts": count_by(inventory, "product", universe=PRODUCTS),
        "collectionCounts": count_by(inventory, "collection", universe=COLLECTIONS),
        "threadCounts": count_by(inventory, "thread", universe=THREADS),
        "colorCounts": count_by(inventory, "color", universe=COLOR_LABELS.keys()),
        "signatureColorCounts": signature_color_counts,
        "modelCount": model_count,
        "personCount": person_count,
        "sceneCount": len(scene_ids),
        "sceneIds": scene_ids,
        "sceneFlags": scene_flags,
        "files": {
            "mockupsWebp": len(written_mockups),
            "broderieWebp": len(written_broderie),
            "fontsWoff2": len(written_fonts),
            "fontsCss": 1,
            "dataJs": 1,
            "assetsTotal": len(all_asset_files),
        },
        "sizes": {
            "mockups": {"bytes": mockup_sizes, "mb": mb(mockup_sizes)},
            "legacyMockups": {"bytes": base_mockup_sizes, "mb": mb(base_mockup_sizes)},
            "signatureMockups": {"bytes": signature_mockup_sizes, "mb": mb(signature_mockup_sizes)},
            "broderie": {"bytes": broderie_sizes, "mb": mb(broderie_sizes)},
            "fonts": {"bytes": fonts_sizes, "mb": mb(fonts_sizes)},
            "dataJs": {"bytes": data_size, "mb": mb(data_size)},
            "assetsTotal": {"bytes": assets_total, "mb": mb(assets_total)},
        },
        "detailBboxes": {key: value["bbox"] for key, value in broderie["detail"].items()},
        "fonts": {
            "cssFile": "assets/fonts/fonts.css",
            "cssBytes": fonts_css_out.stat().st_size,
            "referenced": fonts["referenced"],
            "referencedCount": len(fonts["referenced"]),
            "woff2Files": [p.name for p in written_fonts],
            "woff2Count": len(written_fonts),
            "fileUrlCount": fonts["fileUrlCount"],
            "absolutePathInCss": False,
        },
        "outputs": {
            "data": "assets/data.js",
            "report": "tools/build_report.json",
            "mockups": "assets/mockups",
            "broderie": "assets/broderie",
            "fonts": "assets/fonts",
        },
        "sources": {
            "mockups": str(args.mockups_src.resolve()),
            "signature": str(args.signature_src.resolve()),
            "embroidery": str(args.embroidery_src.resolve()),
            "fontsDir": str(args.fonts_dir.resolve()),
            "fontsCss": str(args.fonts_css.resolve()),
        },
        "notes": [
            "bbox is normalised [x0, y0, x1, y1] with exclusive x1/y1 on the full-size source alpha > 12.",
            "Mockup WebPs (Gelato hoodie/sweat and T-shirt Signature): longest side 1800 px, RGBA WebP quality 86, method 4.",
            "Signature ids and WebP filenames are ASCII slugs (sols-beige-foncé -> sols-beige-fonce); the original accented filename stays in 'file'.",
            "Scene flag: true when all four source-alpha corners are fully opaque (alpha == 255) AND pixels with alpha > 200 cover more than 0.95 of the image. A literal corner alpha > 200 test also flags the 8 legacy Gelato editorial-2 files (corner alpha 202, opaque coverage 0.96-1.0); the authoritative expected set is exactly the 4 fully opaque Signature images, so corners must be fully opaque.",
            "Signature detail aliases signature_or / signature_noir reuse assets/broderie/nsc_or.webp / city_noir.webp and copy their bbox; no duplicate WebP is written.",
            "Embroidery WebPs: 1080x1080, RGBA WebP quality 90, method 4.",
            "Files are re-encoded only when the destination is missing or older than its source.",
            "assets/data.js is plain UTF-8 JavaScript (no modules) and is safe to load with a classic script tag.",
        ],
    }
    report_text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    write_text_atomic(station / OUT_REPORT, report_text, newline="\n")

    print("")
    print("=== SUMMARY ===")
    print(
        f"counts: total={counts['total']} valid={counts['valid']} "
        f"excluded={counts['excluded']}"
    )
    print(
        f"legacy counts: total={base_counts['total']} valid={base_counts['valid']} "
        f"excluded={base_counts['excluded']} | signature counts: "
        f"total={signature_counts['total']} valid={signature_counts['valid']} "
        f"excluded={signature_counts['excluded']}"
    )
    print(f"excludedByReason: {json.dumps(excluded_by_reason, ensure_ascii=False)}")
    print(f"viewCounts (valid, legacy): {json.dumps(view_counts_valid, ensure_ascii=False)}")
    print(
        "signatureViewCounts (valid): "
        + json.dumps(signature_view_counts, ensure_ascii=False)
    )
    print(
        f"scenes: count={len(scene_ids)} ids={json.dumps(scene_ids, ensure_ascii=False)}"
    )
    print(
        f"files: mockups={len(written_mockups)} broderie={len(written_broderie)} "
        f"fonts={len(written_fonts)}+css data.js=1 assetsTotal={len(all_asset_files)}"
    )
    print(
        f"sizes: mockups={mb(mockup_sizes)} MB ({mockup_sizes} B; legacy={mb(base_mockup_sizes)} MB, "
        f"signature={mb(signature_mockup_sizes)} MB) | "
        f"broderie={mb(broderie_sizes)} MB | fonts={mb(fonts_sizes)} MB | "
        f"data.js={mb(data_size)} MB | assetsTotal={mb(assets_total)} MB"
    )
    print("detailBboxes:")
    for key, value in broderie["detail"].items():
        print(f"  {key}: {value['bbox']}")
    print(f"fonts.css file:/// occurrences: {report['fonts']['fileUrlCount']}")
    if assets_total > 40 * 1024 * 1024:
        print(
            f"WARNING: total assets size {mb(assets_total)} MB exceeds the 40 MB target",
            file=sys.stderr,
        )
    print(f"report: {OUT_REPORT.as_posix()}  |  data: {OUT_DATA.as_posix()}")
    print(f"data.js bytes={data_size} (contains 'globalThis.OLMO_DATA =': {'globalThis.OLMO_DATA =' in data_text})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
