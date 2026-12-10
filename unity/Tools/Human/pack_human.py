#!/usr/bin/env python3
"""MakeHuman verisini Unity'nin okuyacağı küçük ikili dosyalara çevirir.

Çıktı: unity/Assets/Resources/Human/
  core.bytes      temel vücut (MakeHuman koordinatı, desimetre), iskelet, deri ağırlıkları
  targets.bytes   makro + kaydırıcı + mimik hedefleri (seyrek, int16 milimetre altı)
  A_<id>.bytes    her saç/kıyafet: kendi örgüsü + vücuda bağlama verisi
  Tex/*.png       dokular, Thumb/*.png küçük resimler, catalog.json
Hepsi gzip'li; Unity tarafı GZipStream ile açar.
"""
import gzip, io, json, os, struct, sys, glob, re
from PIL import Image, PngImagePlugin
PngImagePlugin.MAX_TEXT_CHUNK = 1 << 30
PngImagePlugin.MAX_TEXT_MEMORY = 1 << 30

sys.path.insert(0, os.path.dirname(__file__))
import catalog as C

SYS = "/home/ahmet/.var/app/org.blender.Blender/config/blender/5.3/extensions/user_default/mpfb/data"
USR = "/home/ahmet/.var/app/org.blender.Blender/config/blender/5.3/extensions/.user/user_default/mpfb/data"
OUT = os.path.join(os.path.dirname(__file__), "../../Assets/Resources/Human")


class W:
    def __init__(self): self.b = io.BytesIO()
    def i(self, v): self.b.write(struct.pack("<i", v))
    def f(self, v): self.b.write(struct.pack("<f", v))
    def s(self, v):
        d = v.encode("utf-8"); self.i(len(d)); self.b.write(d)
    def raw(self, fmt, *v): self.b.write(struct.pack("<" + fmt, *v))
    def save(self, path):
        with open(path, "wb") as fp: fp.write(gzip.compress(self.b.getvalue(), 9))


def read_obj(path):
    verts, uvs, faces = [], [], []  # faces: (group, [(v, vt)])
    group = ""
    for line in open(path, encoding="utf-8", errors="ignore"):
        p = line.split()
        if not p: continue
        if p[0] == "v": verts.append(tuple(map(float, p[1:4])))
        elif p[0] == "vt": uvs.append(tuple(map(float, p[1:3])))
        elif p[0] == "g": group = p[1] if len(p) > 1 else ""
        elif p[0] == "f":
            corners = []
            for c in p[1:]:
                parts = c.split("/")
                v = int(parts[0]) - 1
                t = int(parts[1]) - 1 if len(parts) > 1 and parts[1] else -1
                corners.append((v, t))
            faces.append((group, corners))
    return verts, uvs, faces


def render_mesh(faces, uvs, keep=lambda g: True):
    """(v, vt) çiftlerinden tekil render köşeleri ve üçgenler."""
    index, render, tris = {}, [], []
    for group, corners in faces:
        if not keep(group): continue
        ids = []
        for v, t in corners:
            key = (v, t)
            if key not in index:
                index[key] = len(render)
                render.append((v, uvs[t] if 0 <= t < len(uvs) else (0.0, 0.0)))
            ids.append(index[key])
        for k in range(1, len(ids) - 1):
            tris += [ids[0], ids[k], ids[k + 1]]
    return render, tris


def write_mesh(w, render, tris):
    w.i(len(render))
    for v, (u, t) in render: w.raw("iff", v, u, t)
    w.i(len(tris)); w.b.write(struct.pack("<%di" % len(tris), *tris))


def ranges(spec):
    out = []
    for a, b in spec: out += list(range(a, b + 1))
    return out


def pack_core():
    verts, uvs, faces = read_obj(f"{SYS}/3dobjs/base.obj")
    groups = json.load(open(f"{SYS}/mesh_metadata/basemesh_vertex_groups.json"))
    w = W(); w.s("BKH1")
    w.i(len(verts))
    for x, y, z in verts: w.raw("fff", x, y, z)
    render, tris = render_mesh(faces, uvs, lambda g: g == "body")
    write_mesh(w, render, tris)

    rig = json.load(open(f"{SYS}/rigs/standard/rig.game_engine.json"))
    order, seen = [], set()
    def visit(name):
        if name in seen: return
        parent = rig[name]["parent"]
        if parent: visit(parent)
        seen.add(name); order.append(name)
    for name in rig: visit(name)
    w.i(len(order))
    for name in order:
        bone = rig[name]
        w.s(name); w.i(order.index(bone["parent"]) if bone["parent"] else -1)
        for end in ("head", "tail"):
            e = bone[end]
            ids = ranges(groups[e["cube_name"]]) if e["strategy"] == "CUBE" else e["vertex_indices"]
            w.i(len(ids)); w.b.write(struct.pack("<%di" % len(ids), *ids))

    weights = json.load(open(f"{SYS}/rigs/standard/weights.game_engine.json"))["weights"]
    per = [[] for _ in verts]
    for bone, pairs in weights.items():
        bi = order.index(bone)
        for v, wt in pairs: per[v].append((wt, bi))
    for lst in per:
        lst.sort(reverse=True); lst[:] = lst[:4]
        total = sum(x for x, _ in lst) or 1
        w.i(len(lst))
        for wt, bi in lst: w.raw("if", bi, wt / total)
    w.save(f"{OUT}/core.bytes")
    print("core", len(verts), "verts", len(render), "render", len(tris) // 3, "tris", len(order), "bones")
    return len(verts)


def target_files():
    names = []
    for f in sorted(glob.glob(f"{SYS}/targets/macrodetails/**/*.target.gz", recursive=True)):
        if "baby" in f or "child" in f: continue
        names.append(os.path.relpath(f, f"{SYS}/targets")[:-10])
    for f in sorted(glob.glob(f"{SYS}/targets/breast/female-*.target.gz")):
        if "baby" in f or "child" in f: continue
        names.append(os.path.relpath(f, f"{SYS}/targets")[:-10])
    for _, _, _, spec in C.SLIDERS:
        for t in spec.split("|"):
            if not t: continue
            names.append(t)
            base = os.path.basename(t)
            if base.startswith("l-"): names.append(os.path.dirname(t) + "/r-" + base[2:])
    for shape, _ in C.HEAD_SHAPES:
        if shape != "none": names.append("head/" + shape)
    for unit in C.FACE_UNITS: names.append("expression/units/caucasian/" + unit)
    return list(dict.fromkeys(names))


def pack_targets():
    names = target_files()
    w = W(); w.s("BKT1"); w.i(len(names))
    big = 0
    for name in names:
        rows = []
        for line in gzip.open(f"{SYS}/targets/{name}.target.gz", "rt"):
            p = line.split()
            if len(p) != 4 or not p[0].isdigit(): continue
            d = [round(float(x) * 1000) for x in p[1:]]
            big = max(big, *map(abs, d))
            rows.append((int(p[0]), *[max(-32767, min(32767, x)) for x in d]))
        w.s(name); w.i(len(rows))
        w.b.write(b"".join(struct.pack("<Hhhh", *r) for r in rows))
    w.save(f"{OUT}/targets.bytes")
    print("targets", len(names), "largest delta (dm)", big / 1000)


def parse_mhclo(path):
    info = {"verts": [], "del": [], "scale": {}, "material": None, "obj": None, "zdepth": 50, "license": "CC0", "author": ""}
    status = ""
    for line in open(path, encoding="utf-8", errors="ignore"):
        p = line.split()
        if not p or p[0].startswith("#"):
            if line.startswith("# author"): info["author"] = line[8:].strip()
            if line.startswith("# license"): info["license"] = line[9:].strip()
            continue
        if status == "v" and re.match(r"^-?\d", p[0]):
            if len(p) == 1: info["verts"].append(((int(p[0]),) * 3, (1, 0, 0), (0, 0, 0)))
            else: info["verts"].append((tuple(map(int, p[0:3])), tuple(map(float, p[3:6])), tuple(map(float, p[6:9]))))
            continue
        if status == "d" and re.match(r"^\d", p[0]):
            seq, prev = False, 0
            for t in p:
                if t == "-": seq = True; continue
                v = int(t)
                if seq: info["del"] += list(range(prev, v + 1)); seq = False
                else: info["del"].append(v)
                prev = v
            continue
        k = p[0]
        if k == "verts": status = "v"
        elif k == "delete_verts": status = "d"
        elif k in ("x_scale", "y_scale", "z_scale"): info["scale"][k[0]] = (int(p[1]), int(p[2]), float(p[3]))
        elif k == "material": info["material"] = " ".join(p[1:])
        elif k == "obj_file": info["obj"] = " ".join(p[1:])
        elif k == "z_depth": info["zdepth"] = int(p[1])
        elif k == "license": info["license"] = p[1]
        elif k == "author": info["author"] = " ".join(p[1:])
    return info


def parse_mhmat(path):
    mat = {}
    if not path or not os.path.exists(path): return mat
    for line in open(path, encoding="utf-8", errors="ignore"):
        p = line.split(None, 1)
        if len(p) == 2: mat[p[0]] = p[1].strip()
    return mat


def find_texture(asset_dir, name):
    if not name: return None
    for cand in (os.path.join(asset_dir, name), os.path.join(asset_dir, os.path.basename(name))):
        if os.path.exists(cand): return cand
    hits = glob.glob(os.path.join(asset_dir, "**", os.path.basename(name)), recursive=True)
    return hits[0] if hits else None


def open_image(src):
    try: return Image.open(src)
    except Exception:
        # Bazı PNG'lerde PIL'in okuyamadığı metin blokları var; yalnız görüntü bloklarını bırak.
        data = open(src, "rb").read(); out = [data[:8]]; i = 8
        while i < len(data):
            n = struct.unpack(">I", data[i:i + 4])[0]; kind = data[i + 4:i + 8]
            if kind in (b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND"): out.append(data[i:i + 12 + n])
            i += 12 + n
        return Image.open(io.BytesIO(b"".join(out)))


def fill_transparent(im):
    """Saydam pikselleri komşu kumaş rengiyle doldurur (saydamlığı kullanılmayan giysiler için)."""
    rgba = im.convert("RGBA")
    alpha = rgba.getchannel("A")
    if alpha.getextrema()[0] >= 250: return rgba.convert("RGB")
    base = rgba.convert("RGB")
    # Küçültüp büyüterek opak renkleri boşluklara yay (önceden çarpılmış ortalama).
    filled = base.copy()
    for scale in (2, 4, 8, 16, 32, 64):
        w, h = max(1, base.width // scale), max(1, base.height // scale)
        pre = Image.composite(base, Image.new("RGB", base.size), alpha).resize((w, h), Image.BOX)
        a = alpha.resize((w, h), Image.BOX)
        avg = Image.new("RGB", (w, h))
        pp, ap = pre.load(), a.load(); out = avg.load()
        for y in range(h):
            for x in range(w):
                k = ap[x, y]
                if k > 8: out[x, y] = tuple(min(255, int(c * 255 / k)) for c in pp[x, y])
        mask = a.point(lambda v: 255 if v > 8 else 0).resize(base.size, Image.NEAREST)
        hole = alpha.point(lambda v: 255 if v < 128 else 0)
        take = Image.composite(mask, Image.new("L", base.size), hole)
        filled = Image.composite(avg.resize(base.size, Image.BILINEAR), filled, take)
        alpha = Image.composite(Image.new("L", base.size, 255), alpha, take)
        if alpha.getextrema()[0] >= 128: break
    return filled


def save_texture(src, dst_name, size, keep_alpha):
    im = open_image(src)
    has_alpha = keep_alpha and (im.mode in ("RGBA", "LA", "P") or "transparency" in im.info)
    if keep_alpha == "fill":
        im = fill_transparent(im); has_alpha = False
    im = im.convert("RGBA" if has_alpha else "RGB")
    if max(im.size) > size: im = im.resize((size, size), Image.LANCZOS)
    os.makedirs(f"{OUT}/Tex", exist_ok=True)
    im.save(f"{OUT}/Tex/{dst_name}.png", optimize=True)
    # Ortalama parlaklık (yeniden renklendirmede rengi korumak için), saydam pikseller hariç.
    small = im.resize((64, 64))
    px = list(small.getdata())
    lums = [(0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255 for p in px if not has_alpha or p[3] > 128]
    return has_alpha, (sum(lums) / len(lums) if lums else 0.5)


def find_asset(kind, folder):
    for root in (USR, SYS):
        hits = glob.glob(f"{root}/{kind}/{folder}/*.mhclo") or glob.glob(f"{root}/{kind}/{folder}/**/*.mhclo", recursive=True)
        if hits: return hits[0]
    return None


def pack_asset(slot, kind, folder, name, base_count, tex_size):
    path = find_asset(kind, folder)
    if not path: print("  EKSİK", kind, folder); return None
    d = os.path.dirname(path)
    info = parse_mhclo(path)
    verts, uvs, faces = read_obj(os.path.join(d, info["obj"]))
    if len(info["verts"]) < len(verts): print("  bağlama eksik", folder); return None
    render, tris = render_mesh(faces, uvs)
    mat = parse_mhmat(os.path.join(d, info["material"]) if info["material"] else None)
    aid = re.sub(r"[^a-z0-9_]", "_", folder.lower())
    tex = find_texture(d, mat.get("diffuseTexture"))
    alpha, lum = (False, 0.5)
    transparent = mat.get("transparent", "False").lower() == "true"
    if tex:
        keep = True if transparent or kind != "clothes" or slot in ("beard", "glasses") else "fill"
        try: alpha, lum = save_texture(tex, aid, tex_size, keep_alpha=keep)
        except Exception as error: print("  doku okunamadı", folder, error); tex = None
    if slot == "glasses": transparent = alpha
    color = [float(x) for x in mat.get("diffuseColor", "1 1 1").split()[:3]]

    w = W(); w.s("BKA1")
    w.i(len(verts))
    for (a, b, c), (wa, wb, wc), (ox, oy, oz) in info["verts"][:len(verts)]:
        if max(a, b, c) >= base_count: a = b = c = 0; wa, wb, wc = 1, 0, 0
        w.raw("iiiffffff", a, b, c, wa, wb, wc, ox, oy, oz)
    for axis in "xyz":
        s = info["scale"].get(axis)
        if s: w.raw("iif", *s)
        else: w.raw("iif", -1, -1, 1.0)
    write_mesh(w, render, tris)
    dele = sorted(set(v for v in info["del"] if v < base_count))
    w.i(len(dele)); w.b.write(struct.pack("<%di" % len(dele), *dele))
    w.save(f"{OUT}/A_{aid}.bytes")

    thumb = glob.glob(os.path.join(d, "*.thumb"))
    if thumb:
        os.makedirs(f"{OUT}/Thumb", exist_ok=True)
        t = Image.open(thumb[0]).convert("RGBA").resize((128, 128), Image.LANCZOS)
        t.save(f"{OUT}/Thumb/{aid}.png")
    return {"id": aid, "slot": slot, "name": name, "tex": aid if tex else "", "alpha": alpha or transparent,
            "cull": mat.get("backfaceCull", "True").lower() == "true" and not (alpha or transparent),
            "lum": round(lum, 3), "color": color, "transparent": transparent, "z": info["zdepth"], "license": info["license"],
            "author": info["author"], "source": folder}


def main():
    os.makedirs(OUT, exist_ok=True)
    base_count = pack_core()
    pack_targets()
    items = []
    sizes = {"hair": 1024, "top": 1024, "bottom": 1024, "dress": 1024, "shoes": 512, "hat": 512, "glasses": 512, "beard": 512}
    for slot, entries in C.SLOTS.items():
        kind = "hair" if slot == "hair" else "clothes"
        for folder, name in entries:
            it = pack_asset(slot, kind, folder, name, base_count, sizes[slot])
            if it: items.append(it)
    for i, folder in enumerate(sorted(os.listdir(f"{USR}/eyebrows"))):
        it = pack_asset("eyebrows", "eyebrows", folder, f"Kaş {i + 1}", base_count, 512)
        if it: items.append(it)
    for i, folder in enumerate(sorted(os.listdir(f"{USR}/eyelashes"))):
        it = pack_asset("eyelashes", "eyelashes", folder, f"Kirpik {i + 1}", base_count, 512)
        if it: items.append(it)
    for slot, kind, folder in (("eyes", "eyes", "high-poly"), ("teeth", "teeth", "teeth_base"), ("tongue", "tongue", "tongue01")):
        it = pack_asset(slot, kind, folder, slot, base_count, 512)
        if it: items.append(it)

    skins = []
    for f in sorted(glob.glob(f"{USR}/skins/young_*_*/")):
        key = os.path.basename(f.rstrip("/"))
        if "special" in key: continue
        png = [p for p in glob.glob(f + "*.png") if "diffuse" in p or len(glob.glob(f + "*.png")) == 1]
        if not png: continue
        _, lum = save_texture(png[0], "skin_" + key, 2048, keep_alpha=False)
        skins.append({"id": key, "lum": round(lum, 3)})
    eyes = []
    for f in sorted(glob.glob(f"{USR}/eyes/materials/*_eye.png")):
        key = os.path.basename(f)[:-8]
        save_texture(f, "eye_" + key, 256, keep_alpha=True)
        eyes.append(key)

    out = {"items": items, "skins": skins, "eyes": eyes,
           "sliders": [{"id": a, "name": b, "group": c, "targets": d} for a, b, c, d in C.SLIDERS],
           "headShapes": [{"id": a, "name": b} for a, b in C.HEAD_SHAPES]}
    with open(f"{OUT}/catalog.json", "w", encoding="utf-8") as fp: json.dump(out, fp, ensure_ascii=False, indent=0)
    print("items", len(items), "skins", len(skins), "eyes", len(eyes))
    lic = {}
    for it in items: lic.setdefault(it["license"], []).append(f"{it['source']} ({it['author'] or 'MakeHuman'})")
    with open(os.path.join(os.path.dirname(__file__), "../../Licenses/MakeHuman.md"), "w", encoding="utf-8") as fp:
        fp.write("# MakeHuman varlıkları\n\nTemel vücut, hedefler, iskelet, ciltler, gözler: MakeHuman system assets (CC0).\n"
                 "Saç ve kıyafetler MakeHuman topluluk paketlerinden; lisansları aşağıda. CC-BY olanlar için yazarlarına teşekkürler.\n\n")
        for k, v in sorted(lic.items()):
            fp.write(f"## {k}\n\n" + "\n".join("- " + x for x in sorted(v)) + "\n\n")


if __name__ == "__main__":
    main()
