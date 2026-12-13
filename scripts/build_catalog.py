"""Regenerate the local sky catalog. Sources and data licenses in DATA_SOURCES.md."""
import csv
import hashlib
import json
import sys
import unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "src" / "data"
HYG_SHA = "d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd"
MODERN_SHA = "9ed2143eb38767e9e6f19ed06a330ee2e164dfe5d350b2a5bd917b7d68b78374"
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


def write_rows(name, rows):
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows]
    (OUT / name).write_bytes(("[\n" + ",\n".join(lines) + "\n]\n").encode())


def generate(hyg, modern):
    with checked(modern, MODERN_SHA) as source:
        figures = json.load(source)["constellations"]
    names = {}
    endpoints = set()
    patterns = []
    for figure in figures:
        code = figure["id"].split()[-1]
        name = figure["common_name"]["native"]
        slug = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
        names[code] = slug.lower().replace(" ", "-")
        for line in figure["lines"]:
            endpoints.update(line)
        patterns.append(dict(id=names[code], abbreviation=code, nameEn=name,
                             nameZh=ZH[code] + "座", lines=figure["lines"]))
    if names.keys() != ZH.keys() or len(patterns) != 88:
        raise ValueError("Unexpected constellation set")

    stars = {}
    with checked(hyg, HYG_SHA) as source:
        for row in csv.DictReader(source):
            if not row["hip"]:
                continue
            hip = int(row["hip"])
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
    write_rows("figures.json", sorted(patterns, key=lambda p: p["id"]))
    write_rows("hip.json", sorted(stars.values(), key=lambda s: (s[3], s[0])))
    print(f"{len(stars)} stars, {len(endpoints)} endpoints, {len(patterns)} figures")


if __name__ == "__main__":
    generate(Path(sys.argv[1]), Path(sys.argv[2]))
