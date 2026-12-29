"""
Kit para armar el boliche en Blender: piezas low-poly, y la luz horneada en los vértices.
Se trabaja en los ejes del sitio (x a la derecha, y para arriba, z hacia el que mira), en metros.

La luz que queda en cada vértice (COLOR_0): rgb = la de los tubos y lámparas quietas (a la mitad,
para poder pasarse de 1) y alfa = cuánto le llega de la luz del salón, la que late con el bombo.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
import numpy as np

CELDAS = 16            # la paleta es una textura de 16x16 colores planos
paleta = {}
def rgb(h): return tuple(int(h[i:i+2], 16)/255 for i in (1, 3, 5))
def celda(h):
    if h not in paleta: paleta[h] = len(paleta); assert len(paleta) <= CELDAS**2
    i = paleta[h]; return ((i % CELDAS+.5)/CELDAS, (i//CELDAS+.5)/CELDAS)
# Color medio de cada textura: lo que rebota.
MEDIO = dict(ladrillo='#7a5c96', ladrillo_rojo='#8c3c4c', ladrillo_calle='#705068', medianera='#8a6a58', tablas='#6a4e80', madera='#8c5230', chapa='#54426c', techo='#544668', damero='#8a8680', damero_rojo='#5c1826',
             baldosa='#5e4e74', patio='#9a5236', azulejo='#a8c0b4', pintadas='#5a4a70', afiches='#80605c', cosas='#606060', persiana='#6a6a78', asfalto='#4a4658', vereda='#7a7484', vinilo='#22222a')
CALADAS = ('truss', 'hojas')   # texturas con agujeros: no hacen sombra

class Zona:
    """Un pedazo del boliche que se exporta y se hornea junto."""
    def __init__(s, nombre): s.nombre, s.caras, s.luces, s.nodo, s.tapa = nombre, [], [], None, []
    def luz(s, p, color, i=1, r=1.6): s.luces.append((Vector(p), Vector(rgb(color))*i, r))
    def tira(s, a, b, color, i=1, r=1.2, n=3):
        a, b = Vector(a), Vector(b)
        for k in range(n): s.luz(a.lerp(b, (k+.5)/n), color, i/n, r)
Z = None
def usar(z): global Z; Z = z
class nodo:
    """`with nodo('hoja', (x,y,z))`: lo de adentro se exporta en una malla aparte, con ese centro."""
    def __init__(s, n, c=(0, 0, 0)): s.v = (n, Vector(c))
    def __enter__(s): Z.nodo = s.v
    def __exit__(s, *a): Z.nodo = None

def M(at=(0, 0, 0), rot=(0, 0, 0), esc=1): return Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ (Matrix.Scale(esc, 4) if not isinstance(esc, tuple) else Matrix.Diagonal((*esc, 1)))
class grupo:
    """`with grupo(M(...))`: todo lo de adentro se mueve junto."""
    pila = [Matrix()]
    def __init__(s, m): s.m = m
    def __enter__(s): grupo.pila.append(grupo.pila[-1] @ s.m)
    def __exit__(s, *a): grupo.pila.pop()

def poner(bm, mat, m=None, tile=1.6, uv=None, prende=0, suave=False, corte=0, mundo=False, saca=None, borrar=True):
    """Suma una malla a la zona. mat: '#color' (paleta) o el nombre de una textura. prende: 0-1, brilla solo."""
    if corte:
        for ax in range(3):
            lo, hi = min(v.co[ax] for v in bm.verts), max(v.co[ax] for v in bm.verts); n = math.ceil((hi-lo)/corte-1e-4)
            for k in range(1, n):
                p, no = [0, 0, 0], [0, 0, 0]; p[ax] = lo+(hi-lo)*k/n; no[ax] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=p, plane_no=no)
    bm.normal_update(); t = grupo.pila[-1] @ (m or Matrix()); nm = t.to_3x3().inverted().transposed(); uvl = bm.loops.layers.uv.active
    da_vuelta = t.determinant() < 0
    for f in bm.faces:
        n = f.normal; vs = [t @ v.co for v in f.verts]; ns = [(nm @ (v.normal if suave else n)).normalized() for v in f.verts]
        N = (nm @ n).normalized()
        if saca and saca(N, f.calc_center_median()): continue
        if mat[0] == '#': uvs = [celda(mat)]*len(vs)
        elif uv == 'propio': uvs = [tuple(l[uvl].uv) for l in f.loops]
        elif uv: uvs = [uv(v.co) for v in f.verts]
        else:
            c, q = (vs, N) if mundo else ([v.co for v in f.verts], n); ax = max(range(3), key=lambda i: abs(q[i]))
            uvs = [((-p.z if q.x > 0 else p.z, p.y) if ax == 0 else (p.x, -p.z) if ax == 1 else (p.x if q.z > 0 else -p.x, p.y)) for p in c]; uvs = [(a/tile, b/tile) for a, b in uvs]
        if da_vuelta: vs, ns, uvs = vs[::-1], ns[::-1], uvs[::-1]
        Z.caras.append(dict(v=vs, n=ns, N=N, uv=uvs, mat='paleta' if mat[0] == '#' else mat, prende=prende, nodo=Z.nodo, alb=Vector(rgb(mat if mat[0] == '#' else MEDIO.get(mat, '#606060')))))
    if borrar: bm.free()

# --- Piezas -------------------------------------------------------------------------------------
def caja(w, h, d, x, y, z, mat, bisel=0, rot=(0, 0, 0), corte=1.0, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    if bisel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bisel, segments=1, affect='EDGES', profile=.5)
    poner(bm, mat, M((x, y, z), rot), corte=corte if max(w, h, d) > corte else 0, **k)
def torno(perfil, x, y, z, mat, lados=8, rot=(0, 0, 0), suave=True, esc=1, **k):
    """Un sólido de revolución: perfil = [(radio, altura)…] de abajo para arriba."""
    bm = bmesh.new(); an = [[bm.verts.new((r*math.sin(a), h, r*math.cos(a))) for a in [2*math.pi*(i+.5)/lados for i in range(lados)]] if r > 1e-4 else [bm.verts.new((0, h, 0))] for r, h in perfil]
    for A, B in zip(an, an[1:]):
        for i in range(lados):
            j = (i+1) % lados; vs = [A[i % len(A)], A[j % len(A)], B[j % len(B)], B[i % len(B)]]; vs = list(dict.fromkeys(vs))
            if len(vs) > 2: bm.faces.new(vs)
    poner(bm, mat, M((x, y, z), rot, esc), suave=suave, **k)
def cil(r, h, x, y, z, mat, lados=8, rot=(0, 0, 0), r2=None, tapas=True, **k):
    r2 = r if r2 is None else r2; p = [(r, -h/2), (r2, h/2)]
    if tapas: p = [(0, -h/2)]+p+[(0, h/2)]
    k.setdefault('suave', False); torno(p, x, y, z, mat, lados, rot, **k)
def bola(r, x, y, z, mat, lados=8, anillos=6, esc=(1, 1, 1), **k):
    torno([(r*math.sin(math.pi*i/anillos), -r*math.cos(math.pi*i/anillos)) for i in range(anillos+1)], x, y, z, mat, lados, esc=esc, **k)
def cano(pts, r, mat, lados=6, cerrado=False, **k):
    """Un caño que pasa por los puntos."""
    pts = [Vector(p) for p in pts]; bm = bmesh.new(); an = []; ref = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        a, b = (pts[i-1] if i or cerrado else p), (pts[(i+1) % len(pts)] if i < len(pts)-1 or cerrado else p); t = (b-a).normalized()
        u = t.cross(ref if abs(t.dot(ref)) < .9 else Vector((1, 0, 0))).normalized(); v = u.cross(t)
        an.append([bm.verts.new(p+(u*math.cos(q)+v*math.sin(q))*r) for q in [2*math.pi*j/lados for j in range(lados)]])
    for A, B in list(zip(an, an[1:]))+([(an[-1], an[0])] if cerrado else []):
        for j in range(lados): bm.faces.new((A[j], A[(j+1) % lados], B[(j+1) % lados], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if cerrado else None
    if not cerrado:
        c = sum((v.co for v in an[0]), Vector())/lados; bm.faces.ensure_lookup_table(); f = bm.faces[0]; f.normal_update()
        if f.normal.dot(f.calc_center_median()-c) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    k.setdefault('suave', True); poner(bm, mat, **k)
def pared(a, b, y0, y1, mat, tile=1.6, paso=.7, huecos=(), **k):
    """Pared derecha de a=(x,z) a b=(x,z), mirando a la izquierda de a→b vista de arriba... la cara va hacia (dz,-dx).
    huecos = [(desde, hasta, y0, y1)] en metros a lo largo."""
    ax, az = a; bx, bz = b; L = math.hypot(bx-ax, bz-az); dx, dz = (bx-ax)/L, (bz-az)/L
    xs = sorted({round(L*i/math.ceil(L/paso), 4) for i in range(math.ceil(L/paso)+1)} | {v for q in huecos for v in q[:2]}); ys = sorted({round(y0+(y1-y0)*i/math.ceil((y1-y0)/paso), 4) for i in range(math.ceil((y1-y0)/paso)+1)} | {v for q in huecos for v in q[2:]})
    bm = bmesh.new(); g = {}
    def V(i, j):
        if (i, j) not in g: g[i, j] = bm.verts.new((ax+dx*xs[i], ys[j], az+dz*xs[i]))
        return g[i, j]
    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            cx, cy = (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2
            if any(q[0] < cx < q[1] and q[2] < cy < q[3] for q in huecos): continue
            bm.faces.new((V(i, j), V(i+1, j), V(i+1, j+1), V(i, j+1)))
    f = k.pop('uv', None); poner(bm, mat, tile=tile, uv=f or (lambda p: (((p.x-ax)*dx+(p.z-az)*dz+ax+az)/tile, p.y/tile)), **k)
def suelo(x0, x1, z0, z1, y, mat, tile=1.6, paso=.8, arriba=True, **k):
    nx, nz = math.ceil((x1-x0)/paso), math.ceil((z1-z0)/paso); bm = bmesh.new()
    g = [[bm.verts.new((x0+(x1-x0)*i/nx, y, z0+(z1-z0)*j/nz)) for j in range(nz+1)] for i in range(nx+1)]
    for i in range(nx):
        for j in range(nz): q = (g[i][j], g[i][j+1], g[i+1][j+1], g[i+1][j]); bm.faces.new(q if arriba else q[::-1])
    poner(bm, mat, tile=tile, uv=lambda p: (p.x/tile, -p.z/tile), **k)
def lamina(w, h, x, y, z, mat, rot=(0, 0, 0), recorte=(0, 0, 1, 1), **k):
    """Un rectángulo con un recorte de una textura (afiches, carteles): recorte = u0, v0, u1, v1 desde abajo."""
    bm = bmesh.new(); vs = [bm.verts.new((a*w/2, b*h/2, 0)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; bm.faces.new(vs); u0, v0, u1, v1 = recorte
    poner(bm, mat, M((x, y, z), rot), uv=lambda p: (u0+(p.x/w+.5)*(u1-u0), v0+(p.y/h+.5)*(v1-v0)), **k)
def afiche(i, x, y, z, s=.8, rot=(0, 0, 0), marco=None, **k):
    c, f = i % 4, i//4
    if marco:
        with grupo(M((x, y, z), rot)): caja(s+.1, s+.1, .05, 0, 0, -.02, marco, .015)
        with grupo(M((x, y, z), rot)): lamina(s, s, 0, 0, .012, 'afiches', recorte=(c/4, 1-(f+1)/4, (c+1)/4, 1-f/4), **k)
    else: lamina(s, s, x, y, z, 'afiches', rot, (c/4, 1-(f+1)/4, (c+1)/4, 1-f/4), **k)
_letras = {}
def letras(t, x, y, z, alto, mat, fondo=.06, rot=(0, 0, 0), fuente='C:/Windows/Fonts/ariblk.ttf', bisel=.012, cara=None, **k):
    """Letras corpóreas, centradas. `cara`: color del frente, si es otro."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = 1; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 1; cu.extrude = fondo/alto/2; cu.bevel_depth = bisel/alto; cu.bevel_resolution = 0
    if fuente not in _letras: _letras[fuente] = bpy.data.fonts.load(fuente)
    cu.font = _letras[fuente]; o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.9], context='FACES'); bmesh.ops.dissolve_limit(bm, angle_limit=.03, verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces)
    frente = bm.copy() if cara else None
    if cara:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > .9], context='FACES'); bmesh.ops.delete(frente, geom=[f for f in frente.faces if f.normal.z <= .9], context='FACES')
        poner(frente, cara, M((x, y, z), rot, alto), prende=k.get('prende', 0)); k['prende'] = 0
    poner(bm, mat, M((x, y, z), rot, alto), **k); bpy.data.objects.remove(o)

# --- Horneado -----------------------------------------------------------------------------------
def hornear(z, rayos=28, lejos=5.0, sol=None, base=(0, 0, 0)):
    """Luz directa con sombra, un rebote, y cuánto cielo ve cada vértice."""
    r = random.Random(4); vs, ps, dueno = [], [], []
    for i, c in enumerate(z.caras):
        if c['mat'] in CALADAS or c['nodo'] and c['nodo'][0].startswith('~'): continue
        ps.append(tuple(range(len(vs), len(vs)+len(c['v'])))); vs += c['v']; dueno.append(i)
    arbol = BVHTree.FromPolygons(vs, ps); luces = z.luces
    # Lo que no se puede ver no viaja: caras apoyadas contra otra, o metidas adentro de una pieza.
    fuera = set()
    for i, c in enumerate(z.caras):
        if c['mat'] in CALADAS or c['nodo']: continue
        m = sum(c['v'], Vector())/len(c['v']); tapada = True
        for v in c['v']+[m]:
            h = arbol.ray_cast(v.lerp(m, .12)+c['N']*.004, c['N'], 30)
            if h[0] is None or not (h[3] < .03 or h[1].dot(c['N']) > .01): tapada = False; break
        if tapada: fuera.add(i)
    if fuera:
        n0 = len(z.caras); z.caras = [c for i, c in enumerate(z.caras) if i not in fuera]; print('  tapadas', len(fuera), 'de', n0)
        vs, ps, dueno = [], [], []
        for i, c in enumerate(z.caras):
            if c['mat'] in CALADAS: continue
            ps.append(tuple(range(len(vs), len(vs)+len(c['v'])))); vs += c['v']; dueno.append(i)
        arbol = BVHTree.FromPolygons(vs, ps)
    dirs = []
    for i in range(rayos):  # repartidos en espiral, más los que miran de frente
        u = (i+.5)/rayos; a = i*2.399963; s = math.sqrt(u); dirs.append((s*math.cos(a), s*math.sin(a), math.sqrt(1-u)))
    def directa(p, n):
        s = Vector(base)
        for q, col, rad in luces:
            d = q-p; L = d.length
            if L > rad*7: continue
            k = d.dot(n)/max(L, 1e-4); k = k*.8+.2 if k > -.25 else 0
            if k <= 0: continue
            if L > .25 and arbol.ray_cast(p, d/L, L-.2)[0] is not None: continue
            s = s+col*(k/(1+(L/rad)**2))
        return s
    centro = []
    for c in z.caras: m = sum(c['v'], Vector())/len(c['v']); centro.append(directa(m+c['N']*.03, c['N']) if not c['prende'] else Vector((1, 1, 1))*c['prende'])
    cache = {}
    for c in z.caras:
        m = sum(c['v'], Vector())/len(c['v']); col = []
        for v, n in zip(c['v'], c['n']):
            if c['prende']: col.append((c['prende']/2,)*3+(0,)); continue
            # Un poco hacia adentro de la cara: justo en el rincón estaría todo negro.
            p = v.lerp(m, min(.3, .06/max((m-v).length, 1e-3)))+c['N']*.025; key = tuple(round(q*40) for q in (*p, *(n*.5)))
            if key not in cache:
                d = directa(p, n); t = n.orthogonal().normalized(); b = n.cross(t); cielo = 0; reb = Vector()
                for x, y, w in dirs:
                    q = t*x+b*y+n*w; h = arbol.ray_cast(p, q, lejos)
                    if h[0] is None: cielo += 1
                    else: i = dueno[h[2]]; cielo += .75*(h[3]/lejos)**.7; reb += centro[i]*z.caras[i]['alb'] if False else Vector((centro[i][j]*(1 if z.caras[i]['prende'] else z.caras[i]['alb'][j]) for j in range(3)))
                cielo = (cielo/len(dirs))**1.25*(.78+.3*max(0, n.dot(Vector((.2, .8, .55)))))
                cache[key] = (d+reb*(1.5/len(dirs)), cielo)
            d, k = cache[key]; col.append((min(1, d.x/2), min(1, d.y/2), min(1, d.z/2), min(1, k)))
        c['col'] = col
    print(z.nombre, 'caras', len(z.caras), 'vertices horneados', len(cache), 'luces', len(luces))

def exportar(zonas, ruta):
    """Las texturas que se repiten viajan con las uv divididas por 64 y corridas (así entran en 16 bits); modelo.ts las devuelve."""
    col = bpy.data.collections.new('salida'); bpy.context.scene.collection.children.link(col); tot = 0
    for z in zonas:
        por = {}
        for c in z.caras: por.setdefault((c['nodo'][0] if c['nodo'] else '', c['mat']), []).append(c)
        for (nod, mat), cs in por.items():
            o0 = cs[0]['nodo'][1] if cs[0]['nodo'] else Vector(); idx = {}; V, F, U, C = [], [], [], []
            for c in cs:
                f = []
                for v, u, k in zip(c['v'], c['uv'], c['col']):
                    p = v-o0; key = (*[round(q, 4) for q in p], *[round(q, 4) for q in u], *[round(q*255) for q in k])
                    if key not in idx: idx[key] = len(V); V.append((p.x, -p.z, p.y)); U.append(u if mat in ('paleta', 'afiches', 'cosas') else (u[0]/64+.5, u[1]/64+.5)); C.append(k)
                    f.append(idx[key])
                if len(set(f)) == len(f): F.append(f)
            me = bpy.data.meshes.new(mat); me.from_pydata(V, [], F); ul = me.uv_layers.new(name='u'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li)
            ul.data.foreach_set('uv', np.array(U)[li].ravel()); at = me.color_attributes.new('luz', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array(C, float).ravel()); me.color_attributes.active_color = at
            me.validate(); m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat); me.materials.append(m); o = bpy.data.objects.new(f"{z.nombre}|{nod}|{mat}", me); o.location = (o0.x, -o0.z, o0.y); o['name'] = o.name; o['centro'] = [o0.x, o0.y, o0.z]; col.objects.link(o); tot += sum(len(f)-2 for f in F)
    for o in bpy.data.objects: o.select_set(o.name in col.objects)
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_normals=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_animations=False, export_extras=True, export_materials='EXPORT')
    print('TRIANGULOS', tot, 'paleta', len(paleta))
def guardar_paleta(ruta):
    im = bpy.data.images.new('paleta', CELDAS, CELDAS); px = [0.0]*(CELDAS*CELDAS*4)
    for h, i in paleta.items(): px[i*4:i*4+4] = (*rgb(h), 1)
    im.pixels = px; im.filepath_raw = ruta; im.file_format = 'PNG'; im.save()
