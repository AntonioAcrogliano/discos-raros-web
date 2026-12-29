"""
El boliche, hecho en Blender: blender -b --factory-startup --python scripts/blender/boliche.py -- [club,calle,patio]
Deja public/boliche/<parte>.glb y paleta-<parte>.png. Después hay que achicar cada uno (de 4 MB a 1):
  npx -y @gltf-transform/cli meshopt public/boliche/<parte>.glb public/boliche/<parte>.glb --quantize-position 14 --quantize-texcoord 16 --quantize-color 8
Las medidas son las de src/scenes/boiler/club.ts (CLUB, PALCO, BARRA…): si se tocan allá, se tocan acá.
Lo que se mueve o se prende (luces, haces, leds, baldosas, tele) sigue en el código.
"""
import os, sys, math, random
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from kit import *
import kit
SALIDA = os.path.join(AQUI, '..', '..', 'public', 'boliche')
QUE = (sys.argv[sys.argv.index('--')+1:] or ['club'])[0].split(',')
PI = math.pi
ROJO, AM, VE, VC, ROSA, CR, NE = '#ff004a', '#ffe600', '#016239', '#028a50', '#fee0ea', '#f9f2e8', '#1a1720'
HIERRO, METAL, CROMO, GOMA = '#4a4658', '#8a889c', '#c8cad8', '#2a2734'
CICLO = [ROJO, AM, VC, ROSA]
R = random.Random(7)

# --- Medidas (iguales a club.ts) ------------------------------------------------------------------
HW, BZ, FZ, CY = 16, -12.5, 9.6, 7.8
PH, DEEP, PFZ, STR = 1.5, 4.2, 3.0, 2.8
SX, RZ = HW-DEEP, BZ+DEEP
BAR = dict(x0=4.8, x1=11.8, front=-10.95, h=1.05)
PX, PW, PEND, PCEIL = -8, 1.6, -17.5, PH+3.5
B0, B1, BB, STALL = -12, -4, -21.5, -10.8
S0, S1, SZ0, SZ1, SY, SC = -0.4, 11.6, -22, -14, -3.0, 0.6
E0, E1, EZ0, EZ1 = PX+PW, S0, -16.8, -14.8

def vinilo(x, y, z, r, color, rot=(0, 0, 0), lados=16):
    """Un disco de verdad, con surcos, mirando a +z."""
    with grupo(M((x, y, z), rot)):
        g = (PI/2, 0, 0); p = [(r, 0), (r, .03)]
        for k in (.94, .86, .85, .72, .71, .58, .57): p.append((r*k, .03+(.008 if k in (.86, .72, .58) else 0)))
        torno(p+[(r*.42, .03)], 0, 0, 0, '#22222c', lados, g, suave=False); torno([(r*.42, .034), (r*.06, .036)], 0, 0, 0, color, lados, g, suave=False); torno([(r*.05, .042), (0, .042)], 0, 0, 0, NE, 8, g, suave=False); [caja(r*.36, r*.05, .004, 0, q*r*.22, .04, NE) for q in (-1, 1)]
def smiley(x, y, z, r, rot=(0, 0, 0), color=AM, prende=.0, lentes=False):
    with grupo(M((x, y, z), rot)):
        bola(r, 0, 0, 0, color, 14, 8, (1, 1, .42), prende=prende, saca=lambda n, c: c.z < -.05*r)
        def sobre(px, py): return .42*math.sqrt(max(0, r*r-px*px-py*py))+.012*r
        if lentes:
            for s in (-1, 1): caja(r*.62, r*.36, .08*r, s*r*.36, r*.2, sobre(r*.36, r*.2)+.03*r, NE, .06*r, (0, s*.24, 0)); caja(r*.2, .05*r, .02*r, s*r*.42, r*.28, sobre(r*.4, r*.28)+.1*r, '#6a7aa0', 0, (0, s*.24, .5))
            caja(r*.2, r*.08, .08*r, 0, r*.27, sobre(0, r*.27)+.02*r, NE)
        else:
            for s in (-1, 1): bola(r*.13, s*r*.3, r*.26, sobre(r*.3, r*.26), NE, 8, 4, (1, 1.8, .3))
        cano([(r*.58*math.cos(a), -r*.02+r*.55*math.sin(a), sobre(r*.58*math.cos(a), r*.55*math.sin(a))) for a in [PI+PI*i/10 for i in range(11)]], r*.05, NE, 5)
def neon(t, x, y, z, alto, color, rot=(0, 0, 0)):
    """Un cartel: las letras prendidas, sobre una chapa."""
    letras(t, x, y, z, alto*1.25, color, .05, rot, 'C:/Windows/Fonts/comicbd.ttf', prende=1)
def cabezal(x, y, z):
    """Una cabeza móvil colgada, mirando para abajo (de ahí sale el haz)."""
    caja(.34, .13, .3, x, y+.12, z, HIERRO, .03)
    for s in (-1, 1): caja(.05, .34, .16, x+s*.17, y-.08, z, METAL, .015)
    torno([(.1, .16), (.15, .08), (.15, -.12), (.125, -.2)], x, y-.12, z, '#33303e', 8); torno([(.125, -.2), (0, -.17)], x, y-.12, z, CR, 8, prende=.9, suave=False)
def bafle(w, h, d, conos, bocina=True):
    """Un parlante con conos hundidos y rejilla, centrado."""
    caja(w, h, d-.04, 0, 0, -.02, '#33303c', .035); caja(w-.08, h-.08, .03, 0, 0, d/2-.02, '#221f2a', .01)
    for cx, cy, r in conos:
        torno([(r, .0), (r*1.0, .035), (r*.9, .045), (r*.82, .02), (r*.42, -.05), (r*.36, -.05), (0, -.015)], cx, cy, d/2-.0, '#4c4858', 12, (PI/2, 0, 0), suave=False)
        torno([(r*1.02, .036), (r*.9, .046)], cx, cy, d/2, METAL, 12, (PI/2, 0, 0), suave=False)
    for s in (-1, 1):
        for t in (-1, 1): caja(.09, .09, .09, s*(w/2-.03), t*(h/2-.03), d/2-.05, METAL)
    if bocina: caja(w*.6, .15, .04, 0, h*.5-.14, d/2, '#4c4858', .02); caja(w*.5, .07, .045, 0, h*.5-.14, d/2+.006, '#15131a')
def botella(x, y, z, h, c, tipo):
    r = .042 if tipo < 2 else .034; p = [[(r, 0), (r, h*.55), (r*.35, h*.72), (r*.35, h*.95), (r*.45, h)], [(r*.9, 0), (r*1.1, h*.3), (r*.9, h*.58), (r*.4, h*.66), (r*.4, h)], [(r, 0), (r, h*.6), (r*.4, h*.85), (r*.4, h)]][tipo]
    torno(p, x, y, z, c, 5); torno([(r*.5, h*.93), (0, h*1.08)], x, y, z, R.choice([NE, AM, ROJO, '#c9a227']), 5)
    caja(r*1.5, h*.18, .004, x, y+h*.32, z+r*.98, R.choice([CR, CR, ROSA, NE]))

# --- SALON ----------------------------------------------------------------------------------------
def salon():
    z = Zona('salon'); usar(z)
    # Paredes (la de la entrada con la puerta, la del fondo con el hueco del pasillo).
    pared((-HW, BZ), (HW, BZ), 0, CY, 'ladrillo', huecos=[(PX-PW+HW, PX+PW+HW, PH, PCEIL)])
    pared((-HW, FZ), (-HW, BZ), 0, CY, 'ladrillo'); pared((HW, BZ), (HW, FZ), 0, CY, 'ladrillo'); pared((HW, FZ), (-HW, FZ), 0, CY, 'ladrillo')
    suelo(-HW, HW, BZ, FZ, CY, 'techo', 2.4, 1.1, arriba=False)
    # Zócalo y cornisa.
    for s in (-1, 1):
        caja(.12, .5, FZ-PFZ-STR, s*(HW-.06), .25, (FZ+PFZ+STR)/2, '#3b2c4d', .03); caja(.22, .16, FZ-BZ, s*(HW-.11), CY-.08, (FZ+BZ)/2, '#4c3a62', .05)
    caja(2*HW, .16, .22, 0, CY-.08, BZ+.11, '#4c3a62', .05)
    for s in (-1, 1): caja(HW-1.4, .5, .1, s*(HW+1.4)/2, .25, FZ-.05, '#3b2c4d', .03)
    # Pilastras con arcos de ladrillo entre una y otra; en cada paño, un disco gigante o afiches.
    zs = [BZ+1.8+i*3.2 for i in range(6)]
    for i, pz in enumerate(zs):
        for s in (-1, 1):
            x = s*(HW-.15); caja(.3, CY, .55, x, CY/2, pz, '#5a4674', .06, corte=2.6); caja(.44, .3, .72, x, PH+.15 if pz < PFZ else .15, pz, '#45345a', .06); caja(.44, .2, .72, x, 6.45, pz, '#6d558c', .06); caja(.14, 2.1, .2, s*(HW-.33), 5.2, pz, '#2a2036', .03)
            z.tira((s*(HW-.62), 4.4, pz), (s*(HW-.62), 6, pz), CICLO[(i*2+(1 if s > 0 else 0)) % 4], 1.5, 1.0, 2)
        caja(2*HW, .3, .16, 0, CY-.15, pz, '#4c3a62', 0, corte=2); caja(2*HW, .05, .34, 0, CY-.31, pz, '#6d558c', 0, corte=2)
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        m, rad = (a+b)/2, (b-a)/2-.32
        for s in (-1, 1):
            for k in range(9):
                q = PI*(k+.5)/9; caja(.16, .42, .3, s*(HW-.07), 6.0+rad*.95*math.sin(q), m+rad*math.cos(q), '#7d62a0' if k % 2 else '#66508a', 0, (PI/2-q, 0, 0))
            q = (i+(s > 0)) % 5; x = s*(HW-.07); ry = -s*PI/2
            if q in (0, 3): vinilo(x, 5.0, m, 1.0, [ROJO, AM, VC, ROSA, AM][(i+(s > 0)*2) % 5], (0, ry, 0))
            elif q == 1:
                for j in range(3): afiche((i*3+j+(s > 0)*5) % 16, x, 5.0+.12*((j % 2)*2-1), m+(j-1)*.86, .8, (0, ry, .06*((j*7+i) % 3-1)))
            elif q == 2:
                for j in range(4): afiche((i*5+j*3+(s > 0)*2) % 16, x+s*.0, 4.6+(j//2)*.92, m+(j % 2-.5)*.92, .84, (0, ry, 0), NE)
            else: smiley(x+s*.02, 5.05, m, .95, (0, ry, 0), lentes=s > 0)
            z.luz((s*(HW-1.5), 6.6, m), '#ffd9b0', .5, 1.5); caja(.1, .1, .5, s*(HW-.55), 6.75, m, GOMA); caja(.5, .05, .05, s*(HW-.3), 6.78, m, GOMA)
    # La pared de adelante: carita gigante arriba de la puerta y persianas de afiches.
    smiley(0, 5.35, FZ-.06, 1.25, (0, PI, 0), lentes=True); z.luz((0, 6.6, FZ-1.6), CR, 1.1, 1.8)
    for s in (-1, 1):
        for i in range(8): afiche((i*7+(s > 0)*3) % 16, s*(3.1+(i % 4)*1.02), 1.7+(i//4)*1.04+.05*((i*5) % 3-1), FZ-.03, .96, (0, PI, .05*((i*5) % 3-1)))
        vinilo(s*10, 4.6, FZ-.04, 1.5, [ROJO, VC][s > 0], (0, PI, 0), 24); z.luz((s*10, 6.4, FZ-1.5), '#ffd9b0', .9, 1.7); z.luz((s*4.6, 4.2, FZ-1.6), '#ffd9b0', .7, 1.5)
    # La puerta por adentro: solo caras que miran al salón (desde la vereda no se tiene que ver nada).
    solo = dict(saca=lambda n, c: n.z > -.2); dw, dh = 1.15, 2.7
    caja(2*dw+.4, dh+.2, .16, 0, (dh+.2)/2, FZ, NE, .05, **solo)
    for s in (-1, 1):
        c = s*dw/2; caja(dw-.04, dh-.02, .1, c, dh/2, FZ-.08, '#9a1038', .02, **solo)
        for y in (.42, 2.2): caja(dw-.3, .5, .06, c, y+.1, FZ-.13, '#c01848', .04, **solo)
        torno([(.27, 0), (.27, .05), (.2, .06)], c, 1.55, FZ-.12, AM, 12, (-PI/2, 0, 0), suave=False); torno([(.2, .03), (0, .03)], c, 1.55, FZ-.12, '#2a3560', 12, (-PI/2, 0, 0), prende=.6)
        cano([(s*.14, 1.0, FZ-.14), (s*.14, 1.0, FZ-.24), (s*.14, 1.45, FZ-.24), (s*.14, 1.45, FZ-.14)], .025, AM, 5)
    caja(1.5, .56, .14, 0, dh+.55, FZ-.08, NE, .04, **solo); lamina(1.34, .42, 0, dh+.55, FZ-.16, 'cosas', (0, PI, 0), (.5, .75, 1, 1), prende=1); z.luz((0, dh+.4, FZ-.6), VC, .8, 1.0)
    # Techo: caños de aire, bandejas de cables y las torres de luces.
    for s in (-1, 1):
        cil(.38, 21, s*11.2, 6.95, -1.6, '#76708c', 10, (PI/2, 0, 0), tapas=False, corte=1.2)
        for k in range(9): torno([(.41, -.05), (.43, 0), (.41, .05)], s*11.2, 6.95, -11.4+k*2.4, METAL, 10, (PI/2, 0, 0))
        for k in range(4): caja(.5, .3, .06, s*10.95, 6.72, -9+k*4.8, GOMA, .02, (0, 0, s*.8)); cano([(s*11.2, 7.8, -10.2+k*4.8), (s*11.2, 7.3, -10.2+k*4.8)], .02, METAL, 4)
        cano([(s*7.6, 7.55, z0) for z0 in (-12.4, -6, 0, 6, 9.5)], .05, '#a03050', 5); cano([(s*7.85, 7.58, z0) for z0 in (-12.4, -6, 0, 6, 9.5)], .035, METAL, 5)
    def torre(a, b, h=.3):
        a, b = Vector(a), Vector(b); L = (b-a).length; n = max(1, round(L/1.2)); d = (b-a)/n; lado = Vector((0, 0, 1)) if abs(d.x) > abs(d.z) else Vector((1, 0, 0))
        for k in range(n):
            for off, up in ((lado*h/2, 1), (-lado*h/2, 1), (Vector((0, h/2, 0)), 0), (Vector((0, -h/2, 0)), 0)):
                p, q = a+d*k+off, a+d*(k+1)+off; o = (Vector((0, h/2, 0)) if up else lado*h/2)
                for giro in (0, 1):
                    bm = bmesh.new(); l = bm.loops.layers.uv.new('u'); f = bm.faces.new([bm.verts.new(v) for v in (p-o, q-o, q+o, p+o)])
                    for lp, u in zip(f.loops, ((0, 0), (2, 0), (2, 1), (0, 1))): lp[l].uv = u
                    if giro: bmesh.ops.reverse_faces(bm, faces=bm.faces)
                    poner(bm, 'truss', uv='propio')
    for tz in (1.2, -2.2, -6.5): torre((-HW+.4, CY-.42, tz), (HW-.4, CY-.42, tz))
    for tx in (-4, 0, 4): torre((tx, CY-.42, -6.5), (tx, CY-.42, 1.2), .24)
    for i in range(9): cabezal(-8+i*2, CY-.72, (1.2, -2.2, -6.5)[i % 3])
    for x in (-3, -1.8, 1.8, 3):
        caja(.56, .38, .2, x, CY-.75, -2.12, GOMA, .03); caja(.06, .3, .06, x, CY-.6, -2.14, METAL)
        for s in (-1, 1): caja(.03, .36, .2, x+s*.3, CY-.75, -2.0, HIERRO, 0, (0, s*.4, 0))
    # Parlantes colgados en las esquinas del fondo: cuatro cajas en curva.
    for s in (-1, 1):
        for k in range(4):
            with grupo(M((s*(HW-1.35), 7.0-k*.5+k*k*.012, BZ+1.0-k*k*.035), (.02+.1*k, -s*.5, 0))): bafle(1.25, .46, .55, [(-.4, 0, .17), (.4, 0, .17)], False); caja(.3, .34, .03, 0, 0, .27, '#4c4858', .03)
        cano([(s*(HW-1.35), CY, BZ+1.0), (s*(HW-1.35), 7.2, BZ+1.0)], .03, METAL, 4)
    # La tele: marco con chapas y el soporte.
    tx, ty, tz, tw, th = 0, 5.5, BZ+.18, 7.2, 4.05
    for s in (-1, 1): caja(.24, th+.48, .24, s*(tw/2+.12), ty, tz-.06, '#3a3448', .05); caja(tw+.48, .24, .24, 0, ty+s*(th/2+.12), tz-.06, '#3a3448', .05); cano([(s*2.6, CY, tz-.02), (s*2.6, ty+th/2+.2, tz-.02)], .05, METAL, 6)
    for s in (-1, 1):
        for t in (-1, 1): caja(.42, .42, .28, s*(tw/2+.1), ty+t*(th/2+.1), tz-.06, AM if s*t > 0 else ROJO, .08)
        for k in range(3): caja(.5, 1.0, .3, s*(tw/2+.62), ty-1.1+k*1.1, tz-.0, GOMA, .05); torno([(.17, .0), (.17, .03), (.07, -.02), (0, .01)], s*(tw/2+.62), ty-1.1+k*1.1, tz+.15, METAL, 10, (PI/2, 0, 0), suave=False)
    z.luz((0, 5, BZ+2.2), '#b0a0ff', 1.3, 2.2)
    # --- Palcos: frente de chapa, piso de tablas, barandas ---
    pared((-SX, RZ), (SX, RZ), 0, PH, 'chapa', 1.5); suelo(-HW, HW, BZ, RZ, PH, 'tablas', 1.8)
    for s in (-1, 1):
        a, b = (s*SX, RZ), (s*SX, PFZ); pared(*((b, a) if s > 0 else (a, b))[::1], 0, PH, 'chapa', 1.5) if False else pared(*((a, b)[::-1] if s < 0 else (a, b))[::-1], 0, PH, 'chapa', 1.5)
        suelo(min(s*SX, s*HW), max(s*SX, s*HW), RZ, PFZ, PH, 'tablas', 1.8)
        # Escalera de verdad: nueve escalones.
        for k in range(9):
            y = PH*(1-(k+.5)/9); za = PFZ+STR*k/9; caja(DEEP, .07, STR/9+.04, s*(HW-DEEP/2), y-.035, za+STR/18, '#5a4674', .012, corte=1.4); caja(DEEP, PH/9, .03, s*(HW-DEEP/2), y-PH/18-.03, za+STR/9-.03, '#33263f', corte=1.4)
        bm = bmesh.new(); xs = s*(SX+.001); pts = [(0, PFZ)]+[(0, PFZ+STR)]+[(PH*(1-(k+.5)/9), PFZ+STR*(k+1)/9) if e == 0 else (PH*(1-(k+.5)/9), PFZ+STR*k/9) for k in range(8, -1, -1) for e in (0, 1)]
        f = bm.faces.new([bm.verts.new((xs, y, zz)) for y, zz in pts]); f.normal_update()
        if f.normal.x*s > 0: f.normal_flip()
        bmesh.ops.triangulate(bm, faces=bm.faces); poner(bm, '#4c3a62')
    def baranda(a, b, h=PH, bajo=None):
        a, b = Vector((a[0], h, a[1])), Vector((b[0], h if bajo is None else bajo, b[1])); L = (b-a).length; n = max(1, round(L/1.9)); up = Vector((0, 1, 0))
        cano([a.lerp(b, k/(n*2))+up*.95 for k in range(n*2+1)], .042, AM, 6)
        for q in (.3, .6): cano([a.lerp(b, k/n)+up*q for k in range(n+1)], .012, CROMO, 4)
        for k in range(n+1):
            p = a.lerp(b, k/n); torno([(.075, 0), (.075, .03), (.032, .05), (.028, .9), (.045, .95)], p.x, p.y, p.z, '#33303e', 6)
    baranda((-SX, RZ+.012), (SX, RZ+.012))
    for s in (-1, 1): baranda((s*(SX-.012), RZ), (s*(SX-.012), PFZ)); baranda((s*(SX-.012), PFZ), (s*(SX-.012), PFZ+STR*.8), PH, PH*.2)
    barra(z); sillones(z)
    with nodo('neonBarra', (8.3, PH+3.95, BZ+.1)): neon('BARRA', 8.3, PH+3.95, BZ+.08, .62, ROSA)
    with nodo('neonBanos', (PX, PCEIL+.75, BZ+.1)): neon('BAÑOS', PX, PCEIL+.75, BZ+.08, .5, '#20e080')
    z.luz((PX, PCEIL+.75, BZ+.7), '#20e080', 1.0, .8)
    for s in (-1, 1): z.luz((s*13.5, 1.0, 7.6), CICLO[1 if s > 0 else 0], .5, 1.4)
    return z

def barra(z):
    x0, x1, front, h = BAR['x0'], BAR['x1'], BAR['front'], BAR['h']; cx, L, top, deep = (x0+x1)/2, x1-x0, PH+h, .55; cz = front-deep/2
    caja(L, h-.05, deep-.08, cx, PH+h/2, cz-.02, '#3a2030'); caja(L+.24, .08, deep+.22, cx, top, cz+.03, 'madera', .025, tile=1.2, corte=.8); caja(L, .1, deep, cx, PH+.05, cz, '#1c1420')
    n = 7
    for k in range(n):  # frente capitoné, con botones dorados
        px = x0+L*(k+.5)/n; caja(L/n-.08, h-.34, .07, px, PH+h/2-.02, front-.01, '#b01a48' if k % 2 else '#8a1238', .035)
        for a in (-1, 1):
            for b in (-1, 0, 1): bola(.018, px+a*.22, PH+h/2+b*.24, front+.03, '#e0b83a', 4, 2)
        caja(.05, h-.2, .06, x0+L*k/n, PH+h/2, front, '#c9a227', .012)
    cano([(x0, PH+.2, front+.17), (x1, PH+.2, front+.17)], .025, '#e0b83a', 6, corte=1)
    for k in range(5): cano([(x0+.2+k*(L-.4)/4, PH+.2, front+.17), (x0+.2+k*(L-.4)/4, PH+.12, front)], .015, '#e0b83a', 4)
    # Atrás: espejo, estantes con luz y botellas.
    by = PH+1.2; caja(L-.1, 2.0, .06, cx, by+.75, BZ+.03, '#3a2438', .02); lamina(L-.5, 1.8, cx, by+.75, BZ+.07, 'cosas', recorte=(0, .76, .12, 1), corte=.7)
    for s in (-1, 1): caja(.16, 2.3, .34, cx+s*(L/2-.05), by+.75, BZ+.17, 'madera', .03, tile=1.2)
    caja(L+.2, .14, .4, cx, by+1.95, BZ+.2, 'madera', .04, tile=1.2)
    for sy in (by, by+.58, by+1.16):
        caja(L-.2, .05, .28, cx, sy, BZ+.16, 'madera', .01, tile=1.2); caja(L-.3, .015, .02, cx, sy-.03, BZ+.29, '#ffd070', prende=1)
        z.tira((x0+.4, sy+.3, BZ+.42), (x1-.4, sy+.3, BZ+.42), '#ffb060', 2.4, .55, 7); x = x0+.32
        while x < x1-.3: botella(x, sy+.025, BZ+.14+R.random()*.05, .27+R.random()*.15, R.choice([VC, AM, '#d0641a', ROSA, '#3a9fe0', CR, ROJO, '#7a3aa0', '#8a4a20']), R.randrange(3)); x += .15+R.random()*.07
    caja(L-.4, .75, .4, cx, PH+.38, BZ+.2, '#2a2030', .02); lamina(1.4, .6, x0+1.2, PH+.42, BZ+.41, 'cosas', recorte=(0, .5, .5, .75), prende=.8); lamina(1.0, .42, x1-1.1, PH+.45, BZ+.41, 'cosas', recorte=(.5, .25, 1, .5)); z.luz((x0+1.2, PH+.5, BZ+.8), '#a0d8ff', .5, .6)
    # Sobre la barra: canillas, vasos, coctelera, caja registradora y el enano de anteojos.
    y = top+.04
    for gx in (.45, .6, 1.4, 2.9, 4.45, 4.6, 6.3): torno([(.028, 0), (.036, .13), (.03, .13), (.024, .02)], x0+gx, y, cz+.1, '#bfe4f0', 6); torno([(.028, .03), (.032, .1), (0, .1)], x0+gx, y, cz+.1, R.choice([AM, ROJO, '#ff8a2a']), 6)
    torno([(.05, 0), (.06, .16), (.035, .2), (.03, .26), (0, .27)], x0+3.6, y, cz-.02, CROMO, 8)
    caja(.7, .07, .14, x0+5.42, y+.34, cz-.08, CROMO, .03)
    for k in range(3): cil(.035, .32, x0+5.2+k*.22, y+.16, cz-.08, CROMO, 6); caja(.05, .2, .07, x0+5.2+k*.22, y+.48, cz-.06, (AM, ROJO, VC)[k], .015); cano([(x0+5.2+k*.22, y+.32, cz), (x0+5.2+k*.22, y+.3, cz+.08), (x0+5.2+k*.22, y+.22, cz+.09)], .014, CROMO, 4)
    caja(.42, .2, .34, x0+2.1, y+.1, cz-.06, '#c9a227', .03); caja(.4, .2, .1, x0+2.1, y+.3, cz-.14, '#a08018', .03, (-.3, 0, 0)); lamina(.3, .12, x0+2.1, y+.31, cz-.07, 'cosas', (-.3, 0, 0), (.5, .25, 1, .5), prende=.8)
    with grupo(M((x1-.45, y, cz-.02), (0, -.35, 0))):
        torno([(.1, 0), (.12, .1), (.09, .24), (.05, .28)], 0, 0, 0, '#2a5ac0', 8); bola(.075, 0, .33, .01, '#e8b088', 8, 5); torno([(.085, .36), (.07, .42), (0, .6)], 0, 0, 0, ROJO, 8); torno([(.07, .33), (.05, .22), (0, .14)], 0, 0, .035, CR, 6); caja(.13, .035, .03, 0, .355, .075, NE, .008); caja(.24, .02, .04, 0, .12, .0, '#c9a227')
    for lx in (cx-2.4, cx, cx+2.4):
        ly = top+1.55; cano([(lx, CY, cz), (lx, ly+.2, cz)], .012, GOMA, 4); torno([(.24, -.06), (.2, .06), (.07, .16), (.04, .22)], lx, ly, cz, '#c01848', 10); torno([(.225, -.055), (.05, .1)], lx, ly, cz, '#ffe9a0', 10, prende=.95, saca=lambda n, c: False); torno([(.05, .1), (.225, -.055)], lx, ly, cz, '#ffe9a0', 10, prende=.95); bola(.07, lx, ly-.03, cz, '#fff6d0', 8, 5, prende=1)
        z.luz((lx, ly-.12, cz+.05), '#ffc870', 1.5, .95)
    z.tira((x0+.3, PH+.1, front+.3), (x1-.3, PH+.1, front+.3), ROJO, 2.4, .6, 6); z.luz((cx, PH+3.9, BZ+.7), ROSA, 1.4, 1.0)
    for s in (-1, 1): afiche(5 if s > 0 else 4, cx+s*4.05, PH+1.9, BZ+.03, .9, marco=NE)
    with grupo(M((13.9, 0, BZ+.02))): afiche(9, 0, PH+1.9, .02, .9, marco=NE)

def sillones(z):
    for s in (-1, 1):
        with grupo(M((s*HW, PH, 0), (0, -s*PI/2, 0))):   # x = a lo largo, z = desde la pared hacia la pista
            for i, zz in enumerate((-9.1, -5.9, -2.7)):
                o = zz*s; c, c2 = (('#7a3ab0', '#6a2f9c') if (i+(s > 0)) % 2 == 0 else ('#c01848', '#a01440')); L = 2.4
                caja(L-.3, .2, .72, o, .2, .66, c2, .04)
                for k in range(3): caja((L-.36)/3-.02, .16, .74, o+(k-1)*(L-.36)/3, .37, .68, c, .05); caja((L-.36)/3-.02, .62, .2, o+(k-1)*(L-.36)/3, .7, .25, c, .07, (-.1, 0, 0)); [bola(.022, o+(k-1)*(L-.36)/3+q*.17, .74, .36, '#e0b83a', 4, 2) for q in (-1, 1)]
                caja(L-.1, .78, .14, o, .48, .1, c2, .05)
                for e in (-1, 1): caja(.18, .5, .92, o+e*(L/2-.09), .33, .52, c2, .05); cil(.115, .94, o+e*(L/2-.09), .6, .52, c, 8, (PI/2, 0, 0))
                for e in (-1, 1):
                    for f in (.2, .9): cil(.035, .1, o+e*(L/2-.14), .05, f, '#c9a227', 6)
                caja(.34, .32, .12, o-s*(L/2-.42), .6, .42, (AM, VC, ROSA)[(i*2+(s > 0)) % 3], .05, (-.35, .2, .15))
                z.luz((s*(HW-.9), PH+2.2, zz), '#ff9ad0', .7, 1.2)
                caja(.3, .16, .12, o, 2.45, .08, '#c9a227', .03); torno([(.14, 0), (.09, .2)], o, 2.5, .2, '#ffd9a0', 8, prende=.9)
        for zz in (-11.9, .9):
            x = s*(HW-DEEP+.9); torno([(.24, 0), (.24, .03), (.045, .07), (.035, 1.0), (.1, 1.04), (.32, 1.05), (.33, 1.075), (.32, 1.1), (0, 1.1)], x, PH, zz, '#6a4a34', 10, suave=False)
            torno([(.05, 1.1), (.055, 1.2)], x, PH, zz, '#ff9a3a', 6, prende=.8); torno([(.02, 1.12), (0, 1.24)], x, PH, zz, '#fff0a0', 5, prende=1); torno([(.03, 1.1), (.036, 1.22), (.03, 1.22), (.026, 1.12)], x+.15, PH, zz-.1, '#bfe4f0', 6); z.luz((x, PH+1.4, zz), '#ffb050', .7, .8)
        # Macetas con helechos de plástico en las puntas de los palcos.
        for zz in (2.6,):
            x = s*(HW-.55); torno([(.2, 0), (.28, .42), (.31, .42), (.31, .5), (.24, .5), (.22, .42), (0, .42)], x, PH, zz, '#c9a227', 8, suave=False)
            for k in range(7):
                a = k*.9; p = [(x+math.sin(a)*r, PH+.45+h, zz+math.cos(a)*r) for r, h in ((0, 0), (.14, .5), (.36, .72), (.58, .6))]; cano(p, .03, ('#2f9a4a', '#1f7a3a')[k % 2], 3, suave=False)

# --- CABINA ---------------------------------------------------------------------------------------
def cabina():
    z = Zona('cabina'); usar(z); BZZ, H = 2.5, 1.0
    caja(3.6, H-.06, .82, 0, H/2-.03, BZZ-.02, '#3a2d4c', .03); caja(3.72, .07, .98, 0, H-.035, BZZ, '#5e4a78', .02)
    for s in (-1, 1):
        lamina(1.0, .72, s*1.24, H/2, BZZ+.415, 'chapa', recorte=(0, 0, 1.4, 1)); caja(.1, H-.02, .9, s*1.77, H/2, BZZ, METAL, .025)
        for y in (.08, H-.12): caja(.14, .14, .94, s*1.77, y, BZZ, CROMO, .03)
    caja(1.44, .8, .04, 0, H/2, BZZ+.4, '#15131a', .02)
    # Bandejas: plato, brazo, pitch y botones. (El disco que gira lo pone el código.)
    for s in (-1, 1):
        x = s*1.1; caja(.8, .08, .7, x, H+.04, BZZ-.06, '#5c5a6c', .018); torno([(.335, .0), (.335, .02), (.3, .022)], x-.04*0, H+.066, BZZ-.06, CROMO, 14, suave=False)
        cil(.05, .06, x+.32, H+.11, BZZ-.3, CROMO, 8); cano([(x+.32, H+.14, BZZ-.32), (x+.33, H+.135, BZZ-.02), (x+.2, H+.115, BZZ+.12)], .012, CROMO, 4); caja(.05, .03, .08, x+.19, H+.11, BZZ+.13, NE)
        caja(.03, .012, .26, x+.35, H+.086, BZZ+.1, NE); caja(.045, .03, .03, x+.35, H+.095, BZZ+.08+s*.05, CR, .006); cil(.035, .02, x-.33, H+.09, BZZ+.2, VC, 8, prende=.8); caja(.06, .02, .04, x-.33, H+.09, BZZ+.1, ROJO, prende=.8)
    # Mezclador.
    caja(.62, .1, .68, 0, H+.05, BZZ, '#2e2b38', .02); caja(.56, .01, .2, 0, H+.103, BZZ+.2, '#454154')
    for i in range(4):
        for j in range(4): cil(.02, .035, -.24+i*.16+(.0), H+.115, BZZ-.28+j*.085 if j < 3 else BZZ-.0, (CR, CR, AM, ROJO)[j], 6) if i not in (1, 2) or j != 9 else None
        caja(.012, .006, .15, -.24+i*.16, H+.11, BZZ+.17, NE); caja(.045, .03, .025, -.24+i*.16, H+.12, BZZ+.12+.03*((i*7) % 4), CR, .005)
    caja(.2, .006, .015, 0, H+.11, BZZ+.29, NE); caja(.02, .03, .045, .03, H+.12, BZZ+.29, CR, .005)
    # Auriculares, una birra, y el enanito de la suerte.
    cano([(-.62+.13*math.cos(a), H+.08+.0*a, BZZ+.28+.13*math.sin(a)) for a in [PI*k/8 for k in range(9)]], .018, NE, 5)
    for s in (-1, 1): cil(.055, .05, -.62+s*.13, H+.045, BZZ+.27, ROJO, 8)
    torno([(.035, 0), (.035, .16), (.014, .22), (.014, .28)], .56, H, BZZ+.3, '#6a3a16', 6); caja(.05, .06, .002, .56, H+.09, BZZ+.335, AM)
    # Cajones de discos y máquinas de humo a los costados.
    for s in (-1, 1):
        x = s*2.36; caja(.66, .5, .5, x, .25, BZZ-.45, 'madera', .015, tile=1); caja(.58, .02, .42, x, .505, BZZ-.45, NE)
        for k in range(11): caja(.03, .32, .32, x-.25+k*.05, .5, BZZ-.45, R.choice([CR, ROJO, AM, VC, ROSA, '#3a8fd0', '#ff8a2a', '#22222c']), 0, (0, 0, R.random()*.2-.1))
        caja(.4, .2, .3, x+s*.14, .1, BZZ+.2, GOMA, .03); torno([(.06, 0), (.08, .1), (.06, .1), (.05, .02)], x+s*.14, .2, BZZ+.2, METAL, 8)
        with grupo(M((s*3.35, .68, BZZ-.5))): bafle(.98, 1.36, .78, [(0, -.12, .4)], False); caja(.7, .1, .05, 0, .52, .38, '#15131a')
        with grupo(M((s*3.35, 1.4, BZZ-.5))): caja(.9, .08, .7, 0, 0, 0, GOMA, .02)
        with nodo('bafleD' if s > 0 else 'bafleI', (s*3.35, 2.06, BZZ-.5)):
            with grupo(M((s*3.35, 2.06, BZZ-.5))): bafle(.92, 1.22, .72, [(0, -.24, .3), (0, .2, .13)])
    cano([(1.8, .05, BZZ+.3), (2.2, .02, BZZ+.5), (2.7, .02, BZZ+.35), (3.0, .05, BZZ)], .018, NE, 4)
    z.luz((0, 2.6, BZZ+1.6), CR, .9, 2.0); z.luz((0, 2.2, BZZ-.4), '#ffd9b0', .8, 1.2)
    for s in (-1, 1): z.luz((s*3.2, 2.4, BZZ+2.2), (ROJO, AM)[s > 0], .9, 1.8)
    return z

# --- ATRAS: pasillo y baño ------------------------------------------------------------------------
def atras():
    z = Zona('atras'); usar(z); y = PH; xl, xr = PX-PW, PX+PW; L = BZ-PEND
    pin = lambda x: (lambda p: ((BZ-p.z)/6.4*(1 if x < 0 else -1), (p.y-PH)/3.5))
    pared((xl, BZ), (xl, PEND), y, PCEIL, 'pintadas', uv=lambda p: ((BZ-p.z)/L*.98, (p.y-PH)/3.5), paso=.5)
    pared((xr, PEND), (xr, BZ), y, PCEIL, 'pintadas', uv=lambda p: ((p.z-PEND)/L*.98, (p.y-PH)/3.5), paso=.5, huecos=[(EZ0-PEND, EZ1-PEND, y, PCEIL)])
    suelo(xl, xr, PEND, BZ, y, 'baldosa', 1.1, .6); suelo(xl, xr, PEND, BZ, PCEIL, 'techo', 2, .8, arriba=False)
    # Marco de la puerta, visto desde la pista.
    for s in (-1, 1): caja(.24, 3.5, .34, PX+s*(PW+.1), y+1.75, BZ+.06, '#3a2d4c', .06); caja(.05, 3.4, .04, PX+s*(PW-.02), y+1.7, BZ+.24, VC, prende=.9)
    caja(2*PW+.44, .26, .34, PX, PCEIL+.1, BZ+.06, '#3a2d4c', .06); z.luz((PX, PCEIL-.4, BZ+.6), VC, 1.0, 1.1)
    for x, r, c in ((xl+.25, .09, '#a03050'), (xl+.5, .06, METAL), (xr-.25, .11, '#6a7a8a')):
        cano([(x, PCEIL-.2, BZ-.05-k*L/5) for k in range(6)], r, c, 6)
        for k in range(3): torno([(r*1.3, -.04), (r*1.3, .04)], x, PCEIL-.2, BZ-.9-k*1.6, GOMA, 6, (PI/2, 0, 0), suave=False)
    caja(.2, .09, 1.6, PX, PCEIL-.06, BZ-L*.55, METAL, .02); z.tira((PX, PCEIL-.35, BZ-L*.55-.6), (PX, PCEIL-.35, BZ-L*.55+.6), '#d8e8ff', 2.0, 1.3, 2)
    caja(.1, 1.0, .5, xl+.05, y+1.45, BZ-.6, GOMA, .02); caja(.06, .4, .36, xl+.1, y+1.6, BZ-.6, '#3a5ac0', .02); caja(.07, .3, .09, xl+.13, y+1.55, BZ-.76, NE, .02); cano([(xl+.13, y+1.42, BZ-.76), (xl+.16, y+1.0, BZ-.7), (xl+.12, y+1.1, BZ-.5)], .012, METAL, 4)
    for i, (dz, dy, a) in enumerate(((1.5, 1.95, .1), (4.4, 1.8, -.12))): afiche((9, 13)[i], xl+.012, y+dy, BZ-dz, .7, (0, PI/2, a))
    # El baño.
    d = PEND-BB; bw = B1-B0; az = lambda a, b, **k: pared(a, b, y, PCEIL, 'azulejo', 1.7, .6, **k)
    az((B0, BB), (B1, BB)); az((B0, PEND), (B0, BB)); az((B1, BB), (B1, PEND)); az((xl, PEND), (B0, PEND)); az((B1, PEND), (xr, PEND))
    suelo(B0, B1, BB, PEND, y, 'damero', 1.5, .6); suelo(B0, B1, BB, PEND, PCEIL, 'techo', 2, .9, arriba=False)
    a0, a1 = -10.2, -5.0; sl = a1-a0; sc = (a0+a1)/2
    caja(sl, .07, .58, sc, y+.86, BB+.29, '#e8e4dc', .02, corte=.6); caja(sl-.1, .24, .5, sc, y+.7, BB+.25, '#4a3a5c', .02); [caja(.06, .84, .44, a0+.1+k*(sl-.2)/3, y+.42, BB+.24, METAL, .015) for k in range(4)]
    for k in range(3):
        sx = a0+sl/3*(k+.5); torno([(.0, .0), (.14, .02), (.2, .09), (.25, .1), (.25, .14), (.19, .13), (.12, .04), (0, .035)], sx, y+.83, BB+.31, '#ffffff', 10, suave=False)
        cano([(sx, y+.89, BB+.06), (sx, y+1.1, BB+.06), (sx, y+1.13, BB+.16), (sx, y+1.06, BB+.22)], .018, CROMO, 5); [cil(.03, .05, sx+s*.12, y+.93, BB+.08, (ROJO, '#3a8fd0')[s > 0], 6) for s in (-1, 1)]
        cano([(sx, y+.83, BB+.3), (sx, y+.55, BB+.3), (sx+.08, y+.48, BB+.2), (sx+.08, y+.48, BB+.03)], .03, METAL, 5)
        caja(1.36, 1.16, .05, sx, y+1.8, BB+.03, '#c9a227', .02); lamina(1.24, 1.04, sx, y+1.8, BB+.062, 'cosas', recorte=((0, .75, .5, 1), (.18, .82, .5, 1), (.18, .82, .5, 1))[k], prende=.62)
        for q in range(4): bola(.045, sx-.5+q*.33, y+2.48, BB+.09, '#fff3c4', 6, 4, prende=1)
        caja(1.36, .1, .08, sx, y+2.48, BB+.04, METAL, .02); z.luz((sx, y+2.45, BB+.45), '#ffe9b8', 1.1, 1.0)
    # Cubículos: paneles, puertas con chapa, inodoros, y uno ocupado.
    sd = STALL-B0; each = d/3
    for k in range(4): caja(sd, 2.0, .06, B0+sd/2, y+1.18, BB+k*each+(.03 if k == 0 else -.03 if k == 3 else 0), '#3a8a78', .012); caja(.09, 2.3, .1, STALL, y+1.15, BB+k*each+(.05 if k == 0 else -.05 if k == 3 else 0), CROMO, .015)
    caja(.07, .07, d, STALL, y+2.28, (BB+PEND)/2, CROMO, .015)
    for k in range(3):
        zz = BB+(k+.5)*each; ab = .5 if k == 2 else 0
        with grupo(M((STALL, y, zz-each/2+.08), (0, ab, 0))):
            w = each-.2; caja(.05, 1.75, w, 0, 1.12, w/2, '#46a08c', .012); caja(.02, .7, w-.3, .03, 1.45, w/2, '#3a8a78', .01); caja(.02, .5, w-.3, .03, .68, w/2, '#3a8a78', .01); cil(.05, .03, .04, 1.1, w-.14, CROMO, 8, (0, 0, PI/2)); caja(.02, .05, .12, .035, 1.25, w-.16, ROJO if k == 1 else VC, prende=1)
        with grupo(M((B0+.35, y, zz))): torno([(.14, 0), (.12, .15), (.2, .36), (.22, .42), (.16, .43), (.1, .3), (0, .28)], .1, 0, 0, '#f4f0ea', 10, esc=(1.2, 1, 1)); caja(.18, .4, .42, -.25, .72, 0, '#f4f0ea', .03)
        if k == 1: [(caja(.24, .1, .1, STALL-.3, y+.05, zz+e*.1, AM, .03), caja(.12, .3, .1, STALL-.38, y+.2, zz+e*.1, '#4a6ab0', .02)) for e in (-1, 1)]
    cano([(STALL-.2, y+.02, PEND-.35), (STALL+.2, y+.012, PEND-.3), (STALL+.6, y+.012, PEND-.42)], .035, CR, 4)  # papel que se escapa
    for zz in (-19.9, -18.9):  # mingitorios
        with grupo(M((B1, y, zz), (0, -PI/2, 0))): torno([(.0, .42), (.12, .45), (.18, .56), (.19, .62)], 0, 0, .13, '#f4f0ea', 8); caja(.4, .62, .1, 0, .95, .05, '#f4f0ea', .04); [caja(.05, .5, .2, s*.18, .88, .13, '#f4f0ea', .02) for s in (-1, 1)]; cil(.02, .4, 0, 1.45, .06, CROMO, 5); caja(.1, .06, .06, 0, 1.28, .08, CROMO, .01)
    caja(.2, .34, .3, B1-.1, y+1.35, BB+.95, CROMO, .05); torno([(.15, 0), (.19, .5), (.17, .5), (.14, .05)], -4.35, y, PEND-.35, HIERRO, 8, suave=False); [bola(.08, -4.35+R.random()*.16-.08, y+.5, PEND-.35+R.random()*.16-.08, CR, 5, 4) for _ in range(4)]
    cano([(B0+.12, PCEIL-.15, PEND-.1), (B0+.12, PCEIL-.15, BB+.12), (B1-.12, PCEIL-.15, BB+.12)], .07, '#6a7a8a', 6)
    afiche(6, B1-.012, y+1.8, PEND-.9, .6, (0, -PI/2, .08)); afiche(12, -5.2, y+1.75, PEND-.012, .7, (0, PI, 0), NE)
    caja(1.3, .1, .22, -8, PCEIL-.05, -19.4, METAL, .02); caja(1.2, .05, .14, -8, PCEIL-.12, -19.4, '#eaf6ff', prende=1); z.tira((-8.5, PCEIL-.35, -19.4), (-7.5, PCEIL-.35, -19.4), '#d8f0ff', 2.6, 1.7, 2); z.luz((-11.4, y+2.5, -19.5), '#9affd0', .5, 1.0)
    return z

# --- SOTANO ---------------------------------------------------------------------------------------
def sotano():
    z = Zona('sotano'); usar(z); y, h = SY, SC-SY; cx, cz = (S0+S1)/2, (SZ0+SZ1)/2; lad = 'ladrillo_rojo'; top = PCEIL
    suelo(S0, S1, SZ0, SZ1, y, 'damero_rojo', 1.6, .7); suelo(S0, S1, SZ0, SZ1, SC, 'techo', 2.4, 1, arriba=False)
    pared((S0, SZ0), (S1, SZ0), y, SC, lad); pared((S1, SZ1), (S0, SZ1), y, SC, lad); pared((S1, SZ0), (S1, SZ1), y, SC, lad); pared((S0, EZ0), (S0, SZ0), y, SC, lad); pared((S0, SZ1), (S0, EZ1), y, SC, lad)
    # Telón de terciopelo en todo el fondo, con cenefa y borlas.
    bm = bmesh.new(); n = 72; fila = []
    for yy in (y+.02, y+1.1, y+2.2, y+3.0): fila.append([bm.verts.new((S0+.35+(S1-S0-.7)*i/n, yy, SZ0+.2+(.09 if i % 2 else 0)*(1.25-(yy-y)*.2))) for i in range(n+1)])
    for A, B in zip(fila, fila[1:]):
        for i in range(n): bm.faces.new((A[i], A[i+1], B[i+1], B[i]))
    poner(bm, '#c01440', suave=True)
    for k in range(8):
        a = S0+.35+(S1-S0-.7)*k/8; w = (S1-S0-.7)/8; bm = bmesh.new(); arr = [bm.verts.new((a+w*i/6, y+3.25, SZ0+.36)) for i in range(7)]; ab = [bm.verts.new((a+w*i/6, y+2.95-.32*math.sin(PI*i/6), SZ0+.42)) for i in range(7)]
        for i in range(6): bm.faces.new((ab[i], ab[i+1], arr[i+1], arr[i]))
        poner(bm, '#e01a50', suave=True); cano([(a+w*i/6, y+2.94-.32*math.sin(PI*i/6), SZ0+.43) for i in range(7)], .022, '#e0b83a', 4); torno([(0, 0), (.05, .05), (.02, .16), (.035, .2)], a+w, y+2.72, SZ0+.43, '#e0b83a', 5)
    caja(S1-S0-.5, .1, .14, cx, y+3.3, SZ0+.34, '#c9a227', .03)
    # Arcos en las paredes, caños y luces de camarín.
    for k in range(4):
        a = S0+1.5+k*3; [caja(.3, h, .2, a, y+h/2, SZ1-.1, '#7a2a3c', .04)]; caja(.42, .3, .3, a, y+.15, SZ1-.12, '#4a1824', .04)
    for k in range(3):
        a = S0+3+k*3; m = 1.15
        for q in range(7): t = PI*(q+.5)/7; caja(.42, .3, .14, a+m*math.cos(t), y+1.9+m*.9*math.sin(t), SZ1-.06, '#a03a50' if q % 2 else '#7a2a3c', .03, (0, 0, t))
        (vinilo(a, y+1.65, SZ1-.05, .72, (ROSA, AM, ROSA)[k], (0, PI, 0)) if k != 1 else smiley(a, y+1.7, SZ1-.05, .72, (0, PI, 0), ROSA)); z.luz((a, y+2.8, SZ1-.9), '#ffc080', .8, .9)
    for k, zz in enumerate((-20.4, -18.6, -16.8)): afiche((3, 10, 14)[k], S1-.03, y+1.75, zz, 1.1, (0, -PI/2, 0), '#c9a227')
    for x, r, c in ((S1-.5, .12, '#6a3040'), (S1-.8, .07, METAL), (S0+.5, .1, '#6a3040')): cano([(x, SC-.18, SZ0+.5+k*1.9) for k in range(5)], r, c, 6)
    for k in range(5): caja(S1-S0, .2, .18, cx, SC-.1, SZ0+.9+k*1.6, '#4a1c28', .03, corte=1.5)
    # (Los caños: el código pone el tubo y las luces.) Acá la tarima, con sus foquitos apagados.
    for px, pz in ((3.4, -18.8), (7.8, -18.8)):
        torno([(.8, 0), (.8, .04), (.74, .05), (.74, .1), (.77, .11), (.77, .13), (0, .13)], px, y, pz, '#5a1830', 16, suave=False); torno([(.18, .13), (.1, .18), (.06, .3)], px, y, pz, '#e0b83a', 8)
        for k in range(16): a = 2*PI*k/16; bola(.028, px+.775*math.sin(a), y+.08, pz+.775*math.cos(a), AM, 5, 3, prende=.8)
        torno([(.3, -.14), (.24, 0)], px, SC, pz, NE, 10, suave=False); z.luz((px, SC-.4, pz), '#ff5070', 1.7, 1.3)
    for s in (-1, 1):
        with grupo(M(((S0+.85) if s < 0 else (S1-.85), y+.7, SZ0+.95), (0, -s*.4, 0))): bafle(.95, 1.4, .7, [(0, -.28, .33), (0, .26, .2)])
    z.tira((S0+.5, y+.3, SZ0+.8), (S1-.5, y+.3, SZ0+.8), '#ff3a7a', 1.3, 1.0, 5); z.luz((cx, y+2.6, cz), '#a04a90', .6, 2.4)
    with nodo('neonSotano', (cx, y+2.45, SZ0+.5)): neon('SOTANO', cx, y+2.3, SZ0+.45, .62, ROSA)
    with nodo('neonBajada', (E0+.2, PCEIL-.45, (EZ0+EZ1)/2)): neon('SOTANO', E0+.12, PCEIL-.42, (EZ0+EZ1)/2, .3, '#ff3060', (0, -PI/2, 0))
    # La escalera, en su túnel.
    run = E1-E0; rise = PH-SY; n = 14; zc = (EZ0+EZ1)/2
    def baja(x): return PH-rise*(x-E0)/run
    for zz, lado in ((EZ0, 1), (EZ1, -1)):
        a, b = ((E0, zz), (E1, zz)) if lado > 0 else ((E1, zz), (E0, zz)); pared(a, b, y, top, lad, paso=.8)
        for k in range(1): cano([(E0+run*i/8, baja(E0+run*i/8)+.95, zz+lado*.1) for i in range(9)], .03, '#e0b83a', 5)
        for i in range(5): x = E0+run*(i+.5)/5; cano([(x, baja(x)+.95, zz+lado*.1), (x, baja(x)+.9, zz)], .018, '#e0b83a', 4)
    suelo(E0, E1, EZ0, EZ1, top, 'techo', 2, .8, arriba=False); pared((E1, EZ1), (E1, EZ0), SC, top, lad) if False else pared((E1, EZ0), (E1, EZ1), SC, top, lad)
    for k in range(n):
        yy = PH-rise*(k+.5)/n; xa = E0+run*k/n; caja(run/n+.04, .07, EZ1-EZ0, xa+run/n/2, yy-.035, zc, '#6a2a3a', .012); caja(.03, rise/n, EZ1-EZ0, xa+run/n-.03, yy-rise/n/2-.03, zc, '#3a1420')
        if k % 3 == 1: z.luz((xa, yy+1.4, zc), '#ff3a60', .9, 1.0)
    for i in range(3): x = E0+1.2+i*1.9; afiche((2, 7, 11)[i], x, baja(x)+1.8, EZ0+.012, .75, (0, 0, .06*(i-1)))
    for s in (0, 1): caja(.16, 3.5, .14, E0+.02, PH+1.75, (EZ0+.0) if s else EZ1, '#7a2a3c', .03)
    return z

PARTES = {}
if 'club' in QUE: PARTES['club'] = [salon, cabina, atras, sotano]
if 'calle' in QUE or 'patio' in QUE:
    import calle; calle.preparar(globals())
    if 'calle' in QUE: PARTES['calle'] = [calle.vereda, calle.autos]
    if 'patio' in QUE: PARTES['patio'] = [calle.patio]
import time
for n, fs in PARTES.items():
    kit.paleta.clear(); t = time.time(); zs = [f() for f in fs]
    for z in zs: hornear(z)
    ruta = os.path.join(SALIDA, n+'.glb'); [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    exportar(zs, os.path.abspath(ruta)); guardar_paleta(os.path.abspath(os.path.join(SALIDA, f'paleta-{n}.png'))); print('LISTO', n, round(time.time()-t, 1), 's')
