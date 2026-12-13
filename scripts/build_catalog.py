"""Regenerate the local sky catalog. Sources and data licenses in DATA_SOURCES.md."""
import csv
import hashlib
import json
import sys
import unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "src" / "data"
HYG_SHA = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
MODERN_SHA = "8fd9bb281c425841162f8cd29bcbf71513bc1250d55287ab6dc233667539c6f2"
IAU_FIGURE_SHA = "f1c96efe972efd404c919c658bb4cdf13c96aa41b733587e9850f0277e6258a6"
# HYG `con` labels at these exact J2000 positions differ from the IAU B1875
# boundary lookup. Values are independently reproduced by Astronomy Engine.
IAU_REGION_OVERRIDES = {
    15323: "Per",
    22453: "Aur",
    23596: "Col",
    36251: "Pup",
}
ZH = dict(entry.split("=") for entry in """
And=仙女 Ant=唧筒 Aps=天燕 Aqr=宝瓶 Aql=天鹰 Ara=天坛 Ari=白羊 Aur=御夫
Boo=牧夫 Cae=雕具 Cam=鹿豹 Cnc=巨蟹 CVn=猎犬 CMa=大犬 CMi=小犬 Cap=摩羯
Car=船底 Cas=仙后 Cen=半人马 Cep=仙王 Cet=鲸鱼 Cha=蝘蜓 Cir=圆规 Col=天鸽
Com=后发 CrA=南冕 CrB=北冕 Crv=乌鸦 Crt=巨爵 Cru=南十字 Cyg=天鹅 Del=海豚
Dor=剑鱼 Dra=天龙 Equ=小马 Eri=波江 For=天炉 Gem=双子 Gru=天鹤 Her=武仙
Hor=时钟 Hya=长蛇 Hyi=水蛇 Ind=印第安 Lac=蝎虎 Leo=狮子 LMi=小狮 Lep=天兔
Lib=天秤 Lup=豺狼 Lyn=天猫 Lyr=天琴 Men=山案 Mic=显微镜 Mon=麒麟 Mus=苍蝇
Nor=矩尺 Oct=南极 Oph=蛇夫 Ori=猎户 Pav=孔雀 Peg=飞马 Per=英仙 Phe=凤凰
Pic=绘架 Psc=双鱼 PsA=南鱼 Pup=船尾 Pyx=罗盘 Ret=网罟 Sge=天箭 Sgr=人马
Sco=天蝎 Scl=玉夫 Sct=盾牌 Ser=巨蛇 Sex=六分仪 Tau=金牛 Tel=望远镜 Tri=三角
TrA=南三角 Tuc=杜鹃 UMa=大熊 UMi=小熊 Vel=船帆 Vir=室女 Vol=飞鱼 Vul=狐狸
""".split())


def checked(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected source version: {path}")
    return path.open(encoding="utf8", newline="")


def parse_ra_hours(value):
    parts = value.split(":")
    if len(parts) != 3:
        raise ValueError(f"Invalid RA {value!r}")
    hours, minutes, seconds = int(parts[0]), int(parts[1]), float(parts[2])
    if not (0 <= hours < 24 and 0 <= minutes < 60 and 0.0 <= seconds < 60.0):
        raise ValueError(f"RA out of range: {value!r}")
    ra_hours = hours + minutes / 60 + seconds / 3600
    if not (0.0 <= ra_hours < 24.0):
        raise ValueError(f"RA out of range: {value!r}")
    return ra_hours


def parse_dec_degrees(value):
    if not value or value[0] not in "+-":
        raise ValueError(f"Invalid Dec sign: {value!r}")
    parts = value[1:].split(":")
    if len(parts) != 3:
        raise ValueError(f"Invalid Dec {value!r}")
    sign = -1 if value[0] == "-" else 1
    degrees, minutes, seconds = int(parts[0]), int(parts[1]), float(parts[2])
    if not (0 <= degrees <= 90 and 0 <= minutes < 60 and 0.0 <= seconds < 60.0):
        raise ValueError(f"Dec out of range: {value!r}")
    dec_degrees = sign * (degrees + minutes / 60 + seconds / 3600)
    if not (-90.0 <= dec_degrees <= 90.0):
        raise ValueError(f"Dec out of range: {value!r}")
    return dec_degrees


def parse_boundaries(modern_data, names):
    if modern_data.get("edges_type") != "iau":
        raise ValueError(f"Unexpected edges_type: {modern_data.get('edges_type')!r}")
    if modern_data.get("edges_epoch") != "B1875":
        raise ValueError(f"Unexpected edges_epoch: {modern_data.get('edges_epoch')!r}")

    owners = {code.upper(): slug for code, slug in names.items()}
    owners["SER1"] = names["Ser"]
    owners["SER2"] = names["Ser"]

    seen_ids = set()
    by_constellation = {slug: [] for slug in names.values()}
    boundaries = []
    for raw_edge in modern_data.get("edges", []):
        parts = raw_edge.split()
        if len(parts) != 8:
            raise ValueError(f"Unexpected boundary edge format: {raw_edge!r}")
        edge_id, edge_type, ra1, dec1, ra2, dec2, owner1, owner2 = parts
        if edge_type not in ("M+", "P+"):
            raise ValueError(f"Unexpected IAU boundary edge type {edge_type!r}")
        if edge_id in seen_ids:
            raise ValueError(f"Duplicate boundary edge id: {edge_id!r}")
        seen_ids.add(edge_id)

        try:
            id1 = owners[owner1.upper()]
            id2 = owners[owner2.upper()]
        except KeyError as exc:
            raise ValueError(f"Unknown boundary owner {exc.args[0]!r} in edge {edge_id!r}") from exc
        if id1 == id2:
            raise ValueError(f"Boundary edge {edge_id!r} has identical owners: {id1!r}")

        by_constellation[id1].append(edge_id)
        by_constellation[id2].append(edge_id)
        boundaries.append(dict(
            id=edge_id,
            edgeType=edge_type,
            ra1Hours=parse_ra_hours(ra1),
            dec1Degrees=parse_dec_degrees(dec1),
            ra2Hours=parse_ra_hours(ra2),
            dec2Degrees=parse_dec_degrees(dec2),
            constellationIds=sorted((id1, id2)),
        ))

    if missing := [slug for slug, ids in by_constellation.items() if not ids]:
        raise ValueError(f"Constellations missing boundary segments: {missing}")
    return sorted(boundaries, key=lambda b: b["id"]), by_constellation


def write_rows(name, rows):
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows]
    (OUT / name).write_bytes(("[\n" + ",\n".join(lines) + "\n]\n").encode())


def unique_paths(lines):
    """The chart pen sometimes doubles back or stops twice on one star."""
    seen = set()
    for line in lines:
        path = []
        for a, b in zip(line, line[1:]):
            edge = tuple(sorted((a, b)))
            if a == b or edge in seen:
                continue
            seen.add(edge)
            if not path or path[-1] != a:
                if path:
                    yield path
                path = [a]
            path.append(b)
        if path:
            yield path


def normalize_chart_name(name):
    normalized = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return "".join(character for character in normalized.lower() if character.isalnum())


def parse_iau_chart_figures(path, modern_data):
    with checked(path, IAU_FIGURE_SHA):
        pass

    chart_abbreviation = {
        normalize_chart_name(figure["common_name"]["native"]): figure["id"].split()[-1]
        for figure in modern_data["constellations"]
    }
    chart_abbreviation["serpensa"] = "Ser"
    chart_abbreviation["serpensb"] = "Ser"

    figures = {}
    current = None
    for raw_line in path.read_text(encoding="utf8").splitlines():
        line = raw_line.strip()
        if line.startswith("* "):
            name = normalize_chart_name(line[2:])
            if name not in chart_abbreviation:
                raise ValueError(f"Unknown IAU chart constellation {line[2:]!r}")
            current = chart_abbreviation[name]
            figures.setdefault(current, [])
        elif line.startswith("["):
            if current is None:
                raise ValueError("IAU chart figure appears before any constellation name")
            stars = [int(star.strip().rstrip("*")) for star in json.loads(line)]
            if len(stars) < 2:
                raise ValueError(f"IAU chart line has fewer than two stars: {line!r}")
            figures[current].append(stars)

    return {code: list(unique_paths(lines)) for code, lines in figures.items()}


def generate(hyg, modern, iau_figures):
    with checked(modern, MODERN_SHA) as source:
        modern_data = json.load(source)
    figures = modern_data["constellations"]
    chart_lines = parse_iau_chart_figures(iau_figures, modern_data)
    names = {}
    endpoints = set()
    patterns = []
    for figure in figures:
        code = figure["id"].split()[-1]
        name = figure["common_name"]["native"]
        slug = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
        names[code] = slug.lower().replace(" ", "-")
        # IAU's official-chart stick figures are the primary chart source.
        # Mensa and Microscopium have no official lines; retain Stellarium's
        # established figures for those two as a disclosed visual fallback.
        lines = chart_lines.get(code) or list(unique_paths(figure["lines"]))
        for line in lines:
            endpoints.update(line)
        patterns.append(dict(id=names[code], abbreviation=code, nameEn=name,
                             nameZh=ZH[code] + "座", lines=lines))
    if names.keys() != ZH.keys() or len(patterns) != 88 or len(chart_lines) != 88:
        raise ValueError("Unexpected constellation set")

    boundaries, by_constellation = parse_boundaries(modern_data, names)
    for pattern in patterns:
        pattern["boundarySegmentIds"] = sorted(by_constellation[pattern["id"]])

    stars = {}
    with checked(hyg, HYG_SHA) as source:
        for row in csv.DictReader(source):
            # The HYG entry for Xi UMa lacks a HIP field. Use its primary
            # (HR 4375, HD 98231) at the position of the unresolved pair.
            xi_uma = row["hr"] == "4375" and row["hd"] == "98231"
            if not row["hip"] and not xi_uma:
                continue
            hip = 55203 if xi_uma else int(row["hip"])
            mag = float(row["mag"])
            if mag > 6.5 and hip not in endpoints:
                continue
            if hip in stars:
                raise ValueError(f"Duplicate HIP {hip}")
            stars[hip] = [hip, float(row["ra"]), float(row["dec"]), mag,
                          float(row["ci"]) if row["ci"] else None,
                          row["proper"] or row["bf"], row["con"]]
    if missing := endpoints - stars.keys():
        raise ValueError(f"Missing HIP stars: {missing}")
    for hip, abbreviation in IAU_REGION_OVERRIDES.items():
        if hip in stars:
            stars[hip][6] = abbreviation
    write_rows("figures.json", sorted(patterns, key=lambda p: p["id"]))
    write_rows("constellation-boundaries.json", boundaries)
    write_rows("hip.json", sorted(stars.values(), key=lambda s: (s[3], s[0])))
    print(
        f"{len(stars)} stars, {len(endpoints)} HIP endpoints, "
        f"{len(patterns)} figures, {len(boundaries)} boundaries"
    )


if __name__ == "__main__":
    generate(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
