"""La vereda con la fachada (la entrada del sitio), los autos que pasan, y el patio de juegos. Lo llama boliche.py."""
import math, random
from kit import *
import kit
PI = math.pi; R = random.Random(21); G = {}
def preparar(g): G.update(g)
def perfil(pts, ancho, x, y, z, mat, rot=(0, 0, 0), **k):
    """Una silueta (z, y), en sentido antihorario mirada desde +x, estirada a lo ancho en x."""
    bm = bmesh.new(); A = [bm.verts.new((-ancho/2, b, a)) for a, b in pts]; B = [bm.verts.new((ancho/2, b, a)) for a, b in pts]; n = len(pts)
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i+1) % n], A[(i+1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); poner(bm, mat, M((x, y, z), rot), **k)
def hojas(x, y, z, w, h, rot=(0, 0, 0), **k):
    for g in (0, PI): lamina(w, h, x, y, z, 'hojas', (rot[0], rot[1]+g, rot[2]), (0, 0, max(1, round(w)), max(1, round(h))), **k)
def ventana(x, y, z, w, h, luz=None, balcon=False, ry=0, arco=True):
    with grupo(M((x, y, z), (0, ry, 0))):
        caja(w+.3, h+.3, .1, 0, 0, .02, '#5a4660', .03); caja(w, h, .06, 0, 0, .06, '#241a2c')
        for s in (-1, 1):
            for t in (0, 1): caja(w/2-.08, h/2-.08, .03, s*w/4, (t-.5)*h/2, .085, luz or '#2a2840', prende=.75 if luz else 0)
        if luz: caja(w*.3, h*.55, .01, -w*.18, -h*.2, .104, '#1a1420'); bola(w*.13, -w*.18, h*.16, .104, '#1a1420', 6, 4, (1, 1, .1))
        if arco: [caja(.34, .3, .16, (w/2+.12)*math.cos(q), h/2+.12+.35*math.sin(q), .06, '#8a6a86' if i % 2 else '#74586f', 0, (0, 0, q-PI/2)) for i, q in enumerate([PI*(j+.5)/7 for j in range(7)])]
        caja(w+.4, .1, .28, 0, -h/2-.2, .12, '#8a7a90', .03)
        if balcon:
            caja(w+.9, .14, .7, 0, -h/2-.25, .35, '#8a7a90', .04); cano([(-w/2-.4, -h/2+.5, .06), (-w/2-.4, -h/2+.5, .64), (w/2+.4, -h/2+.5, .64), (w/2+.4, -h/2+.5, .06)], .03, '#2c2834', 5)
            for i in range(9): cano([(-w/2-.4+(w+.8)*i/8, -h/2-.2, .64), (-w/2-.4+(w+.8)*i/8+.05*(i % 2*2-1), -h/2+.15, .68), (-w/2-.4+(w+.8)*i/8, -h/2+.5, .64)], .014, '#2c2834', 3)
def aire(x, y, z, ry=0):
    with grupo(M((x, y, z), (0, ry, 0))): caja(.85, .6, .36, 0, 0, .24, '#b8b4c0', .03); torno([(.23, 0), (.23, .03), (.2, .03), (.06, .01), (0, .03)], -.12, 0, .42, '#5a5866', 10, (PI/2, 0, 0), suave=False); cano([(.3, -.3, .2), (.3, -1.2, .06)], .02, '#d8d4dc', 4)
def rueda(x, y, z, r, lado):
    with grupo(M((x, y, z), (PI/2*lado, 0, 0))): torno([(0, -.12), (r, -.12), (r, .08), (r*.86, .12), (r*.6, .12), (r*.55, .08), (r*.2, .1), (0, .14)], 0, 0, 0, '#1c1a22', 10, suave=False); torno([(r*.56, .085), (r*.2, .11), (0, .15)], 0, 0, 0, '#a8a8b8', 10, suave=False)

def auto(c, techo, L, kind):
    """Mira a +x. Un sedán cuadrado de los de acá (sedan) o una camioneta."""
    with grupo(M(rot=(0, PI/2, 0))):   # el perfil se hace en (z, y): z adelante
        f = L/2
        if kind == 'camioneta': bajo = [(-f, .34), (f, .34), (f+.02, .62), (f-.06, .92), (f-1.2, 1.02), (-f, 1.02)]; cab = [(f-1.3, 1.0), (f-1.95, 1.68), (-f+.12, 1.74), (-f+.02, 1.0)]
        else: bajo = [(-f, .34), (f, .34), (f+.03, .55), (f-.03, .8), (f-1.15, .9), (-f+.85, .92), (-f, .86), (-f-.03, .6)]; cab = [(f-1.2, .88), (f-1.85, 1.38), (-f+1.35, 1.4), (-f+.75, .9)]
        perfil(bajo, 1.7, 0, 0, 0, c); perfil([(a, b-.07) for a, b in cab], 1.5, 0, 0, 0, '#2c3c54'); m0, m1 = cab[1], cab[2]
        caja(1.46, .06, abs(m0[0]-m1[0])+.12, 0, m0[1], (m0[0]+m1[0])/2, techo, .02)
        for s in (-1, 1):
            for a, b in ((cab[0], cab[1]), (cab[3], cab[2])): cano([(s*.75, a[1]-.05, a[0]), (s*.73, b[1], b[0])], .035, techo, 4)
            mz = (m0[0]+m1[0])/2; caja(.05, m0[1]-.85, .08, s*.745, (m0[1]+.88)/2, mz, techo); caja(.04, .05, L*.9, s*.86, .62, 0, '#c8cad8'); caja(.03, .03, .16, s*.86, .78, mz-.25, '#c8cad8'); caja(.06, .12, .14, s*.9, .98, cab[0][0]-.2, '#1c1a22', .02)
            caja(.34, .17, .06, s*.58, .66, f+.01, '#fff6d8', prende=1); caja(.12, .1, .06, s*.36, .66, f+.01, '#ff9a3a', prende=.6); caja(.34, .15, .06, s*.6, .68, -f-.02, '#ff1a3a', prende=.95)
            for q in (f-.72, -f+.72): rueda(s*.8, .33, q, .33, s); torno([(.4, -.02), (.42, .0), (.4, .02)], s*.84, .36, q, '#1c1a22', 10, (0, 0, PI/2))
        for q in (f+.04, -f-.06): caja(1.74, .16, .14, 0, .42, q, '#c8cad8', .04)
        caja(.5, .13, .05, 0, .66, f+.02, '#1c1a22'); caja(.36, .11, .02, 0, .44, f+.12, '#f9f2e8')
        if techo == G['AM']: caja(.56, .18, .22, 0, m0[1]+.12, mz+.15, G['AM'], .03, prende=.95); [lamina(.5, .14, 0, m0[1]+.12, mz+.15+.113, 'cosas', (0, 0, 0), (0, .13, .56, .24), prende=1)]
def bondi():
    L, H = 7.2, 2.75
    with grupo(M(rot=(0, PI/2, 0))):
        f = L/2; perfil([(-f, .38), (f, .38), (f+.08, .7), (f+.06, 1.25), (f-.22, 2.3), (f-.3, H), (-f+.1, H), (-f, H-.2)], 2.1, 0, 0, 0, '#c01440')
        caja(2.13, .16, L-.3, 0, 1.12, -.1, G['AM'], .01, corte=2); caja(2.13, .5, L-.5, 0, .72, -.15, '#f4ead8', .01, corte=2); caja(1.9, .1, L-.7, 0, H+.03, -.1, '#f4ead8', .04, corte=2)
        for s in (-1, 1):
            for k in range(6):
                z = -f+.75+k*1.0; caja(.03, .82, .84, s*1.055, 1.72, z, '#ffd890', prende=.8)
                if k % 2 == (s > 0): bola(.15, s*1.08, 1.68, z, '#2a1c28', 6, 4, (.15, 1, 1)); caja(.02, .3, .4, s*1.078, 1.44, z, '#2a1c28')
            for k in range(7): caja(.02, .1, .3, s*1.075, .74, -f+.6+k*.98, (G['VC'], G['ROJO'], '#1f4da0')[k % 3], 0, (PI/4, 0, 0))
            for q in (f-1.35, -f+1.5): rueda(s*.98, .46, q, .46, s); torno([(.56, -.02), (.58, 0), (.56, .02)], s*1.06, .5, q, '#1c1a22', 10, (0, 0, PI/2))
            bola(.13, s*.76, .74, f+.05, '#fff6d8', 8, 5, prende=1); caja(.2, .12, .04, s*.8, .8, -f-.02, '#ff1a3a', prende=1); cano([(s*1.02, 2.0, f-.12), (s*1.26, 2.05, f+.1)], .025, '#c8cad8', 4); caja(.05, .34, .16, s*1.28, 1.9, f+.1, '#1c1a22', .02)
        with grupo(M((0, 1.76, f-.055), (-.26, 0, 0))): caja(1.86, .88, .03, 0, 0, .02, '#5a7a94', prende=.5); caja(.04, .88, .05, 0, 0, .02, '#c01440'); caja(1.4, .12, .02, -.1, .32, .04, G['ROSA'], .0)
        lamina(1.3, .4, 0, 2.5, f-.225, 'cosas', (-.15, 0, 0), (.5, 0, 1, .25), prende=1); caja(1.9, .18, .16, 0, .45, f+.08, '#c8cad8', .05); caja(1.9, .18, .1, 0, .45, -f-.04, '#c8cad8', .04)
        caja(1.0, .22, .03, 0, .95, f+.075, '#f4ead8', .01)

def vereda():
    z = Zona('vereda'); usar(z); W, H, F = 17.5, 7.8, 9.6; hw, h = 1.15, 2.7; NE, AM, ROJO, VC, ROSA, CR = [G[k] for k in ('NE', 'AM', 'ROJO', 'VC', 'ROSA', 'CR')]
    pared((-W, F), (W, F), 0, H, 'ladrillo_calle', huecos=[(W-hw, W+hw, 0, h)])
    adentro = dict(saca=lambda n, c: False)
    # Zócalo, cornisas y pilastras.
    for s in (-1, 1):
        a, b = hw+.5, W; caja(b-a, .55, .1, s*(a+b)/2, .27, F+.05, '#4a3a50', .03, corte=1.6)
        for x in (3.4, 8.2, 13): caja(.6, H, .16, s*x, H/2, F+.06, '#6d5468', .05, corte=2.4); caja(.8, .4, .28, s*x, .2, F+.12, '#5a4660', .05); caja(.86, .26, .32, s*x, H-.75, F+.14, '#8a7088', .06)
    caja(2*W, .22, .4, 0, H-.45, F+.2, '#8a7088', .06, corte=2); caja(2*W, .5, .24, 0, H-.1, F+.1, '#6d5468', .05, corte=2); caja(2*W, .12, .5, 0, H+.18, F+.2, '#8a7088', .04, corte=2)
    for x, l, b in ((-5.8, None, False), (-10.6, '#e0a050', True), (5.8, '#c04a8a', False), (10.6, None, True), (-15.2, None, False), (15.2, '#e0c060', False)): ventana(x, 5.2, F, 1.3, 1.9, l, b); l and z.luz((x, 5.2, F+1), l, .7, 1.2)
    aire(-7.6, 4.4, F); aire(7.4, 5.9, F); aire(13.9, 4.1, F)
    cano([(9.2+.0, H-.5, F+.1), (9.2, 3.4, F+.1), (9.2, .2, F+.12), (9.2, .05, F+.4)], .08, '#7a8a9a', 6); cano([(-W, 3.65, F+.06), (-9, 3.6, F+.06), (-3.2, 3.7, F+.06)], .025, NE, 4)
    # Persianas pintadas y afiches pegados.
    for x in (6.0, 11.0): caja(3.1, 2.9, .12, x, 1.45, F+.0, '#4a3a50', .04); lamina(2.8, 2.55, x, 1.3, F+.07, 'persiana', corte=.7, recorte=(.0, 0, 1, 1) if x < 8 else (1, 0, 0, 1)); caja(3.1, .34, .3, x, 2.8, F+.14, '#8a889c', .05)
    for i in range(7): afiche((0, 9, 3, 13, 5, 10, 2)[i], -4.2-i*.98+(.24 if i > 3 else 0)*-1, 1.62+.05*((i*5) % 3-1), F+.02, .92, (0, 0, .05*((i*7) % 3-1)))
    for i in range(5): afiche((6, 7, 4, 11, 1)[i], -14.0-i % 3*1.0, 1.35+(i//3)*1.0, F+.02, .92, (0, 0, .06*((i*4) % 3-1)))
    # La puerta: marco, alero con luces abajo, y las dos hojas (giran por código).
    for s in (-1, 1): caja(.34, h+.3, .34, s*(hw+.17), (h+.3)/2, F+.08, '#3a2d3c', .06)
    caja(2*hw+.7, .34, .4, 0, h+.17, F+.1, '#3a2d3c', .06); caja(2*hw+1.5, .16, 1.3, 0, h+.42, F+.6, '#c01848', .05); caja(2*hw+1.56, .06, 1.36, 0, h+.36, F+.6, '#e0b83a', .02)
    for i in range(5):
        for j in range(2): bola(.05, -1.4+i*.7, h+.32, F+.35+j*.5, '#fff0c0', 6, 4, prende=1)
    z.luz((0, h+.1, F+.7), '#ffd890', 2.4, 1.5); caja(2*hw+1.2, .1, 1.1, 0, .05, F+.55, '#8a7a90', .02)
    suelo(-hw, hw, F+1.1, F+5.35, .012, '#b0143c', paso=.7); [suelo(s*hw-.06, s*hw+.06, F+1.1, F+5.35, .016, '#e0b83a', paso=1) for s in (-1, 1)]
    for s in (-1, 1):
        with nodo('hojaD' if s > 0 else 'hojaI', (s*hw, 0, F+.04)):
            c = s*hw/2; caja(hw-.02, h, .09, c, h/2, F+.04, '#a0123c', .015)
            for y, hh in ((.5, .62), (2.3, .5)): caja(hw-.24, hh, .1, c, y, F+.05, '#c81c4c', .04)
            torno([(.28, 0), (.28, .05), (.22, .07), (.19, .05)], c, 1.52, F+.08, '#e0b83a', 12, (PI/2, 0, 0), suave=False); caja(hw-.1, .12, .11, c, .1, F+.045, '#e0b83a', .02)
            cano([(s*.13, 1.0, F+.09), (s*.13, 1.0, F+.2), (s*.13, 1.5, F+.2), (s*.13, 1.5, F+.09)], .028, '#e0b83a', 6)
    # El cartel: caja con bisel, chapa y flecha.
    sy = h+1.75+.45; z.sy = sy
    caja(5.6, 2.8, .36, 0, sy, F+.2, '#2a2030', .1); caja(5.2, 2.5, .06, 0, sy, F+.38, '#120e18', .02); [caja(.1, .9, .1, s*2.1, sy+1.75, F+.2, '#8a889c') for s in (-1, 1)]
    for s in (-1, 1): cano([(s*2.95, sy-1.3, F+.3), (s*3.0, sy+1.2, F+.3), (s*2.7, sy+1.6, F+.3), (0, sy+1.62, F+.3)], .045, ROJO, 6, prende=1); cano([(s*3.08, sy-1.3, F+.3), (s*3.13, sy+1.25, F+.3), (s*2.75, sy+1.75, F+.3), (0, sy+1.77, F+.3)], .035, AM, 6, prende=1)
    for s in (-1, 1): z.tira((s*3.3, sy-1.2, F+.8), (s*3.2, sy+1.2, F+.8), '#ff3a6a', 1.8, 1.5, 3)
    z.luz((0, sy, F+1.8), '#ffe0c0', 1.4, 2.4)
    # Vereda, cordón, calle.
    suelo(-W, W, F, F+5.4, 0, 'vereda', 1.6, .7); caja(2*W, .2, .26, 0, -.03, F+5.52, '#8a8494', .03, corte=1.4); suelo(-W, W, F+5.6, F+17.6, -.1, 'asfalto', 2.4, .9)
    for i in range(-4, 5): suelo(i*3.6-.75, i*3.6+.75, F+9.42, F+9.58, -.09, '#d8d0c0', paso=.8)
    for i in range(9): suelo(-15.6+i*.0-0, -12.8, F+6.0+i*1.2, F+6.6+i*1.2, -.09, '#c8c0b4', paso=.9)
    cil(.42, .02, 3.2, -.09, F+8.1, '#3c3a48', 12); cil(.34, .024, 3.2, -.088, F+8.1, '#55525f', 12); caja(.9, .06, .34, -6, -.06, F+5.8, '#1c1a22')
    for x, zz, a, b, c in ((1.4, 7.0, 1.3, .5, '#5a2448'), (-3.6, 6.3, .9, .35, '#4a2a50'), (6.4, 8.6, 1.5, .5, '#5a4a30')):  # charcos que espejan el cartel
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x+a*math.cos(q)*(1+.15*math.sin(q*3)), -.085, F+zz-b*math.sin(q))) for q in [2*PI*i/12 for i in range(12)]]); f.normal_update(); poner(bm, c, prende=.8)
    # La fila: postes torneados y soga colgando.
    px = (-2.2, -4.4, -6.6, -8.8, -11)
    for x in px: torno([(.17, 0), (.17, .03), (.05, .08), (.035, .12), (.035, .92), (.06, .94), (.035, .98), (.065, 1.04), (.05, 1.1), (0, 1.12)], x, 0, F+1.7, '#e0b83a', 8)
    for a, b in zip(px, px[1:]): cano([(a+(b-a)*t, .94-.24*math.sin(PI*t), F+1.7) for t in [i/7 for i in range(8)]], .032, '#d01848', 5)
    # Farol porteño, árbol, contenedor con gato, bolsas, parada del bondi, y los cables con zapatillas.
    x, zz = 4.6, F+4.2; torno([(.2, 0), (.2, .12), (.12, .2), (.12, .7), (.07, .8), (.055, 3.9), (.1, 4.0), (.05, 4.1)], x, 0, zz, '#2f4a42', 8); cano([(x, 4.0, zz), (x-.1, 4.5, zz), (x-.5, 4.75, zz), (x-.85, 4.6, zz)], .045, '#2f4a42', 6)
    torno([(.3, -.2), (.22, 0), (.08, .1), (.03, .2)], x-.85, 4.5, zz, '#2f4a42', 8); torno([(0, -.3), (.15, -.26), (.2, -.16)], x-.85, 4.5, zz, '#fff0c0', 8, prende=1); z.luz((x-.85, 4.1, zz), '#ffd890', 3.0, 2.2)
    x, zz = -12.4, F+4.4; caja(1.1, .06, 1.1, x, .02, zz, '#4a3428', .02); cano([(x, 0, zz), (x+.05, 1.2, zz), (x-.1, 2.6, zz+.05), (x+.1, 4.2, zz)], .17, '#6a5a50', 7); [cano([(x-.05, 2.7, zz), (x+a*.6, 3.6, zz+b*.3), (x+a*1.2, 4.4, zz+b*.6)], .07, '#6a5a50', 5) for a, b in ((-1, .4), (1, -.5), (.4, 1))]
    for i in range(12): a = i*2.4; hojas(x+math.cos(a)*1.1, 4.6+(i % 4)*.42, zz+math.sin(a)*.8, 1.9, 1.5, (.5*math.sin(i), a, .3))
    x, zz = 8.6, F+4.4
    perfil([(-.5, .15), (.42, .15), (.56, 1.0), (-.56, 1.0)], 1.9, x, 0, zz, '#1f7a4a'); perfil([(-.6, 1.0), (.6, 1.0), (.5, 1.14), (-.45, 1.22)], 1.96, x, 0, zz, '#2a9a5e'); [cil(.09, .06, x+s*.8, .08, zz+t*.36, NE, 8, (0, 0, PI/2)) for s in (-1, 1) for t in (-1, 1)]; [caja(.08, .8, .06, x+k*.45, .58, zz+.5, '#186a3e', 0, (.12, 0, 0)) for k in (-2, -1, 0, 1, 2)]
    for bx, bz, r in ((x+1.35, zz+.1, .34), (x+1.75, zz-.25, .28), (x-1.3, zz+.15, .3)): torno([(r*.7, 0), (r, r*.5), (r*.8, r*1.1), (r*.2, r*1.4), (r*.32, r*1.6)], bx, 0, bz, '#2a2834', 8)
    with grupo(M((x+.35, 1.2, zz), (0, -.5, 0))):  # el gato
        torno([(.13, 0), (.15, .1), (.1, .26), (.07, .32)], 0, 0, 0, '#17141c', 8, esc=(1, 1, 1.2)); bola(.1, 0, .4, .05, '#17141c', 8, 6); [torno([(.035, 0), (0, .09)], s*.055, .47, .04, '#17141c', 4) for s in (-1, 1)]; [bola(.02, s*.04, .42, .14, AM, 5, 3, prende=1) for s in (-1, 1)]; cano([(0, .04, -.14), (.18, .03, -.2), (.3, .05, -.08), (.32, .14, .02)], .025, '#17141c', 5)
    x = -9.6; cano([(x, 0, F+4.6), (x, 2.6, F+4.6)], .04, '#8a889c', 6); caja(.62, .5, .05, x, 2.45, F+4.63, '#1f4da0', .02); lamina(.54, .27, x, 2.45, F+4.665, 'cosas', recorte=(.5, 0, 1, .25), prende=.7)
    for yy, zz in ((7.0, 5.0), (7.25, 5.3), (6.7, 6.2)): cano([(-W+2*W*i/10, yy-.7*math.sin(PI*i/10), F+zz) for i in range(11)], .018, NE, 3)
    cano([(1.0, 6.33, F+5.0), (.95, 5.7, F+5.0)], .01, CR, 3); cano([(1.0, 6.33, F+5.0), (1.12, 5.55, F+5.0)], .01, CR, 3); [caja(.12, .12, .3, 1.0+k*.14, 5.65-k*.12, F+5.0, (ROJO, CR)[k], .04, (.7, .6*k, 0)) for k in (0, 1)]
    # Arriba del techo: tanque de agua, antenas y la ciudad.
    torno([(.9, 0), (.95, .1), (.95, 1.5), (.5, 1.8), (0, 1.85)], 8.5, H+.7, F-2, '#7a7088', 10); [caja(.12, .8, .12, 8.5+a*.6, H+.35, F-2+b*.5, '#5a5068') for a in (-1, 1) for b in (-1, 1)]
    cano([(-3.4, H, F-1), (-3.4, H+2.2, F-1)], .03, '#8a889c', 4); [cano([(-4.0+k*.1, H+2.1-k*.3, F-1), (-2.8-k*.1, H+2.1-k*.3, F-1)], .015, '#8a889c', 3) for k in range(4)]
    x = -W
    while x < W:
        w, hh = 1.6+R.random()*2, 3.4+R.random()*3
        if -10 < x+w/2 < -5: hh = 3.2
        caja(w, hh, .6, x+w/2, H+hh/2, F-5.2, '#2a2044', corte=0)
        for i in range(int(w/.42)):
            for j in range(int(hh/.5)):
                if R.random() < .36: caja(.16, .22, .02, x+.3+i*.42, H+.3+j*.5, F-4.88, R.choice(['#ffd080', '#ffb060', '#a0c0ff', '#ff9ac0']), prende=.7)
        x += w+.1
    for x in (-15.5, 0, 14): z.luz((x, 5, F+9), '#8a80d0', .9, 3.4)
    for x in (-6, -10): z.luz((x, 3.4, F+1.6), '#ff80b0', .8, 1.5)
    return z

def autos():
    z = Zona('autos'); usar(z); lista = [('taxi', lambda: auto('#1c1a22', G['AM'], 4.1, 'sedan')), ('auto1', lambda: auto('#d01848', '#a01038', 3.9, 'sedan')), ('auto2', lambda: auto('#d0d4e4', '#b0b4c8', 4.0, 'sedan')), ('camioneta', lambda: auto('#1f8a5a', '#17704a', 4.6, 'camioneta')), ('bondi', bondi)]
    for i, (n, f) in enumerate(lista):
        x = i*40
        with nodo(n, (x, 0, 0)):
            with grupo(M((x, 0, 0))): f()
        for a in (-2.4, 0, 2.4):
            for b in (-3, 3): z.luz((x+a, 3.6, b), '#ffd8b0', .75, 3.2)
    return z

def patio():
    z = Zona('patio'); usar(z); X, HWP, BK, FR, WH = 22.2, 5.8, -5, 13, 4.6; x0, x1 = X-HWP, X+HWP; NE, AM, ROJO, VC, ROSA, CR = [G[k] for k in ('NE', 'AM', 'ROJO', 'VC', 'ROSA', 'CR')]
    suelo(x0, x1, BK, FR, .01, 'patio', 1.5, .8)
    pared((x0, BK), (x1, BK), 0, WH, 'medianera'); pared((x1, BK), (x1, FR), 0, WH, 'medianera'); pared((x0, FR), (x0, BK), 0, 6.4, 'ladrillo_calle')
    caja(2*HWP+.3, .14, .4, X, WH+.05, BK-.05, '#8a7a70', .03, corte=1.6); caja(.4, .14, FR-BK, x1+.05, WH+.05, (FR+BK)/2, '#8a7a70', .03, corte=1.6)
    for i in range(46):  # vidrios de botella arriba de la medianera
        a = R.random(); p = (x0+a*2*HWP, WH+.1, BK) if i < 26 else (x1, WH+.1, BK+a*9); torno([(.05, 0), (.035, .1+R.random()*.1), (0, .2+R.random()*.12)], *p, R.choice(['#3aa86a', '#8a5a2a', '#a0d0c0']), 3, suave=False)
    # Mural: disco gigante con carita, afiches y enredadera.
    G['vinilo'](X-.2, 2.5, BK+.02, 1.15, AM, lados=24); G['smiley'](X-.2, 2.5, BK+.08, .48, lentes=True)
    for i, (dx, dy) in enumerate(((-5.2, 1.6), (1.9, 1.7), (1.95, 2.75), (5.0, 2.4))): afiche((0, 9, 12, 13)[i], X+dx, dy, BK+.02, .95, (0, 0, .06*(i % 3-1)))
    for i in range(16): hojas(x1-.12-.1*(i % 2), 4.3-(i % 4)*.75-.2*R.random(), BK+.6+i*.5, 1.5, 1.3, (0, -PI/2, .4*(i % 3-1)))
    for i in range(6): hojas(x1-.6-i*.55, 4.5-.35*(i % 2), BK+.14, 1.2, .9, (0, 0, .4*(i % 3-1)))
    # La puerta por donde se sale del club (la luz la prende el código), ventana y aire.
    caja(.16, 2.6, 1.6, x0+.04, 1.3, -2.6, '#2a2030', .04); caja(.3, .12, 1.9, x0+.14, 2.7, -2.6, '#c01848', .04); caja(.14, .5, .8, x0+.06, 3.2, -2.6, NE, .03); lamina(.7, .4, x0+.14, 3.2, -2.6, 'cosas', (0, PI/2, 0), (.5, .75, 1, 1), prende=1); z.luz((x0+.7, 2.4, -2.6), ROJO, 1.2, 1.2)
    ventana(x0, 4.6, 1.6, 1.2, 1.4, '#c04a8a', False, PI/2); aire(x0, 4.9, 4.2, PI/2); z.luz((x0+1, 4.5, 1.6), '#c04a8a', .7, 1.2)
    # Fichines con la forma de verdad: costados recortados, marquesina y tablero.
    for cx, c, c2, r in ((X-3.6, '#d01848', AM, (0, .5, .5, .75)), (X+3.6, '#17905a', CR, (.5, .5, 1, .75))):
        with grupo(M((cx, 0, BK+.6))):
            sil = [(-.4, 0), (.4, 0), (.4, .95), (.55, 1.05), (.52, 1.16), (.16, 1.26), (.02, 1.86), (.34, 1.98), (.32, 2.3), (-.4, 2.3)]
            for s in (-1, 1): perfil(sil, .05, s*.46, 0, 0, c); [caja(.012, .5, .12, s*.49, .5, -.1+k*.18, (AM, CR, ROJO)[k], 0, (.4, 0, 0)) for k in range(3)]
            perfil([(-.38, .02), (.34, .02), (.34, .95), (.5, 1.05), (.46, 1.12), (.12, 1.2), (.0, 1.3), (-.02, 1.88), (.28, 2.0), (.28, 2.26), (-.38, 2.26)], .88, 0, 0, 0, '#2a2434')
            lamina(.84, .22, 0, 2.13, .29, 'cosas', recorte=(.5, .5, 1, .75), prende=1); caja(.5, .5, .02, 0, .5, .345, '#4a4458', .01); [caja(.05, .1, .03, s*.1, .58, .36, ROJO, prende=.9) for s in (-1, 1)]
            with grupo(M((0, 1.13, .32), (.24, 0, 0))): caja(.86, .03, .36, 0, 0, 0, c2, .01); cil(.015, .1, -.22, .05, .02, '#c8cad8', 5); bola(.04, -.22, .12, .02, ROJO, 8, 5); [cil(.032, .03, .02+k*.1, .025, .02-.05*(k % 2), (AM, ROJO, VC, CR)[k], 8, prende=.8) for k in range(4)]
        z.luz((cx, 1.7, BK+1.7), '#a0c8ff', 1.0, 1.1)
    # Mesa y sillas de plástico, sifón y birras.
    P = '#e8ecf4'; tx, tz = X+.9, -3.7; torno([(.5, .7), (.54, .72), (.54, .75), (0, .76)], tx, 0, tz, P, 10, suave=False); [cano([(tx+a*.15, .72, tz+b*.15), (tx+a*.38, 0, tz+b*.38)], .03, P, 4) for a in (-1, 1) for b in (-1, 1)]
    for s, giro in ((-1, PI/2), (1, -PI/2+.3)):
        with grupo(M((tx+s*1.02, 0, tz), (0, giro, 0))):
            caja(.46, .05, .44, 0, .43, 0, P, .02); caja(.46, .46, .05, 0, .72, -.22, P, .02, (-.16, 0, 0)); [cano([(a*.2, .42, b*.18), (a*.24, 0, b*.24)], .025, P, 4) for a in (-1, 1) for b in (-1, 1)]; [cano([(a*.23, .64, -.2), (a*.25, .64, .16), (a*.22, .44, .19)], .022, P, 4) for a in (-1, 1)]
    torno([(.055, 0), (.06, .2), (.03, .28)], tx+.1, .76, tz-.1, '#3a9fe0', 8); caja(.05, .08, .12, tx+.1, 1.08, tz-.07, '#c8cad8', .01); [torno([(.035, 0), (.035, .15), (.014, .21), (.014, .27)], tx-.15+k*.12, .76, tz+.1*k, '#7a4a1c', 6) for k in range(2)]
    # Cajones, tambor, parrilla con chimenea, plantas y la soga con ropa.
    for bx, by, bz in ((X-1.7, 0, -4.5), (X-1.65, .36, -4.52)): caja(.52, .33, .38, bx, by+.17, bz, AM, .02); caja(.44, .02, .3, bx, by+.335, bz, '#3a2a10'); [cil(.03, .1, bx-.16+k % 4*.11, by+.36, bz-.08+k//4*.15, '#7a4a1c', 5) for k in range(8)]
    torno([(.3, 0), (.32, .03), (.3, .3), (.32, .33), (.3, .6), (.32, .63), (.3, .86), (.31, .88), (.26, .88), (.25, .82), (0, .82)], X-2.4, 0, -4.5, '#3a6ab0', 10, suave=False)
    qx, qz = X+5.1, -2.4; caja(1.2, .8, 1.5, qx, .4, qz, 'medianera', 0, tile=1.6); caja(1.3, .08, 1.6, qx, .84, qz, '#8a7a70', .02); caja(.08, 1.1, 1.5, x1-.06, 1.4, qz, '#3a2c28'); perfil([(-.75, 0), (.75, 0), (.3, 1.0), (-.3, 1.0)], .9, qx+.2, 1.75, qz, 'medianera', tile=1.6); caja(.6, 2.4, .56, qx+.32, 3.9, qz, 'medianera', 0, tile=1.6)
    for k in range(8): cano([(qx-.5, 1.02, qz-.6+k*.17), (qx+.5, 1.08, qz-.6+k*.17)], .012, '#c8cad8', 3)
    for k in range(4): torno([(0, 0), (.06, .02), (.05, .06), (0, .07)], qx-.25+.16*k, 1.06, qz-.3+.2*(k % 3), '#9a3a1c', 5, esc=(1.6, 1, 1))
    z.luz((qx-.2, 1.3, qz), '#ff7020', 1.6, 1.0)
    for px, pz in ((X-5.2, -4.5), (X+5.2, -4.5)):
        torno([(.2, 0), (.3, .42), (.33, .42), (.33, .52), (.27, .52), (.25, .44), (0, .44)], px, 0, pz, '#b0583a', 8, suave=False)
        for k in range(8): a = k*.8; cano([(px+math.sin(a)*q, .46+hh, pz+math.cos(a)*q) for q, hh in ((0, 0), (.12, .7), (.34, 1.0), (.6, .9))], .04, ('#2f9a4a', '#1f7a3a', '#4ab85a')[k % 3], 3, suave=False)
    cano([(x0, 3.9, -4.0)]+[(x0+2*HWP*i/8, 3.9-.35*math.sin(PI*i/8), -4.0) for i in range(1, 9)], .012, CR, 3)
    for i, (dx, c) in enumerate(((2.0, ROJO), (2.9, CR), (3.8, '#3a8fd0'), (7.6, AM), (8.6, ROSA))):
        yy = 3.9-.35*math.sin(PI*dx/(2*HWP))-.34; bm = bmesh.new(); pts = [(-.2, -.34), (.2, -.34), (.2, .1), (.36, .0), (.42, .16), (.2, .32), (-.2, .32), (-.42, .16), (-.36, 0), (-.2, .1)] if i != 1 else [(-.24, .32), (-.26, -.5), (-.06, -.5), (0, .05), (.06, -.5), (.26, -.5), (.24, .32)]
        f = bm.faces.new([bm.verts.new((a, b, 0)) for a, b in pts]); f.normal_update()
        if f.normal.z < 0: f.normal_flip()
        bmesh.ops.triangulate(bm, faces=bm.faces); poner(bm, c, M((x0+dx, yy, -3.98), (.05, 0, .04*(i % 3-1))))
    # Tanque arriba y luces: las guirnaldas y la luna.
    for zz, i in ((-3.2, .62), (-.4, .75), (2.6, .7), (5.6, .6)): [z.luz((X+a, WH-.6, zz), c, i, 2.0) for a, c in ((-3.6, '#ffc070'), (0, '#ffe0a0'), (3.6, '#ff90b0'))]
    caja(3.5, .72, .08, X-.2, 4.22, BK+.02, '#1c1626', .03)
    with nodo('neonFichines', (X, 4.2, BK+.1)): G['neon']('FICHINES', X-.2, 4.18, BK+.1, .5, '#ff5a94')
    z.luz((X, 4.2, BK+.8), '#ff3a7a', 1.0, .9)
    return z
