"""El pinball en 3D: blender -b --factory-startup --python scripts/blender/pinball.py -- <carpeta> [modelo,piso]

Necesita antes <carpeta>/piso.png (python scripts/blender/pinball_piso.py <carpeta>/piso.png). Deja:
- pinball.glb: la mesa y todo lo que se mueve (un nodo por cosa), con el color y la luz en los vértices.
- piso-luz.png: el dibujo del piso con las sombras y los neones de la mesa ya horneados.
Después el piso va a webp en public/escritorio/pinball-piso.webp, y el modelo con
  npx -y @gltf-transform/cli meshopt <carpeta>/pinball.glb public/escritorio/pinball.glb --quantize-position 14 --quantize-color 8
Las medidas salen de src/escritorio/juegos/mesa.json, las mismas que usa la física. En la mesa: x a la
derecha, y para abajo; en Blender, (x - 50, -y, altura).
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
AQUI = os.path.dirname(os.path.abspath(__file__))
_a = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(_a[0]); QUE = (_a[1] if len(_a) > 1 else 'modelo,piso').split(',')
M = json.load(open(os.path.join(AQUI, '../../src/escritorio/juegos/mesa.json'), encoding='utf8'))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
S = bpy.context.scene; random.seed(7)
ROJO, AM, VE, CR, NE, CEL, ROSA, VIO = '#ff004a', '#ffe600', '#7dff6a', '#f9f2e8', '#15121f', '#39d5ff', '#ff2d8a', '#6a3ad0'
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
P = lambda x, y, z=0: Vector((x - 50, -y, z))

class Nodo:
    """Una malla que sale sola. Cada cara guarda su color y cuánto brilla sola (0 = nada, 1 = neón)."""
    def __init__(s, nombre, centro=(0, 0, 0)): s.nombre, s.centro, s.v, s.f, s.c, s.e = nombre, Vector(centro), [], [], [], []
    def bm(s, bm, color, brillo=0, m=None):
        n = len(s.v); bm.verts.index_update()
        s.v += [(m @ v.co if m else v.co.copy()) for v in bm.verts]
        giro = m is not None and m.determinant() < 0
        for f in bm.faces:
            i = [n + v.index for v in f.verts]; s.f.append(i[::-1] if giro else i); s.c.append(color(f) if callable(color) else color); s.e.append(brillo)
        bm.free()
def T(p, rot=(0, 0, 0), esc=(1, 1, 1)):
    from mathutils import Euler
    return Matrix.Translation(Vector(p)) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*esc, 1))
def caja(n, p, t, color, bisel=0, rot=(0, 0, 0), brillo=0, seg=1):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1, matrix=Matrix.Diagonal((*t, 1)))
    if bisel: bmesh.ops.bevel(b, geom=b.edges[:], offset=bisel, segments=seg, affect='EDGES', profile=.5)
    n.bm(b, color, brillo, T(p, rot))
def cil(n, p, r, h, color, lados=20, r2=None, rot=(0, 0, 0), brillo=0, bisel=0, esc=(1, 1, 1)):
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=lados, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bisel: bmesh.ops.bevel(b, geom=[e for e in b.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5], offset=bisel, segments=2, affect='EDGES', profile=.5)
    n.bm(b, color, brillo, T(p, rot, esc))
def bola(n, p, r, color, a=14, b_=9, esc=(1, 1, 1), brillo=0, rot=(0, 0, 0)):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=a, v_segments=b_, radius=r); n.bm(b, color, brillo, T(p, rot, esc))
def toro(n, p, R, r, color, lados=20, l2=6, rot=(0, 0, 0), brillo=0, desde=0, hasta=2 * math.pi, esc=(1, 1, 1)):
    tubo(n, [T(p, rot, esc) @ Vector((math.cos(a) * R, math.sin(a) * R, 0)) for a in [desde + (hasta - desde) * k / lados for k in range(lados + 1)]], r, color, l2, brillo)
def tubo(n, pts, r, color, l2=6, brillo=0):
    b = bmesh.new(); an = []
    for i, p in enumerate(pts):
        p = Vector(p); d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); w = u.cross(d)
        rr = r(i / (len(pts) - 1)) if callable(r) else r
        an.append([b.verts.new(p + (u * math.cos(t) + w * math.sin(t)) * rr) for t in [2 * math.pi * k / l2 for k in range(l2)]])
    for A, B in zip(an, an[1:]):
        for k in range(l2): b.faces.new((A[k], A[(k + 1) % l2], B[(k + 1) % l2], B[k]))
    b.faces.new(an[0][::-1]); b.faces.new(an[-1]); bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); n.bm(b, color, brillo)
def losa(n, pts, z0, z1, color, brillo=0, tapa=None):
    """Un polígono de la mesa levantado de z0 a z1."""
    b = bmesh.new(); A = [b.verts.new(P(x, y, z0)) for x, y in pts]; B = [b.verts.new(P(x, y, z1)) for x, y in pts]; k = len(pts)
    t = b.faces.new(B)
    for i in range(k): b.faces.new((A[i], A[(i + 1) % k], B[(i + 1) % k], B[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if t.normal.z < 0:
        for f in b.faces: f.normal_flip()
    n.bm(b, (lambda f: tapa if tapa and abs(f.normal.z) > .9 else color), brillo)
def pared(n, pts, g, alto, color, neon=None, z0=0):
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        d = math.hypot(bx - ax, by - ay); ang = -math.atan2(by - ay, bx - ax); k = max(1, int(d / 12))
        for i in range(k):
            t = (i + .5) / k; caja(n, P(ax + (bx - ax) * t, ay + (by - ay) * t, z0 + alto / 2), (d / k + .02, g * 2, alto), color, 0, (0, 0, ang))
    for x, y in pts: cil(n, P(x, y, z0 + alto / 2), g, alto, color, 10)
    if neon: tubo(n, [P(x, y, z0 + alto + .25) for x, y in pts], .55, neon, 6, 1)
nodos = []
def nodo(nombre, centro=(0, 0, 0)): n = Nodo(nombre, centro); nodos.append(n); return n

# ---------------------------------------------------------------- La mesa quieta
m = nodo('mesa'); a = M['arco']
arco = [(a['x'] + math.cos(math.pi + math.pi * k / 26) * a['r'], a['y'] + math.sin(math.pi + math.pi * k / 26) * a['r']) for k in range(27)]
pared(m, arco, .9, 5, '#7a2fc0', ROSA)
for i, w in enumerate(M['muros']):
    if i == 3: losa(m, w, 0, 5, '#8a1f7a', tapa=ROSA); continue
    if i == 6: continue
    pared(m, w, .8, 5 if i < 3 else 3.6, ('#7a2fc0', '#2a57c9', '#2a57c9', '', '#c9a400', '#c9a400')[i], (ROSA, CEL, CEL, '', AM, AM)[i])
# Mueble: los costados y la trompa
for x in (-1.5, 101.5): caja(m, P(x, 100, 1), (3, 200, 9), '#3a1678', .6)
losa(m, [(-3, -2), (-3, 52)] + arco + [(103, 52), (103, -2)], -2, 4.2, '#2a1060', tapa='#3a1678')
for sx, k in ((9, 5), (91, 5)):
    for i in range(3): bola(m, P(sx + (i - 1) * 3.6 * (1 if sx < 50 else -1), 5 + i * 1.5, 4.6), 1.2, (ROJO, AM, CEL)[i], 10, 6, brillo=.7)
# El escenario de atrás: cabina con bandejas, y torres de parlantes a los costados
caja(m, P(50, -16, -5), (110, 24, 12), '#241048', .5); caja(m, P(50, -3.8, .4), (104, .6, 1), AM, 0, brillo=1)
caja(m, P(50, -9, 4), (46, 8, 10), NE, .6); caja(m, P(50, -4.9, 4), (43, .5, 7), '#8a1f7a', .1)
for k in range(9): caja(m, P(31 + k * 4.75, -4.5, 4), (3.6, .4, 1.2 + 4.6 * abs(math.sin(k * 1.9 + .6))), (VE, AM, ROJO)[k % 3], 0, brillo=.9)
for x in (37, 63): cil(m, P(x, -9, 9.4), 5, .8, '#2a2a3a', 22); cil(m, P(x, -9, 10), 4.2, .4, '#0c0a14', 22); cil(m, P(x, -9, 10.3), 1.5, .3, AM if x < 50 else ROJO, 12)
caja(m, P(50, -9, 9.7), (8, 6, 1.2), '#4a4a60', .2)
for k in range(6): bola(m, P(47.5 + (k % 3) * 2.5, -10.4 + (k // 3) * 2.8, 10.5), .55, (ROJO, AM, CEL)[k % 3], 8, 5, brillo=.6)
for x in (8, 92):
    caja(m, P(x, -11, 12), (17, 11, 24), NE, .6)
    for z, r in ((6, 5.6), (17.5, 5)): cil(m, P(x, -5.3, z), r, .8, (ROSA if x < 50 else CEL), 18, r * .9, (math.pi / 2, 0, 0), .7); cil(m, P(x, -4.9, z), r * .8, .8, '#2a2440', 18, r * .35, (math.pi / 2, 0, 0)); cil(m, P(x, -4.6, z), r * .3, .8, AM, 10, rot=(math.pi / 2, 0, 0), brillo=.5)
# El boliche: fachada con cartel, y la puerta por adentro
c = M['casa']; NEG = '#33206e'
losa(m, [(30, 17), (61, 17), (61, 31), (55.5, 31), (55.5, 20), (35.5, 20), (35.5, 31), (30, 31)], 0, 13, NEG, tapa='#472c94')
losa(m, [(30, 17), (61, 17), (61, 31), (30, 31)], 13, 15.5, '#472c94', tapa='#5a3ab0'); losa(m, [(35.5, 20), (55.5, 20), (55.5, 20.6), (35.5, 20.6)], 0, 13, ROSA, 1)
tubo(m, [P(35.6, 31.4, 0), P(35.6, 31.4, 13), P(55.4, 31.4, 13), P(55.4, 31.4, 0)], .6, AM, 6, 1)
for x in (32.6, 58.4):
    caja(m, P(x, 31.6, 5), (4.6, 1.6, 9), NE, .3); [cil(m, P(x, 32.5, z), r, .5, '#5a5a78', 14, r * .55, (math.pi / 2, 0, 0)) for z, r in ((3.2, 1.8), (7.4, 1.2))]
caja(m, P(45.5, 31.2, 16.6), (31, 1.4, 1.2), ROJO, .2, brillo=.7)
for k in range(12): bola(m, P(31.4 + k * 2.56, 32.1, 16.6), .5, '#fff3b0', 6, 4, brillo=1)
# La rampa: dos rieles, la lengua y sus patas
def camino():
    Q = M['rampa']['camino']; out = []
    for i in range(len(Q) - 1):
        A, B, C, D = Q[max(0, i - 1)], Q[i], Q[i + 1], Q[min(len(Q) - 1, i + 2)]
        for k in range(5):
            t = k / 5; out.append([.5 * (2 * B[j] + (C[j] - A[j]) * t + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * t * t + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * t ** 3) for j in range(3)])
    return out + [Q[-1]]
R = [P(x, y, max(0, z)) for x, y, z in camino()]; lados = []
for i, p in enumerate(R):
    d = (R[min(i + 1, len(R) - 1)] - R[max(i - 1, 0)]); d.z = 0; d.normalize(); lados.append(Vector((d.y, -d.x, 0)))
for s, col in ((-1, CEL), (1, ROSA)): tubo(m, [p + l * s * 2.7 + Vector((0, 0, 1.4)) for p, l in zip(R, lados)], .42, col, 5, 1)
for i in range(3, len(R) - 1, 2):
    tubo(m, [R[i] + lados[i] * -2.7 + Vector((0, 0, 1.2)), R[i] + Vector((0, 0, -.6)), R[i] + lados[i] * 2.7 + Vector((0, 0, 1.2))], .24, '#c9ced8', 4)
for i in range(8, len(R) - 5, 9): tubo(m, [R[i] + Vector((0, 0, -.6)), Vector((R[i].x, R[i].y, 0))], .4, '#8d8fb0', 5)
b = bmesh.new(); an = [[b.verts.new(p + l * s * (2.9 - .9 * min(1, i / 9)) + Vector((0, 0, .15 + (.35 if s else 0)))) for s in (-1, 0, 1)] for i, (p, l) in enumerate(zip(R[:11], lados))]
for A, B in zip(an, an[1:]):
    for k in (0, 1): b.faces.new((A[k], A[k + 1], B[k + 1], B[k]))
bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); [f.normal_flip() for f in b.faces if f.normal.z < 0]; m.bm(b, '#ff4f8b', .25)
# La boca de la que sale la lengua
x0, y0 = M['rampa']['x'], 105
toro(m, P(x0, y0, 2.2), 5.6, 1.5, ROJO, 18, 7, (math.pi / 2, 0, 0), .15, 0, math.pi, (1, 1.45, 1))
for s in (-1, 1): pared(m, [(x0 + s * 5, 104), (x0 + s * 5, 119)], .8, 3.4, '#b0123f', ROJO)
for k in range(5): caja(m, P(x0 - 3.4 + k * 1.7, y0 + .3, 8.5 - abs(k - 2) * .75), (1.5, 1, 2.1), '#fff7dc' if k != 3 else '#ffc21f', .15)
losa(m, [(x0 - 5, 104), (x0, 98), (x0 + 5, 104)], 0, 3.4, '#b0123f', tapa='#e0245e')
# Hondas: amplis triangulares con goma
for i, h in enumerate(M['hondas']):
    col = (ROJO, CEL)[i]; losa(m, h, 0, 3.4, '#241048', tapa=('#8a0f3a', '#125a86')[i]); tubo(m, [P(x, y, 2.4) for x, y in h + [h[0]]], .8, CR, 6)
    tubo(m, [P(*h[0], 3.6), P(*h[2], 3.6)], .6, col, 6, 1); q = [sum(p[j] for p in h) / 3 for j in (0, 1)]
    cil(m, P(q[0] + (-.8, .8)[i], q[1] + .6, 3.8), 2.3, .9, NE, 14, 2); cil(m, P(q[0] + (-.8, .8)[i], q[1] + .6, 4.3), 1.2, .5, AM, 12, brillo=.4)
# Parlantes de las paredes
for i, p in enumerate(M['parlantes']):
    s = (1, -1)[i]; ym = (p[0][1] + p[1][1]) / 2; caja(m, P(p[0][0] - s * .3, ym, 3.4), (2.2, 14, 6.8), NE, .3)
    for dy in (-3.4, 3.4): cil(m, P(p[0][0] + s * .9, ym + dy, 3.4), 2.4, .7, VE, 14, 1.4, (0, s * math.pi / 2, 0), .8); cil(m, P(p[0][0] + s * 1.3, ym + dy, 3.4), 1.1, .5, NE, 10, .6, (0, s * math.pi / 2, 0))
# Los labios de la boca de abajo, con volumen
for lado in (-1, 1): tubo(m, [P(45.5 + lado * dx, y, .4) for dx, y in ((0, 175.4), (6, 173.6), (13, 173), (19.5, 176), (21, 184), (21, 194))], lambda t: 1.5 + .5 * math.sin(t * math.pi), '#ff1f5a', 7, .1)
for k in range(8): caja(m, P(28.9 + k * 4.75, 176.4 + abs(k - 3.5) * .12, .8), (3.8, 2, 3), '#fff7dc' if k != 5 else '#ffc21f', .4, (.5, 0, random.uniform(-.12, .12)))
caja(m, P(92, 188.5, 3), (8.2, 3, 6), '#2a57c9', .4)

# ---------------------------------------------------------------- Lo que se mueve
for i, t in enumerate(M['tarimas']):
    n = nodo(f'tarima{i}', P(t['x'], t['y'])); col = (ROJO, AM, CEL)[i]; r = t['r']
    cil(n, (0, 0, 1.6), r * .8, 3.2, '#3a1678', 18); cil(n, (0, 0, 3.6), r, 1, NE, 24, bisel=.25); toro(n, (0, 0, 2.2), r * .92, .75, col, 24, 6, brillo=1)
    for k in (.86, .68, .5): toro(n, (0, 0, 4.1), r * k, .1, '#6a6a90', 24, 4)
    cil(n, (0, 0, 4.2), r * .36, .3, col, 14, brillo=.6)
D = M['disco']; n = nodo('disco', P(D['x'], D['y'])); cil(n, (0, 0, .15), D['r'], .5, '#0f0c18', 36)
for k in (.94, .82, .7, .58, .46): toro(n, (0, 0, .42), D['r'] * k, .1, '#4c4a72', 36, 4)
cil(n, (0, 0, .5), D['r'] * .34, .3, AM, 24, brillo=.5)
for s in (-1, 1): cil(n, (s * 1.5, 1.1, .7), .62, .2, NE, 10, esc=(1, 1.7, 1))
toro(n, (0, .2, .7), 2.6, .28, NE, 12, 4, desde=math.pi * 1.12, hasta=math.pi * 1.88)
for k in range(3): caja(n, (math.cos(k * 2.1) * 8.6, math.sin(k * 2.1) * 8.6, .5), (3.6, 1.1, .12), '#8a88c0', 0, (0, 0, k * 2.1))
n = nodo('persiana', P(45.5, 31)); 
for k in range(8): caja(n, (0, 0, .8 + k * 1.55), (18.6, .9, 1.4), '#8d8fb0' if k % 2 else '#6d6f94', .15)
caja(n, (0, -.7, 6.6), (9, .3, 4), ROJO, .1); caja(n, (0, -.9, 6.6), (6.6, .3, 1), CR, 0)
n = nodo('resorte'); cil(n, (0, 0, 2.3), .7, 6, '#c9ced8', 8, rot=(math.pi / 2, 0, 0)); cil(n, (0, 3.2, 2.3), 2.5, 1.2, ROJO, 14, rot=(math.pi / 2, 0, 0), bisel=.3, brillo=.3)
# La bola de espejos
n = nodo('bola'); r = M['radio']; b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=16, v_segments=11, radius=r)
cols = random.Random(4); tonos = ['#ffffff', '#dfe6f2', '#aab6cc', '#8b98b4', ROJO, AM, CEL, '#ff8fd0']; n.bm(b, lambda f: cols.choices(tonos, [6, 6, 5, 4, 1, 1, 1, 1])[0], .5)
# Los brazos: el eje en el origen, y acostados hacia la derecha
L = M['paletas']['largo']
for q, tela, puno, piel in (('D', '#2a57c9', CR, '#d9a27c'), ('R', '#a0521c', '#5a2c0e', '#f0c4a0')):
    n = nodo(f'brazo{q}'); tubo(n, [(-.3, 0, 2.4), (L * .3, .1, 2.6), (L * .62, 0, 2.4)], lambda t: 2.5 - .7 * t, tela, 9); bola(n, (0, 0, 2.4), 2.55, tela, 12, 8)
    if q == 'D':
        for dy in (-.7, 0, .7): tubo(n, [(.6, dy, 4.95 - abs(dy) * .25), (L * .6, dy * .75, 4.25 - abs(dy) * .25)], .2, CR, 4, .3)
    else:
        for k in range(5): caja(n, (1.5 + k * 1.6, -2.35 + k * .13, 1.6), (.35, .9, 1.6), '#7a3a10')
    cil(n, (L * .64, 0, 2.4), 2, 1.3, puno, 12, rot=(0, math.pi / 2, 0), bisel=.2)
    caja(n, (L * .8, 0, 2.3), (4, 3.1, 2), piel, .6, seg=2); caja(n, (L * .78, 1.9, 2.6), (2.4, 1.1, 1.3), piel, .4, (0, 0, .6))
    for k in range(4): caja(n, (L * .99 - abs(k - 1.3) * .22, -1.15 + k * .77, 2.2), (3.2, .66, 1.3), piel, .22)
    cil(n, (0, 0, 5), 1.1, .5, AM, 12, brillo=.5)
def cuerpito(n, z, k, piel, ropa):
    for s in (-1, 1): caja(n, (s * 1.1 * k, 0, z + 1.6 * k), (1.5 * k, 1.6 * k, 3.4 * k), ropa, .2 * k); caja(n, (s * 1.1 * k, -.5 * k, z + .3 * k), (1.7 * k, 2.4 * k, .9 * k), CR, .2 * k); caja(n, (s * 2.7 * k, -.4 * k, z + 5 * k), (1.2 * k, 1.4 * k, 4 * k), ropa, .25 * k, (-.5, s * -.25, 0)); bola(n, (s * 3.1 * k, -1.5 * k, z + 3.2 * k), .8 * k, piel, 8, 6)
    caja(n, (0, 0, z + 5.2 * k), (4.6 * k, 2.4 * k, 4.4 * k), ropa, .5 * k); caja(n, (0, -.2 * k, z + 9.2 * k), (4.2 * k, 3.6 * k, 4 * k), piel, .8 * k, seg=2)
n = nodo('patova'); cuerpito(n, 0, 1, '#c99a78', '#1c1830'); caja(n, (0, -1.35, 5.8), (1.2, .2, 3), CR); caja(n, (0, -1.5, 5.6), (.5, .2, 2.8), ROJO); caja(n, (0, -2.1, 9.7), (3.8, .5, 1.1), NE, .1); caja(n, (0, -2, 8), (1.6, .3, .35), '#7a2030')
n = nodo('maceta'); cil(n, (0, 0, 2.4), 2.4, 4.6, '#d9602c', 12, 3.4); cil(n, (0, 0, 4.8), 3.8, 1.2, '#e8743a', 12); cil(n, (0, 0, 5.4), 3.1, .4, '#3a2214', 12)
bola(n, (0, 0, 8.4), 2.6, '#2fae4a', 8, 7, (1, 1, 1.5)); bola(n, (2.7, 0, 8.6), 1.1, '#2fae4a', 7, 5, (1, 1, 1.5)); bola(n, (-2.6, 0, 7.8), 1.1, '#2fae4a', 7, 5, (1, 1, 1.4)); bola(n, (0, 0, 12.5), 1, ROSA, 7, 5)
for s in (-1, 1): bola(n, (s * 1, -2.3, 9.2), .85, CR, 8, 6); bola(n, (s * 1, -3, 9.1), .4, NE, 6, 5)

# Los jefes: la cabeza apoyada en el origen y mirando para el jugador (-y). La cara la dibuja el juego.
n = nodo('jefe0')   # El patova
caja(n, (0, 1.5, 2.6), (27, 11, 7), '#1c1830', 2.4, seg=2); caja(n, (0, -4.2, 3), (7, 1, 5.5), CR, .4); caja(n, (0, -4.9, 2.4), (2.2, .8, 5), ROJO, .2)
cil(n, (0, 1, 7), 6.6, 5, '#b98560', 14); caja(n, (0, .5, 16.5), (18.5, 14, 19), '#d9a27c', 5, seg=3); caja(n, (0, -.6, 10.6), (17, 13.5, 8), '#d9a27c', 3, seg=2)
for s in (-1, 1): bola(n, (s * 9.6, 1.5, 16.5), 2.6, '#c98d68', 9, 7, (.6, 1, 1.3))
tubo(n, [(9.9, -.6, 16.4), (10.8, 0, 13), (9.6, 1, 10), (10.6, 2, 6)], .32, '#f4f4ff', 5, .4); bola(n, (9.9, -.9, 16.6), .9, NE, 8, 6)
for k in range(3): toro(n, (0, 6.4 - k * .6, 9.5 + k * 1.7), 6.4, .9, '#c98d68', 12, 5, (0, 0, 0), 0, .3, math.pi - .3, (1, .45, 1))
n = nodo('jefe1')   # La vecina, con ruleros y salto de cama
cil(n, (0, 1.5, 3), 12.5, 7, '#6fd6d0', 16, 8.5); toro(n, (0, 1, 6.6), 7.4, 2.1, '#ffd0ea', 16, 7); cil(n, (0, 1, 8), 4, 4, '#e8b48c', 12)
bola(n, (0, .5, 16.5), 9.6, '#f0bf98', 18, 12, (1, .82, 1.02)); bola(n, (0, 3.2, 18.5), 9.6, '#a64a1c', 16, 10, (1.04, .8, 1))
for x, z, y, g in ((-7.4, 21.6, -1.6, .5), (-2.6, 24.6, -2.6, .15), (2.8, 24.7, -2.6, -.15), (7.6, 21.4, -1.6, -.5), (-5.4, 26, 2.4, .3), (0, 27.6, 1.6, 0), (5.6, 25.8, 2.4, -.3)):
    cil(n, (x, y, z), 2.1, 5.2, ROSA, 12, rot=(0, math.pi / 2 + g, 0), brillo=.15); cil(n, (x, y, z), 1.3, 5.6, '#a64a1c', 10, rot=(0, math.pi / 2 + g, 0))
for s in (-1, 1): bola(n, (s * 9.8, 0, 13.6), 1.1, AM, 8, 6, brillo=.5)
n = nodo('jefe2')   # La carita, derritiéndose
cil(n, (0, 0, 15), 12.6, 6.5, '#ffd800', 30, rot=(math.pi / 2, 0, 0), bisel=1.6, brillo=.2)
for x, l, r in ((-10, 7, 1.7), (-6.6, 12, 2.1), (-2.5, 6, 1.7), (1.8, 9.5, 2.2), (6, 6.5, 1.8), (9.8, 11, 1.9)):
    z = 15 - math.sqrt(max(0, 12 ** 2 - x * x)); tubo(n, [(x, -1.4, z + 4), (x, -1.8, z), (x, -1.9, max(1.2, z - l + 5))], r, '#ffd800', 8, .2); bola(n, (x, -1.9, max(1.2, z - l + 5)), r * 1.25, '#ffd800', 9, 7, brillo=.2)
cil(n, (0, 0, .5), 13, 1, '#e0a800', 22, 11, brillo=.1)
for x, y, r in ((-14, -3, 2.4), (13.5, -4, 3), (16, 2, 1.6)): cil(n, (x, y, .35), r, .7, '#e0a800', 12, brillo=.1)
n = nodo('mano')    # Una mano suelta, palma para abajo (el juego la tiñe y la espeja)
caja(n, (0, 0, 2), (6.4, 6, 3), '#ffffff', 1.2, seg=2); caja(n, (4, .6, 1.8), (4.2, 2.2, 2.2), '#ffffff', .8, (0, 0, -.6), seg=2)
for k in range(4): caja(n, (-2.4 + k * 1.62, -4.6 + abs(k - 1.6) * .4, 1.7), (1.45, 4.6, 2), '#ffffff', .5, (.12, 0, (k - 1.5) * -.08))

# Las palabras: letras gordas de la calle, con su masa negra y el filete crema del logo
FUENTE = bpy.data.fonts.load(os.path.join(AQUI, 'letra/LilitaOne.ttf'))
def palabra(nombre, texto, cols):
    n = nodo('p_' + nombre); x = 0; piezas = []
    for i, ch in enumerate(texto):
        if ch == ' ': x += .3; continue
        alto = (1.18 if i in (0, len(texto) - 1) else 1) * random.uniform(.96, 1.08); giro = math.radians((1 if i % 2 else -1) * random.uniform(4, 8)); capas = []
        for eng, z, gr, col, br in ((.115, -.2, .1, CR, .5), (.085, -.1, .12, '#120a1c', .4), (0, 0, .2, cols[i % len(cols)], .55)):
            cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.font = FUENTE; cu.size = 1.35 * alto; cu.offset = eng; cu.extrude = gr / 2; cu.resolution_u = 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
            if not eng: cu.bevel_depth = .035; cu.bevel_resolution = 0
            o = bpy.data.objects.new('t', cu); S.collection.objects.link(o); bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b = bmesh.new(); b.from_mesh(me); capas.append((b, z, col, br)); bpy.data.objects.remove(o)
        xs = [v.co.x for v in capas[2][0].verts]; w = max(xs) - min(xs); x += w / 2
        for b, z, col, br in capas: piezas.append((b, Matrix.Translation((x - (max(xs) + min(xs)) / 2, random.uniform(-.05, .05) if z == 0 else 0, z)) @ Matrix.Rotation(giro, 4, 'Z'), col, br))
        x += w / 2 + .1
    # Parada mirando a -y, centrada y de un largo de 1 por letra.
    giro = Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-x / 2, 0, 0))
    for b, mt, col, br in piezas: n.bm(b, col, br, giro @ mt)
for w in (('ko', '¡KO!', (ROJO, AM)), ('drop', 'DROP', (AM, ROSA, CEL, VE)), ('multibola', 'MULTIBOLA', (AM, ROSA, CEL)), ('segui', '¡SEGUÍ!', (VE,)), ('chau', 'CHAU', (ROJO,)), ('raros', '¡RAROS!', (AM, ROSA)), ('x2', 'x2', (CEL,)), ('x3', 'x3', (VE,)), ('x4', 'x4', (AM,)), ('x5', 'x5', (ROJO,)),
          ('jefe0', 'EL PATOVA', (ROJO, CR)), ('jefe1', 'LA VECINA', (ROSA, '#6fd6d0')), ('jefe2', 'LA CARITA', (AM, '#ff9a1f')), ('pinball', 'PINBALL', (ROJO, AM, CEL, AM, ROSA, VE, ROJO))): palabra(*w)

# ---------------------------------------------------------------- La luz, en los vértices
NEONES = [(P(3, y, 6), ROSA, 1) for y in range(50, 180, 22)] + [(P(87, y, 6), CEL, 1) for y in range(55, 180, 22)] + [(P(*arco[k], 6), ROSA, 1) for k in range(2, 26, 4)] + [(P(45.5, 34, 7), ROSA, 2.2)] + \
    [(P(t['x'], t['y'], 3), c, 1.2) for t, c in zip(M['tarimas'], (ROJO, AM, CEL))] + [(P(x0, y0 + 4, 4), ROJO, 1.2), (P(50, 2, 10), AM, 1.6), (P(20, 2, 10), CEL, 1), (P(80, 2, 10), ROSA, 1)]
SOL = Vector((-.45, -.35, .82)).normalized()
def arbol(ns):
    v, f = [], []
    for n in ns:
        k = len(v); v += [p + n.centro for p in n.v]; f += [[i + k for i in q] for q in n.f]
    return BVHTree.FromPolygons(v, f)
RAYOS = [Vector((math.cos(a) * r, math.sin(a) * r, math.sqrt(1 - r * r))) for i in range(14) for a, r in [(i * 2.39996, math.sqrt((i + .5) / 14))]]
def hornear(n, bvh):
    me = bpy.data.meshes.new(n.nombre); me.from_pydata([tuple(p) for p in n.v], [], n.f); me.validate(); me.update()
    o = bpy.data.objects.new(n.nombre, me); S.collection.objects.link(o); o.location = n.centro
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); suelto = n.nombre != 'mesa'; memo = {}
    for f in me.polygons:
        base, e = lin(n.c[f.index]), n.e[f.index]; N = f.normal; T1 = N.orthogonal().normalized(); T2 = N.cross(T1)
        for li in f.loop_indices:
            q = me.vertices[me.loops[li].vertex_index].co; w = q.lerp(f.center, .06) + n.centro + N * .06; k = (tuple(round(t, 2) for t in w), tuple(round(t, 1) for t in N))
            if k not in memo:
                libre = sum(bvh.ray_cast(w, T1 * r.x + T2 * r.y + N * r.z, 14)[0] is None for r in RAYOS) / len(RAYOS)
                L = [.34 + .4 * libre] * 3; L[2] += .1
                s = max(0, N.dot(SOL)); s = s if s and bvh.ray_cast(w, SOL, 80)[0] is None else 0
                L = [L[i] + s * (.85, .8, .72)[i] for i in range(3)]
                if not suelto:
                    for p, c, i in NEONES:
                        d = p - w; q2 = d.length_squared
                        if q2 < 900: c = lin(c); k2 = i * 26 / (q2 + 18) * max(0, .25 + .75 * N.dot(d.normalized())); L = [L[j] + c[j] * k2 for j in range(3)]
                memo[k] = L
            L = memo[k]; at.data[li].color = (*[min(1.0, base[j] * (L[j] * (1 - e) + 1.05 * e)) for j in range(3)], 1)
    return o
if 'modelo' in QUE:
    todo = [n for n in nodos if n.nombre in ('mesa', 'disco')]; quieto = arbol(todo)
    for n in nodos: hornear(n, quieto if n.nombre == 'mesa' else BVHTree.FromPolygons([p + n.centro for p in n.v], n.f)); print(n.nombre, len(n.f), 'caras')
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; vc = mt.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; mt.node_tree.links.new(vc.outputs[0], mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    for o in S.objects: o.data.materials.append(mt)
    bpy.ops.export_scene.gltf(filepath=OUT + '/pinball.glb', export_yup=True, export_apply=True, export_normals=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
if 'piso' in QUE:
    for o in list(S.objects): bpy.data.objects.remove(o)
    S.render.engine = 'CYCLES'; S.cycles.samples = 40; S.cycles.use_denoising = True; S.view_settings.view_transform = 'Standard'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; S.cycles.device = 'GPU'
    except Exception as e: print('sin placa', e)
    for n in nodos:
        if n.nombre not in ('mesa', 'tarima0', 'tarima1', 'tarima2'): continue
        # Hasta la altura de los neones: los rieles de la rampa hacen sombra igual.
        me = bpy.data.meshes.new(n.nombre); me.from_pydata([tuple(p) for p in n.v], [], n.f); o = bpy.data.objects.new(n.nombre, me); S.collection.objects.link(o); o.location = n.centro; o.visible_camera = False; mats = {}
        for f in me.polygons:
            k = (n.c[f.index], n.e[f.index] >= .7)
            if k not in mats:
                mt = bpy.data.materials.new('x'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (*lin(k[0]), 1)
                if k[1]: bs.inputs['Emission Color'].default_value = (*lin(k[0]), 1); bs.inputs['Emission Strength'].default_value = 7
                me.materials.append(mt); mats[k] = len(mats)
            f.material_index = mats[k]
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -M['alto'] / 2, 0)); o = bpy.context.object; o.scale = (M['ancho'], M['alto'], 1)
    mt = bpy.data.materials.new('p'); mt.use_nodes = True; t = mt.node_tree; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(OUT + '/piso.png'); bs = t.nodes['Principled BSDF']; t.links.new(i.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 1; bs.inputs['Specular IOR Level'].default_value = 0; o.data.materials.append(mt)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.0; l.angle = .06; o = bpy.data.objects.new('s', l); S.collection.objects.link(o); o.rotation_euler = SOL.to_track_quat('Z', 'Y').to_euler()
    S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.6, .55, .9, 1); S.world.node_tree.nodes['Background'].inputs[1].default_value = .4
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = M['alto']; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; o.location = (0, -M['alto'] / 2, 90); c.clip_end = 300
    S.render.resolution_x, S.render.resolution_y = 800, 1520; S.render.filepath = OUT + '/piso-luz.png'; bpy.ops.render.render(write_still=True)
