"""Isla de The Library Quest: modela y renderiza el mapa de aventura. Todo es geometría y material procedural.

blender -b --factory-startup -P isla.py -- <carpeta de salida> [ancho] [muestras] [dia|noche|ambas]
"""
import bpy, bmesh, json, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]; WIDTH = int(args[1]) if len(args) > 1 else 1200
SAMPLES = int(args[2]) if len(args) > 2 else 32; WHICH = args[3] if len(args) > 3 else 'ambas'
os.makedirs(OUT, exist_ok=True)
random.seed(27); rng = np.random.default_rng(27)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; COL = scene.collection

# ── Trazado ───────────────────────────────────────────────────────────────
PLACES = {'start': (-8.35, -3.45), 'forest': (-6.2, -2.05), 'mountains': (-3.75, 1.2), 'city': (0.9, -1.55), 'library': (4.05, 1.35), 'realm': (7.0, -1.75)}
LEGS = [
    ('forest', [(-8.35, -3.45), (-7.7, -3.3), (-7.1, -2.6), (-6.2, -2.05)]),
    ('mountains', [(-6.2, -2.05), (-5.5, -1.5), (-5.6, -0.5), (-4.9, 0.5), (-3.75, 1.2)]),
    ('city', [(-3.75, 1.2), (-2.9, 0.7), (-1.75, 0.0), (-0.7, -0.35), (0.0, -1.0), (0.9, -1.55)]),
    ('library', [(0.9, -1.55), (2.1, -1.35), (2.7, -0.5), (3.2, 0.5), (4.05, 1.35)]),
    ('realm', [(4.05, 1.35), (5.1, 0.9), (5.5, 0.0), (6.2, -0.8), (7.0, -1.75)]),
]
RIVER = [(-2.35, 2.15), (-2.0, 1.2), (-1.75, 0.0), (-2.15, -1.3), (-1.65, -2.6), (-2.1, -4.0), (-1.9, -5.6)]

def catmull(pts, n=24):
    p = [np.array(q, float) for q in pts]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            a, b, c, d = p[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-2]])

ROADS = {k: catmull(v) for k, v in LEGS}
ROAD = np.concatenate(list(ROADS.values())); RIV = catmull(RIVER, 30)

# ── Terreno ───────────────────────────────────────────────────────────────
X0, X1, Y0, Y1 = -13.5, 13.5, -10.5, 11.0
NX, NY = (1100, 880) if WIDTH > 1300 else (760, 610)
xs = np.linspace(X0, X1, NX); ys = np.linspace(Y0, Y1, NY); X, Y = np.meshgrid(xs, ys)

def vnoise(x, y, seed):
    g = np.random.default_rng(seed).random((257, 257)); x = x + 1000.0; y = y + 1000.0
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - xi, y - yi
    u, v = u * u * u * (u * (6 * u - 15) + 10), v * v * v * (v * (6 * v - 15) + 10)
    xi %= 256; yi %= 256
    return (g[yi, xi] * (1 - u) + g[yi, xi + 1] * u) * (1 - v) + (g[yi + 1, xi] * (1 - u) + g[yi + 1, xi + 1] * u) * v
def fbm(x, y, f, octs, seed, ridged=False):
    s = 0; a = 1; t = 0
    for i in range(octs):
        n = vnoise(x * f, y * f, seed + i); n = 1 - abs(2 * n - 1) if ridged else n
        s = s + a * n; t += a; a *= .5; f *= 2.03
    return s / t
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def dist_to(line, x, y):
    """Distancia a una polilínea y posición (0 a 1) del punto más cercano."""
    best = np.full(x.shape, 1e9); where = np.zeros(x.shape)
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]; d = b - a; L = max(d @ d, 1e-9)
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / L, 0, 1)
        q = np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]); m = q < best
        best = np.where(m, q, best); where = np.where(m, (i + t) / (len(line) - 1), where)
    return best, where

wx = X + 1.1 * (fbm(X, Y, .45, 4, 5) - .5); wy = Y + 1.1 * (fbm(X, Y, .45, 4, 15) - .5)
ang = np.arctan2(wy / 5.0, wx / 9.3); rad = np.hypot(wx / 9.5, wy / 5.0)
edge = 1 + .07 * np.sin(3 * ang + .6) + .05 * np.sin(5 * ang + 2.1) + .16 * (fbm(X, Y, .8, 5, 25) - .5)
inland = (edge - rad) * 5.0                       # unidades aproximadas desde la costa
for ix, iy, ir in [(-10.6, 1.6, .75), (-11.2, .5, .4), (10.7, 2.9, .85), (9.9, -4.6, .6), (3.4, -6.2, .55), (-5.4, -6.1, .5)]:
    inland = np.maximum(inland, (ir * (1 + .5 * (fbm(X, Y, 1.7, 4, 33) - .5)) - np.hypot(X - ix, Y - iy)) * 1.6)
inland = np.maximum(inland, (1.35 * (1 + .4 * (fbm(X, Y, 1.7, 4, 34) - .5)) - np.hypot(X + 7.9, Y + 2.95)) * 1.6)
H = np.where(inland > 0, .30 * smooth(0, .8, inland) + .06 * np.minimum(inland, 3), -.9 * smooth(0, 2.6, -inland))
H += np.where(inland > 0, smooth(.1, 1.2, inland) * .34 * (fbm(X, Y, .75, 5, 45) - .42), 0)

def terrace(cx, cy, rx, ry, h, k=.35):
    global H
    d = np.hypot((X - cx) / rx, (Y - cy) / ry) + .22 * (fbm(X, Y, 1.4, 4, 55) - .5)
    H = H + h * (1 - smooth(1 - k * .5, 1 + k * .5, d)) * (inland > 0)
terrace(4.3, 2.4, 2.1, 1.75, .55); terrace(4.3, 2.65, 1.45, 1.1, .32); terrace(7.35, -1.2, 1.55, 1.35, .75, .3)

# Cordillera: conos con crestas, de mayor a menor
PEAKS = [(-3.7, 3.35, 2.75, 1.75), (-5.25, 3.0, 2.0, 1.45), (-2.2, 3.55, 2.0, 1.4), (-6.45, 2.35, 1.3, 1.1), (-4.55, 2.35, 1.35, 1.0), (-2.95, 2.45, 1.2, .95), (-.9, 3.7, 1.25, 1.1), (.2, 3.75, .75, .85), (-7.2, 1.7, .7, .8)]
mx = X + .35 * (fbm(X, Y, 1.3, 4, 65) - .5); my = Y + .35 * (fbm(X, Y, 1.3, 4, 75) - .5)
ridge = fbm(X, Y, 1.5, 6, 85, True); M = np.zeros_like(X)
for px, py, ph, pr in PEAKS:
    d = np.hypot(mx - px, my - py); a = np.arctan2(my - py, mx - px)
    rib = 1 + .13 * np.sin(a * 5 + px * 3 + d * 1.5) + .08 * np.sin(a * 9 + py * 5)
    M = np.maximum(M, ph * np.clip(1 - d / (pr * rib), 0, 1) ** 1.18 * (.62 + .5 * ridge))
H += M * smooth(-.1, .7, inland)

# Explanadas bajo los edificios, camino y río
def pad(cx, cy, r, soft, z=None):
    global H
    d = np.hypot(X - cx, Y - cy); w = 1 - smooth(r, r + soft, d); z = float(H[d < r].mean()) if z is None else z
    H = H * (1 - w) + z * w; return z
Z = {}
Z['forest'] = pad(-6.2, -1.35, .5, .35); Z['mountains'] = pad(-3.75, 1.2, .3, .3); Z['city'] = pad(.9, -1.2, 1.25, .45, .42)
Z['library'] = pad(4.3, 2.55, 1.15, .22); Z['realm'] = pad(7.4, -1.05, 1.1, .2); Z['start'] = pad(-8.45, -3.4, .3, .3, .2)
Z['mill'] = pad(2.75, -2.75, .22, .25); Z['ring'] = pad(-4.0, -3.2, .42, .3); Z['farm'] = pad(-.2, -3.1, .55, .4)
rd, _ = dist_to(ROAD, X, Y); vd, vt = dist_to(RIV, X, Y)
from_blur = H.copy()
for _ in range(14):
    from_blur[1:-1, 1:-1] = (from_blur[:-2, 1:-1] + from_blur[2:, 1:-1] + from_blur[1:-1, :-2] + from_blur[1:-1, 2:]) / 4
w = 1 - smooth(.06, .24, rd); H = H * (1 - w) + (from_blur - .012) * w
LAKE = np.hypot((X + 2.35) / 1.15, Y - 2.1); river_z = .40 - .39 * vt ** .8
width = .07 + .07 * vt; w = (1 - smooth(width, width + .3, vd)) * (inland > -.4)
H = H * (1 - w) + np.minimum(H, river_z - .07) * w
w = 1 - smooth(.3, .52, LAKE); H = H * (1 - w) + .30 * w

def height(x, y):
    fx = (x - X0) / (X1 - X0) * (NX - 1); fy = (y - Y0) / (Y1 - Y0) * (NY - 1); i, j = int(fx), int(fy); u, v = fx - i, fy - j
    return float((H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)
def at(field, x, y): return field[int(round((y - Y0) / (Y1 - Y0) * (NY - 1))), int(round((x - X0) / (X1 - X0) * (NX - 1)))]

gy, gx = np.gradient(H, ys, xs); slope = np.hypot(gx, gy)
FOREST = np.maximum.reduce([1 - smooth(.75, 1.15, np.hypot((X + 6.2) / 2.0, (Y + 1.35) / 1.65) + .5 * (fbm(X, Y, 1.2, 4, 95) - .5)),
    .8 * (1 - smooth(.6, 1.1, np.hypot((X - 2.2) / 1.2, (Y - 1.9) / 1.0) + .5 * (fbm(X, Y, 1.2, 4, 97) - .5))),
    .7 * (1 - smooth(.6, 1.1, np.hypot((X - 5.0) / 1.5, (Y + 2.9) / .7) + .5 * (fbm(X, Y, 1.2, 4, 99) - .5)))])

# ── Color por vértice ─────────────────────────────────────────────────────
def c(h): return np.array([((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)])
def blend(base, col, w): return base * (1 - w[..., None]) + np.asarray(col) * w[..., None]
n1, n2, n3 = fbm(X, Y, 1.1, 5, 105), fbm(X, Y, 5, 4, 115), fbm(X, Y, 16, 3, 125)
C = blend(np.ones(X.shape + (3,)) * c('#6f8238'), c('#93933f'), smooth(.4, .66, n1)); C = blend(C, c('#4f6b2e'), smooth(.52, .75, n2) * .8)
C = blend(C, c('#a98f4e'), smooth(.5, .7, fbm(X, Y, .6, 4, 135)) * .45); C = blend(C, c('#39481f'), FOREST * .8)
for k, (fx, fy, fw, fh, fa) in enumerate([(-.45, -3.35, .34, .26, .2), (.3, -3.3, .3, .3, -.1), (-.1, -2.85, .28, .16, .1), (1.75, -3.2, .34, .24, .3), (2.35, -3.4, .24, .3, .15), (3.35, -1.9, .3, .26, -.25), (3.4, -2.5, .26, .22, .1)]):
    u = (X - fx) * math.cos(fa) + (Y - fy) * math.sin(fa); v = -(X - fx) * math.sin(fa) + (Y - fy) * math.cos(fa)
    m = ((abs(u) < fw) & (abs(v) < fh) & (H > .1)).astype(float); row = .5 + .5 * np.sin(v * 95)
    C = blend(C, c(['#c9a545', '#8a7a35', '#7d5a32'][k % 3]) * (.75 + .35 * row[..., None]), m)
C = blend(C, c('#7d6a50'), smooth(.75, 1.25, slope + .35 * (n2 - .5))); C = blend(C, c('#5f5447'), smooth(1.3, 2.4, slope) * .7)
alt = smooth(.35, .8, M); C = blend(C, c('#746a5e') * (.8 + .5 * n2[..., None]), alt)
snow = smooth(1.15, 1.5, M + .55 * (n2 - .5) - .12 * np.maximum(slope - 1.6, 0)); C = blend(C, c('#eef1f4'), snow)
C = blend(C, c('#d6bd83'), (1 - smooth(.05, .17, H + .1 * (n2 - .5))) * (slope < .9))
C = blend(C, c('#b3905c') * (.85 + .3 * n3[..., None]), (1 - smooth(.055, .1, rd + .04 * (n3 - .5))) * (H > .03))
C = blend(C, c('#a48d6c') * (.8 + .4 * n3[..., None]), 1 - smooth(1.02, 1.12, np.hypot(X - .9, Y + 1.2)))
C = blend(C, c('#7f7355'), (1 - smooth(0, .07, vd - width)) * (inland > 0) * .8)
C = blend(C, c('#3a4a40'), smooth(0, .5, -H)); C *= (.86 + .28 * n3[..., None])

def grid_mesh(name, zz, color, attr2=None):
    me = bpy.data.meshes.new(name); n = NX * NY
    co = np.stack([X, Y, zz], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(n).reshape(NY, NX); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4).astype(np.int32)
    me.vertices.add(n); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update()
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([color.reshape(-1, 3), np.ones((n, 1))], 1).astype(np.float32).ravel())
    if attr2 is not None: b = me.attributes.new('foam', 'FLOAT', 'POINT'); b.data.foreach_set('value', attr2.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me); COL.objects.link(ob); return ob

# ── Materiales ────────────────────────────────────────────────────────────
MATS = {}
def mat(name, col='#888888', rough=.85, emit=0, metal=0, vary=.0, bump=0, scale=12):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; rgb = (*c(col), 1)
    b.inputs['Base Color'].default_value = rgb; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = rgb; b.inputs['Emission Strength'].default_value = emit
    if vary:
        info = nt.nodes.new('ShaderNodeObjectInfo'); hsv = nt.nodes.new('ShaderNodeHueSaturation'); r1 = nt.nodes.new('ShaderNodeMapRange'); r2 = nt.nodes.new('ShaderNodeMapRange')
        nt.links.new(info.outputs['Random'], r1.inputs[0]); nt.links.new(info.outputs['Random'], r2.inputs[0]); r1.inputs[3].default_value = .5 - vary * .18; r1.inputs[4].default_value = .5 + vary * .08
        r2.inputs[3].default_value = 1 - vary; r2.inputs[4].default_value = 1 + vary; nt.links.new(r1.outputs[0], hsv.inputs['Hue']); nt.links.new(r2.outputs[0], hsv.inputs['Value'])
        hsv.inputs['Color'].default_value = rgb; nt.links.new(hsv.outputs[0], b.inputs['Base Color'])
    if bump:
        tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 5
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .02
        nt.links.new(tc.outputs['Object'], no.inputs['Vector']); nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    MATS[name] = m; return m

def land_material():
    m = bpy.data.materials.new('tierra'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .92
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 26; no.inputs['Detail'].default_value = 8; no.inputs['Roughness'].default_value = .7
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .035
    nt.links.new(tc.outputs['Object'], no.inputs['Vector']); nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal']); nt.links.new(a.outputs[0], b.inputs['Base Color']); return m
def water_material(river=False):
    m = bpy.data.materials.new('agua'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .16; b.inputs['Specular IOR Level'].default_value = .5
    if river: b.inputs['Base Color'].default_value = (*c('#4b8c92'), 1)
    else: a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs[0], b.inputs['Base Color'])
    tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9 if river else 5; no.inputs['Detail'].default_value = 6
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .3; bp.inputs['Distance'].default_value = .05
    nt.links.new(tc.outputs['Object'], no.inputs['Vector']); nt.links.new(no.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal']); return m

land = grid_mesh('tierra', H, C); land.data.materials.append(land_material())
depth = -H; S = blend(np.ones(X.shape + (3,)) * c('#5fa39b'), c('#2c6f78'), smooth(.03, .28, depth)); S = blend(S, c('#17414f'), smooth(.25, .6, depth)); S = blend(S, c('#0d2835'), smooth(.55, .9, depth))
S *= (.9 + .25 * fbm(X, Y, .9, 4, 145))[..., None]
foam = np.maximum(1 - smooth(.012, .035, depth), (1 - smooth(.0, .012, abs(depth - .085 - .05 * (n2 - .5)))) * .7 * smooth(.35, .6, n2)); S = blend(S, c('#e6eee6'), np.clip(foam, 0, 1) * (depth > -.05))
sea = grid_mesh('mar', np.zeros_like(X), S); sea.data.materials.append(water_material())

def ribbon():
    bm = bmesh.new(); prev = None
    for i, p in enumerate(RIV):
        if at(inland, *p) < .12: break
        t = i / (len(RIV) - 1); d = RIV[min(i + 1, len(RIV) - 1)] - RIV[max(i - 1, 0)]; d = d / np.linalg.norm(d); n = np.array([-d[1], d[0]]) * (.16 + .09 * t)
        z = max(.40 - .39 * t ** .8 - .018, .004); a, b = bm.verts.new((*(p + n), z)), bm.verts.new((*(p - n), z))
        if prev: bm.faces.new((prev[0], a, b, prev[1]))
        prev = (a, b)
    me = bpy.data.meshes.new('rio'); bm.to_mesh(me); ob = bpy.data.objects.new('rio', me); COL.objects.link(ob); me.materials.append(water_material(True))
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1, depth=.02, location=(-2.35, 2.1, .372)); l = bpy.context.object; l.scale = (.56, .49, 1); l.data.materials.append(me.materials[0])
ribbon()

# ── Constructor de edificios ──────────────────────────────────────────────
class Build:
    def __init__(s, name): s.name = name; s.bm = bmesh.new(); s.mats = []
    def slot(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def poly(s, vs, fs, m, M=None, flat=True):
        M = M or Matrix(); v = [s.bm.verts.new(M @ Vector(p)) for p in vs]; k = s.slot(m)
        for f in fs: q = s.bm.faces.new([v[i] for i in f]); q.material_index = k; q.smooth = not flat
    def box(s, x, y, z, w, d, h, m, rot=0):
        a, b = w / 2, d / 2; v = [(i, j, k) for k in (0, h) for i, j in ((-a, -b), (a, -b), (a, b), (-a, b))]
        s.poly(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z'))
    def gable(s, x, y, z, w, d, h, m, rot=0, over=.03):
        a, b = w / 2 + over, d / 2 + over; v = [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-a, 0, h), (a, 0, h)]
        s.poly(v, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)], m, Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z'))
    def cone(s, x, y, z, r0, r1, h, m, n=16, smooth_=False):
        ring = lambda r, k: [(r * math.cos(2 * math.pi * i / n + math.pi / n), r * math.sin(2 * math.pi * i / n + math.pi / n), k) for i in range(n)]
        if r1 > 0: s.poly(ring(r0, 0) + ring(r1, h), [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))], m, Matrix.Translation((x, y, z)), not smooth_)
        else: s.poly(ring(r0, 0) + [(0, 0, h)], [(i, (i + 1) % n, n) for i in range(n)], m, Matrix.Translation((x, y, z)), not smooth_)
    def dome(s, x, y, z, r, m, squash=1, n=24, k=8):
        v, f = [], []
        for j in range(k):
            a = j / k * math.pi / 2; v += [(r * math.cos(a) * math.cos(2 * math.pi * i / n), r * math.cos(a) * math.sin(2 * math.pi * i / n), r * squash * math.sin(a)) for i in range(n)]
        for j in range(k - 1): f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
        v.append((0, 0, r * squash)); f += [((k - 1) * n + i, (k - 1) * n + (i + 1) % n, k * n) for i in range(n)]
        s.poly(v, f, m, Matrix.Translation((x, y, z)), False)
    def tower(s, x, y, z, r, h, wall, roof, n=14, roof_h=2.6, windows=2, crown=True):
        s.cone(x, y, z - .3, r * 1.12, r, h + .3, wall, n)
        if crown: s.cone(x, y, z + h, r * 1.2, r * 1.25, r * .4, wall, n)
        if roof: s.cone(x, y, z + h + (r * .4 if crown else 0), r * 1.4, 0, r * roof_h, roof, n)
        else: s.merlons(x, y, z + h + r * .4, r * 1.15, n, r, wall)
        for i in range(windows): s.box(x + r * (.3 if i % 2 else -.25), y - r * 1.01, z + h * (.38 + .3 * i), r * .26, r * .14, r * .55, GLOW)
    def merlons(s, x, y, z, r, n, size, m):
        for i in range(0, n, 2): a = 2 * math.pi * i / n; s.box(x + r * math.cos(a), y + r * math.sin(a), z, size * .3, size * .3, size * .32, m, a)
    def wall(s, a, b, z, h, t, m):
        a, b = Vector(a), Vector(b); d = b - a; L = d.length; r = math.atan2(d.y, d.x); mid = (a + b) / 2; s.box(mid.x, mid.y, z - .3, L, t, h + .3, m, r)
        k = max(2, int(L / .075)); q = Vector((-d.y, d.x)).normalized() * -t * .32
        for i in range(k): p = a + d * ((i + .5) / k) + q; s.box(p.x, p.y, z + h, .036, t * .35, .035, m, r)
    def flag(s, x, y, z, h, m, k=1):
        s.box(x, y, z, .012, .012, h, WOOD); s.poly([(0, 0, h), (.17 * k, .02, h - .045), (0, 0, h - .1)], [(0, 1, 2)], m, Matrix.Translation((x, y, z)))
    def done(s, x=0, y=0, z=0, rot=0, scale=1, link=True):
        me = bpy.data.meshes.new(s.name); bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); s.bm.to_mesh(me)
        for m in s.mats: me.materials.append(m)
        if not link: return me
        return place(me, x, y, z, rot, scale)
def place(me, x, y, z, rot=0, scale=1):
    ob = bpy.data.objects.new(me.name, me); ob.location = (x, y, z); ob.rotation_euler[2] = rot; ob.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale; COL.objects.link(ob); return ob

GLOW = mat('ventana', '#ffb347', emit=3); WOOD = mat('madera', '#5b3d24', bump=.4); STONE = mat('piedra', '#b7a78a', bump=.5, scale=30); DARK = mat('piedra oscura', '#857a69', bump=.6, scale=25)
PALE = mat('marmol', '#ded0b0', .6, bump=.2, scale=20); PLASTER = mat('revoque', '#d8c39a', vary=.12); RED = mat('teja', '#9a4a30', vary=.25); BLUE = mat('pizarra', '#3d5568', .55); COPPER = mat('cobre', '#5b9384', .45, bump=.2)
WINE = mat('vino', '#7a2b30', .6); GOLD = mat('oro', '#d9a441', .3, metal=.9); SAIL = mat('vela', '#e8dcbd'); BANNER = mat('estandarte', '#a3322b')

# ── Bosque ────────────────────────────────────────────────────────────────
def conifer(seed):
    r = random.Random(seed); b = Build('pino'); b.cone(0, 0, -.03, .022, .016, .12, WOOD, 6); m = mat('pino', '#3a5f35', vary=.35); L = 5
    for i in range(L):
        n = 11; z = .07 + i * .082; rad = .135 * (1 - i / (L + .7)); v = []
        for k in range(n * 2): a = math.pi * k / n; q = rad * (1 if k % 2 else .68) * r.uniform(.88, 1.12); v.append((q * math.cos(a), q * math.sin(a), z - (.02 if k % 2 else 0)))
        v.append((0, 0, z + .16)); b.poly(v, [(k, (k + 1) % (2 * n), 2 * n) for k in range(2 * n)], m)
    return b.done(link=False)
def leafy(seed, name, col):
    r = random.Random(seed); b = Build(name); b.cone(0, 0, -.03, .026, .016, .17, WOOD, 7); m = mat(name, col, vary=.2)
    for i in range(7):
        a = i * 2.4; q = 0 if i == 0 else .075; rad = r.uniform(.07, .1) if i else .115; t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=2, radius=rad)
        off = Vector((q * math.cos(a), q * math.sin(a), .22 + (r.uniform(-.03, .06) if i else .05)))
        vs = [v.co * r.uniform(.86, 1.14) + off for v in t.verts]; b.poly(vs, [[v.index for v in f.verts] for f in t.faces], m); t.free()
    return b.done(link=False)
PINES = [conifer(i) for i in range(4)]; OAKS = [leafy(10 + i, 'roble', '#66802f') for i in range(3)]; AUTUMN = [leafy(20 + i, 'otoño', '#a8822f') for i in range(2)]
def rock(seed):
    r = random.Random(seed); t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=2, radius=.07); b = Build('roca'); vs = [Vector((v.co.x * 1.2, v.co.y, v.co.z * .8)) * r.uniform(.75, 1.2) for v in t.verts]
    b.poly(vs, [[v.index for v in f.verts] for f in t.faces], mat('roca', '#8a7d6b', vary=.2)); t.free(); return b.done(link=False)
ROCKS = [rock(i) for i in range(4)]

KEEP = [(-6.2, -1.35, .42), (-3.75, 1.2, .3), (.9, -1.2, 1.35), (4.3, 2.4, 1.35), (7.4, -1.05, 1.25), (-8.45, -3.4, .42), (2.75, -2.75, .3), (-4, -3.2, .5), (-.1, -3.1, .85), (2.05, -3.3, .55), (3.4, -2.2, .5)]
def scatter(n, density, protos, smin, smax, gap=.0):
    grid = {}; done = 0
    for _ in range(n):
        x, y = random.uniform(-9.7, 9.7), random.uniform(-5.6, 5.4); p = density(x, y)
        if random.random() > p: continue
        z = height(x, y)
        if z < .1 or at(slope, x, y) > 1.05 or at(rd, x, y) < .15 or at(vd, x, y) < .27 or at(LAKE, x, y) < .62 or any(math.hypot(x - a, y - b) < q for a, b, q in KEEP): continue
        k = (int(x / gap), int(y / gap)) if gap else None
        if gap and any(math.hypot(x - a, y - b) < gap for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in grid.get((k[0] + i, k[1] + j), ())): continue
        if gap: grid.setdefault(k, []).append((x, y))
        place(random.choice(protos), x, y, z - .01, random.uniform(0, 6.28), random.uniform(smin, smax)); done += 1
    return done
print('arboles', scatter(26000, lambda x, y: at(FOREST, x, y) * (1 if x < 0 else .7), PINES * 3 + OAKS + AUTUMN[:1], .8, 1.35, .125),
      scatter(9000, lambda x, y: .75 * smooth(.56, .68, at(n1, x, y)) * (at(M, x, y) < .2), OAKS * 3 + AUTUMN + PINES[:1], .7, 1.1, .17),
      scatter(9000, lambda x, y: .5 * float(.05 < at(M, x, y) < .75), PINES, .55, .95, .14), scatter(900, lambda x, y: .4, ROCKS, .4, 1.2))

# El Árbol de las Historias
def story_tree():
    b = Build('arbol'); b.cone(0, 0, -.08, .2, .09, .5, WOOD, 9, True); r = random.Random(5)
    for i in range(6): a = i * 1.05; b.poly([(.16 * math.cos(a - .25), .16 * math.sin(a - .25), .12), (.16 * math.cos(a + .25), .16 * math.sin(a + .25), .12), (.36 * math.cos(a), .36 * math.sin(a), -.03)], [(0, 1, 2)], WOOD)
    m = mat('copa', '#c08a35', bump=.3)
    for i in range(75):
        a = i * 2.4; q = .52 * math.sqrt(i / 75); t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=2, radius=r.uniform(.085, .13)); off = Vector((q * math.cos(a), q * math.sin(a), 1.0 - q * q * 1.35 + r.uniform(-.07, .05)))
        b.poly([v.co * r.uniform(.85, 1.15) + off for v in t.verts], [[v.index for v in f.verts] for f in t.faces], m); t.free()
    b.box(0, -.185, .0, .1, .06, .17, GLOW)
    for i in range(9): a = i * .7; q = .3 + .13 * (i % 3); b.box(q * math.cos(a), q * math.sin(a) - .12, .5 + .06 * (i % 3), .03, .03, .045, GLOW)
    b.done(-6.2, -1.35, Z['forest'], 0, 1.25)
story_tree()

# Santuario al pie de la cordillera, con escalinata y braseros
b = Build('santuario'); b.box(0, 0, -.1, .5, .4, .16, DARK); b.box(0, .02, .06, .38, .28, .03, STONE)
for x in (-.15, -.05, .05, .15): b.cone(x, -.1, .09, .02, .017, .2, PALE, 8)
b.box(0, .08, .09, .34, .1, .2, STONE); b.box(0, .02, .29, .42, .32, .03, PALE); b.gable(0, .02, .32, .4, .3, .12, BLUE); b.box(0, .02, .1, .07, .04, .13, GLOW)
for x in (-.33, .33): b.cone(x, -.2, -.05, .03, .04, .14, DARK, 8); b.cone(x, -.2, .09, .035, 0, .08, GLOW, 8)
b.done(-3.75, 1.45, Z['mountains'], 0, 1.15)
b = Build('observatorio'); b.cone(0, 0, -.35, .2, .17, .6, STONE, 14); b.dome(0, 0, .25, .18, COPPER); b.box(0, -.17, .05, .05, .04, .09, GLOW); b.poly([(0, 0, 0), (.02, 0, 0), (.02, .02, 0), (0, .02, 0), (.1, -.24, .2), (.13, -.24, .2)], [(0, 1, 5, 4)], GOLD, Matrix.Translation((0, -.05, .33)))
b.done(-5.0, 1.75, height(-5.0, 1.75), 0, 1.15)

# Ciudad de los Sabios
def house(b, x, y, z, w, d, h, rot, roof): b.box(x, y, z - .08, w, d, h + .08, PLASTER, rot); b.gable(x, y, z + h, w, d, d * .62, roof, rot); M_ = Matrix.Rotation(rot, 4, 'Z'); q = M_ @ Vector((w * .22, -d / 2 - .002, 0)); b.box(x + q.x, y + q.y, z + h * .45, .032, .012, .042, GLOW, rot); q = M_ @ Vector((-w * .22, -d / 2 - .002, 0)); b.box(x + q.x, y + q.y, z + h * .45, .032, .012, .042, GLOW, rot)
b = Build('ciudad'); R = 1.12; N = 10; pts = [(R * math.cos(2 * math.pi * (i + .5) / N - math.pi / 2), R * .92 * math.sin(2 * math.pi * (i + .5) / N - math.pi / 2)) for i in range(N)]
for i in range(N): b.tower(*pts[i], 0, .085, .34, STONE, BLUE if i in (0, N - 1) else None, windows=1)
for i in range(N):
    p, q = pts[i], pts[(i + 1) % N]
    if i == N - 1: b.wall(p, (p[0] + (q[0] - p[0]) * .32, p[1]), 0, .24, .07, STONE); b.wall((p[0] + (q[0] - p[0]) * .68, p[1]), q, 0, .24, .07, STONE); b.box(0, p[1], .19, .3, .1, .13, STONE); b.gable(0, p[1], .32, .3, .1, .09, BLUE)
    else: b.wall(p, q, 0, .24, .07, STONE)
r = random.Random(9); taken = []
for _ in range(900):
    a, q = r.uniform(0, 6.28), .95 * math.sqrt(r.random()); x, y = q * math.cos(a), q * .9 * math.sin(a)
    if math.hypot(x, y - .1) < .34 or (abs(x) < .09 and y < 0) or any(math.hypot(x - i, y - j) < .205 for i, j in taken): continue
    taken.append((x, y)); house(b, x, y, 0, r.uniform(.15, .2), r.uniform(.12, .145), r.uniform(.12, .24), a + math.pi / 2 + r.uniform(-.2, .2), r.choice([RED, RED, RED, BLUE]))
b.box(0, .12, -.05, .42, .34, .12, STONE); b.tower(0, .14, .07, .15, .95, PALE, None, 16, windows=0, crown=True); b.cone(0, .14, 1.06, .13, .13, .14, PALE, 16); b.dome(0, .14, 1.2, .16, COPPER, 1.15); b.cone(0, .14, 1.36, .02, 0, .2, GOLD, 8)
for k in range(4): b.box(.04 * (-1) ** k, -.012, .3 + k * .2, .04, .03, .09, GLOW)
for x in (-.19, .19): b.tower(x, .1, .05, .06, .45, PALE, BLUE, windows=1)
b.done(.9, -1.2, Z['city'])

# Biblioteca Antigua
b = Build('biblioteca')
for i in range(5): b.box(0, -.06 + i * .02, -.12 + i * .045, 1.9 - i * .1, 1.25 - i * .09, .05, STONE)
z = .1; b.box(0, .05, z, 1.25, .72, .52, PALE); b.box(0, .05, z + .52, 1.33, .8, .05, STONE)
for s_ in (-1, 1):
    b.box(s_ * .72, .1, z, .34, .6, .42, PALE); b.gable(s_ * .72, .1, z + .42, .6, .34, .16, WINE, math.pi / 2); b.tower(s_ * .86, -.3, z, .1, .78, PALE, WINE, 14, 3, 2)
    for k in range(3): b.box(s_ * (.24 + .15 * k), -.315, z + .14, .055, .02, .24, GLOW)
    b.box(s_ * .72, -.205, z + .12, .08, .02, .18, GLOW); b.cone(s_ * .42, -.62, -.02, .05, .04, .14, DARK, 8); b.cone(s_ * .42, -.62, .12, .045, 0, .1, GLOW, 8)
b.box(0, -.38, z - .02, .7, .24, .04, STONE)
for i in range(6): b.cone(-.29 + i * .116, -.46, z, .03, .025, .47, PALE, 10)
b.box(0, -.38, z + .47, .74, .26, .06, PALE); b.gable(0, -.38, z + .53, .74, .26, .001, PALE); b.poly([(-.38, -.13, 0), (.38, -.13, 0), (0, -.13, .2), (-.38, .3, 0), (.38, .3, 0), (0, .3, .2)], [(0, 1, 2), (0, 2, 5, 3), (1, 4, 5, 2)], WINE, Matrix.Translation((0, -.38, z + .53)))
b.box(0, -.3, z, .13, .06, .3, GLOW); b.cone(0, .08, z + .57, .36, .34, .2, PALE, 24)
for i in range(12): a = 2 * math.pi * i / 12; b.box(.345 * math.cos(a), .08 + .345 * math.sin(a), z + .61, .045, .045, .11, GLOW, a)
b.cone(0, .08, z + .77, .385, .385, .035, STONE, 24); b.dome(0, .08, z + .8, .35, COPPER, 1.05); b.cone(0, .08, z + 1.15, .07, .06, .12, PALE, 12); b.cone(0, .08, z + 1.27, .08, 0, .22, GOLD, 12)
for i in range(7): b.box(0, -.72 - i * .055, .0 - i * .045, .5, .07, .05, STONE)
b.done(4.3, 2.55, Z['library'], 0, 1.12)

# Reino de los Lectores
b = Build('castillo'); cor = [(-.82, -.62), (.82, -.62), (.92, .3), (.45, .72), (-.45, .72), (-.92, .3)]
for i, p in enumerate(cor): b.tower(*p, 0, .135, .62, STONE, WINE, 14, 2.7, 2)
for i in range(6):
    p, q = cor[i], cor[(i + 1) % 6]
    if i == 0: b.wall(p, (-.2, -.62), 0, .4, .1, STONE); b.wall((.2, -.62), q, 0, .4, .1, STONE)
    else: b.wall(p, q, 0, .4, .1, STONE)
for x in (-.2, .2): b.tower(x, -.64, 0, .1, .55, STONE, WINE, 14, 2.4, 1)
b.box(0, -.62, .27, .3, .12, .2, STONE); b.box(0, -.66, 0, .15, .05, .2, WOOD); b.box(0, .12, -.05, .8, .55, .62, STONE); b.gable(0, .12, .57, .8, .55, .3, WINE)
for x in (-.28, -.1, .1, .28): b.box(x, -.16, .2, .06, .02, .22, GLOW)
for x, y, q, h in [(-.4, -.12, .11, .95), (.4, -.12, .11, .95), (-.38, .38, .12, 1.15), (.38, .38, .12, 1.15)]: b.tower(x, y, 0, q, h, PALE, WINE, 14, 3, 2)
b.tower(0, .25, .3, .19, 1.35, PALE, WINE, 16, 3, 3); b.flag(0, .25, 2.2, .35, BANNER, 1.5)
for x, y in ((-.82, -.62), (.82, -.62)): b.flag(x, y, 1.0, .22, BANNER)
for x in (-.36, .36): b.poly([(-.05, 0, 0), (.05, 0, 0), (.05, 0, -.24), (0, 0, -.29), (-.05, 0, -.24)], [(0, 1, 2, 3, 4)], BANNER, Matrix.Translation((x * 1.45, -.68, .38)))
b.done(7.4, -1.05, Z['realm'], 0, 1.18)

# Detalles: campamento, puente, molino, menhires, granja, faro, barcos
b = Build('campamento'); b.poly([(-.17, -.13, 0), (.17, -.13, 0), (.17, .13, 0), (-.17, .13, 0), (-.17, 0, .22), (.17, 0, .22)], [(0, 1, 5, 4), (2, 3, 4, 5), (3, 0, 4), (1, 2, 5)], mat('lona', '#c58a4f')); b.cone(.3, -.12, 0, .045, .05, .025, DARK, 9); b.cone(.3, -.12, .02, .032, 0, .1, mat('fuego', '#ff8a2b', emit=9), 7); b.box(.3, .08, 0, .14, .04, .04, WOOD); b.flag(-.24, -.1, 0, .32, BANNER); b.done(-8.5, -3.2, height(-8.5, -3.2), .15, 1.25)
b = Build('puente'); n = 9; hz = .24
for i in range(n): t = (i / (n - 1) - .5); b.box(t * .8, 0, hz * (1 - 4 * t * t * .55) - .04, .8 / n + .01, .19, .05, STONE); [b.box(t * .8, s_ * .09, hz * (1 - 4 * t * t * .55), .8 / n + .01, .025, .055, DARK) for s_ in (-1, 1)]
for x in (-.14, .14): b.box(x, 0, -.2, .06, .18, .38, DARK)
k = int(np.argmin(np.hypot(ROAD[:, 0] + 1.8, ROAD[:, 1]))); d = ROAD[k + 3] - ROAD[k - 3]; b.done(ROAD[k][0], ROAD[k][1], .27, math.atan2(d[1], d[0]), 1.05)
b = Build('molino'); b.cone(0, 0, -.05, .1, .07, .38, PLASTER, 12); b.cone(0, 0, .33, .095, 0, .13, RED, 12); b.box(0, -.09, .05, .04, .03, .08, GLOW)
for i in range(4): b.poly([(-.008, 0, 0), (.055, 0, .04), (.055, 0, .3), (-.008, 0, .3)], [(0, 1, 2, 3)], SAIL, Matrix.Translation((0, -.115, .34)) @ Matrix.Rotation(i * math.pi / 2 + .4, 4, 'Y'))
b.done(2.75, -2.75, Z['mill'], .3, 1.15)
b = Build('menhires')
for i in range(9): a = 2 * math.pi * i / 9; b.box(.3 * math.cos(a), .3 * math.sin(a), -.04, .06, .045, .2 + .06 * (i % 3), DARK, a)
b.box(0, 0, -.03, .14, .1, .07, STONE); b.done(-4, -3.2, Z['ring'], 0, 1.1)
b = Build('granja'); r = random.Random(3)
for x, y in ((.05, .3), (-.3, .28), (.32, .22)): house(b, x, y, 0, .2, .14, .13, r.uniform(-.4, .4), RED)
b.done(-.1, -2.9, Z['farm'])
b = Build('faro'); b.cone(0, 0, -.1, .1, .065, .55, PALE, 14); b.cone(0, 0, .45, .085, .085, .025, DARK, 14); b.cone(0, 0, .475, .05, .05, .08, mat('luz', '#ffd27a', emit=10), 12); b.cone(0, 0, .555, .08, 0, .09, RED, 14); b.done(9.9, -4.55, height(9.9, -4.55), 0, 1.15)
b = Build('barco'); b.poly([(-.2, 0, .07), (-.1, -.065, .06), (.12, -.06, .06), (.23, 0, .1), (.12, .06, .06), (-.1, .065, .06), (-.13, 0, -.03), (.13, 0, -.03)], [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6), (0, 5, 4, 3, 2, 1)], WOOD); b.box(0, 0, .05, .014, .014, .4, WOOD)
b.poly([(-.12, .02, .14), (.13, .02, .14), (.1, -.04, .27), (.11, .02, .4), (-.1, .02, .4), (-.11, -.04, .27)], [(0, 1, 2, 5), (5, 2, 3, 4)], SAIL); ship = b.done(link=False)
for x, y, a in ((-9.6, -4.6, .4), (-10.2, 4.1, -.5), (5.9, -5.7, 2.9), (9.9, .4, 1.2), (1.0, 6.3, .2)): place(ship, x, y, .0, a, 1.2)

# ── Cámara y proyección ───────────────────────────────────────────────────
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); COL.objects.link(cam); scene.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 21; cam.data.clip_end = 200
T = math.radians(47); target = Vector((-.1, .1, .4)); cam.rotation_euler = (T, 0, 0); cam.location = target + Vector((0, -math.sin(T), math.cos(T))) * 60
ASPECT = .56; scene.render.resolution_x = WIDTH; scene.render.resolution_y = int(WIDTH * ASPECT); scene.render.resolution_percentage = 100
bpy.context.view_layer.update()
def project(x, y, z=None):
    p = world_to_camera_view(scene, cam, Vector((x, y, height(x, y) if z is None else z))); return [round(p.x * 1000, 1), round((1 - p.y) * 560, 1)]
tops = {'forest': (-6.2, -1.35, Z['forest'] + .75), 'mountains': (-3.75, 3.0, 1.6), 'city': (.9, -1.2, .8), 'library': (4.3, 2.55, Z['library'] + .6), 'realm': (7.4, -1.05, Z['realm'] + .8)}
json.dump({'legs': {k: [project(*p) for p in v[::4]] + [project(*v[-1])] for k, v in ROADS.items()}, 'places': {k: project(*v) for k, v in PLACES.items()}, 'centers': {k: project(*v) for k, v in tops.items()}}, open(os.path.join(OUT, 'isla.json'), 'w'))

# ── Luz y render ──────────────────────────────────────────────────────────
sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); COL.objects.link(sun); sun.data.angle = math.radians(2.5)
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; bg = world.node_tree.nodes['Background']
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.samples = SAMPLES; cy.use_denoising = True; cy.max_bounces = 5
p = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        p.compute_device_type = kind; p.get_devices()
        for d in p.devices: d.use = d.type == kind
        if any(d.use for d in p.devices): cy.device = 'GPU'; break
    except TypeError: pass
scene.view_settings.view_transform = 'AgX'; scene.render.image_settings.file_format = 'PNG'
def shoot(name, energy, color, rot, sky, strength, exposure, look, glow):
    sun.data.energy = energy; sun.data.color = color; sun.rotation_euler = [math.radians(a) for a in rot]; bg.inputs[0].default_value = (*sky, 1); bg.inputs[1].default_value = strength
    scene.view_settings.exposure = exposure; scene.view_settings.look = look
    for n, k in (('ventana', 1), ('fuego', 3), ('luz', 3)): MATS[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = glow * k
    scene.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
if WHICH in ('dia', 'ambas'): shoot('dia', 4.6, (1, .82, .58), (52, 0, -58), (.42, .55, .75), .55, .15, 'AgX - Medium High Contrast', 3)
if WHICH in ('noche', 'ambas'): shoot('noche', .55, (.5, .68, 1), (45, 0, 40), (.10, .16, .28), .5, .2, 'AgX - Medium High Contrast', .5)
print('LISTO', cy.device)
