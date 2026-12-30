"""La mesa del pinball: blender -b --factory-startup --python scripts/blender/pinball.py -- <salida> public/brand/logo-dr.png mesa,bola,brazoD,brazoR,patova

Lee las medidas de src/escritorio/juegos/mesa.json (las mismas que usa la física) y la mira derecho
desde arriba: 1 unidad de la mesa = 8 píxeles. Después se pasa a webp en public/escritorio/pinball-*.webp.
"""
import json, math, os, sys
AQUI = os.path.dirname(os.path.abspath(__file__))
_args = sys.argv[sys.argv.index('--') + 1:]
QUE = _args[2]
# Las herramientas son las del escritorio (sin pedirle ningún dibujo).
_fuente = open(os.path.join(AQUI, 'escritorio.py'), encoding='utf8').read().split("for q in QUE.split(','):")[0]
_que = QUE; exec(compile(_fuente, 'escritorio.py', 'exec')); QUE = _que
M = json.load(open(os.path.join(AQUI, '../../src/escritorio/juegos/mesa.json'), encoding='utf8'))
W, H = M['ancho'], M['alto']
Y = lambda y: -y                     # en la mesa la y baja; en Blender sube
def barra(a, b, r, alto, m, z=0):
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    box((a[0] + b[0]) / 2, Y((a[1] + b[1]) / 2), z + alto / 2, d, r * 2, alto, m, 0, (0, 0, -math.atan2(b[1] - a[1], b[0] - a[0])))
    for p in (a, b): cyl(p[0], Y(p[1]), z + alto / 2, r, alto, m, n=10)
def linea(pts, r, alto, m, tapa=None):
    for a, b in zip(pts, pts[1:]):
        barra(a, b, r, alto, m)
        if tapa: barra(a, b, r * .5, .3, tapa, alto)
def losa(pts, alto, m, z=0):
    v = [(x, Y(y), z) for x, y in pts] + [(x, Y(y), z + alto) for x, y in pts]; n = len(pts)
    me = bpy.data.meshes.new('l'); me.from_pydata(v, [], [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]); me.update()
    o = bpy.data.objects.new('l', me); S.collection.objects.link(o); me.materials.append(m)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    return o
def texto(t, x, y, z, tam, m, rot=0):
    bpy.ops.object.text_add(location=(x, Y(y), z), rotation=(0, 0, rot)); o = bpy.context.object; o.data.body = t; o.data.size = tam; o.data.align_x = 'CENTER'; o.data.align_y = 'CENTER'; o.data.extrude = .12
    try: o.data.font = bpy.data.fonts.load('C:/Windows/Fonts/ariblk.ttf')
    except Exception: pass
    o.data.materials.append(m); return o
neon = lambda c, f=1.5: mat(c, .4, f)
CEL, ROSA, VIO = '#39d5ff', '#ff2d8a', '#8a3ab0'

def mesa():
    # Piso: tablas violetas a cuadros, como la pista
    box(W / 2, Y(H / 2), -1, W + 4, H + 4, 1, mat('#15102a', .8))
    import random; random.seed(6)
    lado = 8.3
    for j in range(20):
        for i in range(10):
            x, y = 3 + lado * (i + .5), 3 + lado * (j + .5)
            if x > 87: continue
            box(x, Y(y), -.45, lado - .25, lado - .25, .3, mat(random.choice(('#2c2050', '#271b47', '#32245a', '#2a1e4c')), .55))
    # Un vinilo gigante en el piso, con la carita en el medio
    cyl(45.5, Y(98), -.27, 19, .12, mat('#171226', .3), n=48)
    for r in (17.5, 15.5, 13.5, 11.5, 9.5): tor(45.5, Y(98), -.2, r, .12, mat('#3d3560', .3), n=48)
    # Flechas a la puerta
    for k, y in enumerate((46, 53, 60)): losa([(45.5, y - 2.6), (49, y + 1), (49, y + 3), (45.5, y - .6), (42, y + 3), (42, y + 1)], .15, neon(AM, .5), -.28)
    # Carril del resorte
    box(92, Y(110), -.35, 8.2, 118, .3, mat('#1c1634', .6))
    for y in range(66, 150, 12): losa([(92, y - 3), (94.5, y), (89.5, y)], .12, neon(CEL, .6), -.18)
    # Paredes con neón arriba
    pared = mat('#4a3a86', .45)
    a = M['arco']; arco = [(a['x'] + math.cos(math.pi + math.pi * k / 40) * a['r'], a['y'] + math.sin(math.pi + math.pi * k / 40) * a['r']) for k in range(41)]
    losa([(-4, -4)] + [(-4, 50)] + arco + [(104, 50), (104, -4)], 4, mat('#1d1538', .7))
    linea(arco, 1, 5, pared, neon(ROSA))
    for i, m in enumerate(M['muros']): linea(m, .8, 5 if i < 3 else 3.4, pared, neon((ROSA, CEL, CEL, AM, AM)[i]))
    # El boliche
    c = M['casa']; losa(c, 6, mat('#2a2140', .7)); linea(c + [], .8, 6.3, mat('#171226', .7), neon(AM, 1.2))
    box(45.5, Y(35.2), 3, 11.5, 4.5, 6.6, mat('#ff3b7a', .5, 1.6)); box(45.5, Y(37), 6.4, 13.5, 1.6, .5, mat(ROJO, .5, .6))
    img(LOGO, 45.5, Y(27.2), 6.9, 20, 20 * RAT, (0, 0, 0), .75)
    # Tarimas: los vinilos donde bailan los raros
    for t, col in zip(M['tarimas'], (ROJO, AM, CEL)):
        x, y, r = t['x'], Y(t['y']), t['r']
        cyl(x, y, 1.2, r, 3, mat(NE, .4), n=28); tor(x, y, 2.7, r - .5, .5, neon(col, 1.8), n=28); cyl(x, y, 2.8, r - 1.1, .3, mat('#1d2130', .25), n=28)
        for k in (.72, .58, .45): tor(x, y, 2.95, r * k, .07, mat('#565f78', .3), n=28)
        cyl(x, y, 3, r * .3, .3, mat(col, .4, .4), n=16)
    # Hondas
    for i, h in enumerate(M['hondas']):
        losa(h, 2.6, mat('#7a0024' if i == 0 else '#0e4a63', .5)); linea(h + [h[0]], .8, 3, mat('#f9f2e8', .5)); barra(h[0], h[2], .5, .4, neon(ROJO if i == 0 else CEL, 1.8), 3)
        x, y = sum(p[0] for p in h) / 3, sum(p[1] for p in h) / 3; cyl(x - .5 + i, Y(y + .5), 2.8, 1.7, .4, mat(AM, .4, .5), n=14)
    # Parlantes en las paredes
    for i, p in enumerate(M['parlantes']):
        x = p[0][0]; s = 1 if i == 0 else -1
        box(x - s * .2, Y((p[0][1] + p[1][1]) / 2), 2, 2, 12, 5, mat(NE, .4)); 
        for dy in (-3, 3): cyl(x + s * .2, Y(88 + dy), 4.6, .9, .3, neon('#7dff6a', 1), n=12)
    # Letras
    for l in M['letras']:
        cyl(l['x'], Y(l['y']), -.2, 3.3, .2, mat('#0f0a1d', .4), n=20); tor(l['x'], Y(l['y']), -.1, 3.3, .22, mat('#7b6bb8', .4), n=20); texto(l['l'], l['x'], l['y'], 0, 4.4, mat('#8d7fc4', .5))
    # Los patovas: apenas la base, el muñeco lo dibuja el juego
    for p in M['patovas']: box(p['x'], Y(p['y'] + 5.5), .1, 5, 1.2, .5, mat('#3a4150', .4))
    # Abajo de las paletas
    losa([(27, 166), (64, 166), (56, 156), (35, 156)], .2, mat('#7a0024', .6), -.25)

def paleta(q):
    """El brazo de cada uno, acostado hacia la derecha: el eje queda en (4, 4) de un dibujo de 24×8."""
    P = M['paletas']; tela, puno, piel = (('#24356e', '#ffffff', '#c99a78') if q == 'D' else ('#8a4a1c', '#5a2c0e', '#e0b090'))
    L = P['largo']; cyl(0, 0, .8, P['base'], 1.6, mat(tela, .6), n=16)
    losa([(0, -P['base']), (L * .66, -1.75), (L * .66, 1.75), (0, P['base'])], 1.6, mat(tela, .6))
    if q == 'D':
        for k in (-.55, 0, .55): box(L * .33, k, 1.65, L * .64, .22, .12, mat('#ffffff', .5, .3))
    box(L * .68, 0, .8, 1.1, 3.5, 1.7, mat(puno, .6), .1)
    box(L * .81, 0, .8, 3, 2.7, 1.3, mat(piel, .6), .3)
    for k in range(4): box(L * .97, -.95 + k * .63, .8, 2.3 - abs(k - 1.4) * .3, .52, .9, mat(piel, .6), .12)
    box(L * .82, 1.6, .8, 1.6, .7, .8, mat(piel, .6), .15, (0, 0, .5)); cyl(0, 0, 1.8, 1.1, .5, mat(AM, .4, .5), n=14)

def suelta(res, ancho, alto, cx, cy):
    camara(res[0], res[1], max(ancho, alto), (cx, cy, 0), (cx, cy, 60)); bpy.data.objects[S.camera.name].rotation_euler = (0, 0, 0); S.camera.data.clip_end = 200
for q in QUE.split(','):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    luz(2.6, (math.radians(38), math.radians(-24), 0)); S.render.film_transparent = q != 'mesa'
    if q in ('mesa',): mesa(); suelta((800, 1320), W, H, W / 2, -H / 2)
    elif q == 'bola': bola(0, 0, 0, 1.0); camara(64, 64, 2.12, (0, 0, 0), (0, -20, 0))
    elif q == 'patova':
        muneco(0, .02, 1, '#c99a78', NE, NE, '#c99a78'); box(0, -.17, .12, .16, .04, .4, mat(CR), 0); box(0, -.2, .1, .06, .04, .4, mat(ROJO), 0); box(0, -.26, .66, .5, .06, .12, mat(NE), .02); camara(144, 216, 2.16, (0, 0, -.02), (0, -6, 1.6))
    else: paleta(q[-1]); suelta((384, 128), 24, 8, 8, 0)
    S.render.filepath = f'{OUT}/{q}.png'; S.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)
