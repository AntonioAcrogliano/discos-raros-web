"""Las texturas del boliche (chiquitas, como en la Play): python scripts/blender/texturas.py -> public/boliche/*.webp
Los colores van claros: la luz la pone boliche.py, horneada en los vértices."""
import math, os, random
from PIL import Image, ImageDraw, ImageFont
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(RAIZ, 'public', 'boliche'); os.makedirs(OUT, exist_ok=True)
FONT = os.path.join(RAIZ, 'node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff')
ROJO, AM, VE, VC, ROSA, CR, NE = '#ff004a', '#ffe600', '#016239', '#028a50', '#fee0ea', '#f9f2e8', '#0f1217'
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def mul(c, f): c = rgb(c) if isinstance(c, str) else c; return tuple(max(0, min(255, int(v*f))) for v in c)
def mix(a, b, k): a, b = [rgb(c) if isinstance(c, str) else c for c in (a, b)]; return tuple(int(x+(y-x)*k) for x, y in zip(a, b))
def font(s): return ImageFont.truetype(FONT, s)
def nueva(w, h, c): return Image.new('RGB', (w, h), rgb(c) if isinstance(c, str) else c)
def ruido(im, r, k, prob=1):
    p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if r.random() < prob: p[x, y] = mul(p[x, y][:3], 1+(r.random()-.5)*k)
    return im
def guardar(im, n): im.save(os.path.join(OUT, n+'.webp'), lossless=True, quality=100, method=6)
def texto(d, xy, t, c, s=8, borde=None):
    f = font(s); d.fontmode = '1'
    if borde:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): d.text((xy[0]+dx, xy[1]+dy), t, font=f, fill=borde)
    d.text(xy, t, font=f, fill=c)

def ladrillo(n, base, junta, semilla, S=64, fw=16, fh=8, roto=0, revoque=None):
    """Hiladas trabadas, cada ladrillo con su tono, luz arriba y sombra abajo; con `roto`, manchas de revoque."""
    r = random.Random(semilla); im = nueva(S, S, junta); d = ImageDraw.Draw(im)
    for j in range(S//fh):
        for i in range(-1, S//fw+1):
            x = i*fw+(fw//2 if j % 2 else 0); rr = random.Random(semilla*991+j*37+(i % (S//fw)))
            c = mul(base, .78+rr.random()*.44)
            if rr.random() < .1: c = mix(c, '#7a4a9a', .3)
            y = j*fh
            d.rectangle((x, y, x+fw-2, y+fh-2), fill=c); d.line((x, y, x+fw-2, y), fill=mul(c, 1.28)); d.line((x, y+fh-2, x+fw-2, y+fh-2), fill=mul(c, .7))
            if rr.random() < .3: d.point((x+rr.randrange(fw-2), y+2+rr.randrange(fh-4)), fill=mul(c, .55))
    for _ in range(roto):
        cx, cy, a, b = r.randrange(S), r.randrange(S), 5+r.random()*8, 3+r.random()*5
        for y in range(-14, 15):
            for x in range(-18, 19):
                k = (x/a)**2+(y/b)**2+(r.random()-.5)*.5
                if k < 1: im.putpixel(((cx+x) % S, (cy+y) % S), mul(revoque, .92+r.random()*.12) if k < .8 else mul(revoque, .6))
    guardar(ruido(im, r, .1), n)
ladrillo('ladrillo', '#8a68a8', '#33223f', 5, roto=2, revoque='#6f5a86')
ladrillo('ladrillo_rojo', '#a8485a', '#34121c', 9)
ladrillo('ladrillo_calle', '#85607a', '#2c1c2c', 14, roto=1, revoque='#5f4a62')
ladrillo('medianera', '#a07a62', '#4a362c', 21, roto=3, revoque='#a8988a')

def tablas(n, base, S=64, w=8, semilla=3):
    r = random.Random(semilla); im = nueva(S, S, mul(base, .3)); d = ImageDraw.Draw(im)
    for i in range(S//w):
        corte = r.randrange(S); c1, c2 = mul(base, .8+r.random()*.4), mul(base, .8+r.random()*.4)
        for y in range(S):
            c = c1 if y < corte else c2
            for x in range(w-1): im.putpixel((i*w+x, y), mul(c, 1+.12*math.sin(x*1.9+y*.13+i*5)))
        d.line((i*w, corte, i*w+w-2, corte), fill=mul(base, .35)); d.point((i*w+1, (corte+2) % S), fill=mul(base, .3)); d.point((i*w+w-3, (corte+2) % S), fill=mul(base, .3))
    guardar(ruido(im, r, .1), n)
tablas('tablas', '#7a5a94'); tablas('madera', '#a8623a', semilla=8)

def chapa():  # frente de los palcos y de la cabina: paneles de chapa perforada con marco
    r = random.Random(2); im = nueva(64, 64, '#5e4a78'); d = ImageDraw.Draw(im)
    for y in range(8, 56, 4):
        for x in range(6+(y//4 % 2)*2, 58, 4): im.putpixel((x, y), rgb('#1d1428')); im.putpixel((x, y+1), rgb('#84689f'))
    d.rectangle((0, 0, 63, 63), outline=rgb('#251a33')); d.rectangle((1, 1, 62, 62), outline=rgb('#8f72ae')); d.line((1, 62, 62, 62), fill=rgb('#3b2c4d')); d.line((62, 1, 62, 62), fill=rgb('#3b2c4d'))
    for x, y in ((4, 4), (59, 4), (4, 59), (59, 59)): d.rectangle((x-1, y-1, x, y), fill=rgb('#c2a4dc'))
    guardar(ruido(im, r, .08), 'chapa')
chapa()

def techo():  # placas acústicas y chapas
    r = random.Random(4); im = nueva(64, 64, '#5c4c74'); d = ImageDraw.Draw(im)
    for x in range(0, 64, 4): d.line((x, 0, x, 63), fill=rgb('#3a2e4c')); d.line((x+1, 0, x+1, 63), fill=rgb('#75618f'))
    d.rectangle((0, 0, 63, 1), fill=rgb('#2a2038')); guardar(ruido(im, r, .1), 'techo')
techo()

def damero(n, a, b, S=64, c=2, junta='#241c2e', manchas=10, semilla=6):
    r = random.Random(semilla); im = nueva(S, S, junta); d = ImageDraw.Draw(im); k = S//c
    for y in range(c):
        for x in range(c):
            q = mul(a if (x+y) % 2 else b, .92+r.random()*.16); d.rectangle((x*k, y*k, x*k+k-2, y*k+k-2), fill=q); d.line((x*k, y*k, x*k+k-2, y*k), fill=mul(q, 1.2)); d.line((x*k, y*k, x*k, y*k+k-2), fill=mul(q, 1.12))
            if r.random() < .4:
                px, py = x*k+r.randrange(4, k-6), y*k+2
                for i in range(k-6): d.point((px+int(3*math.sin(i*.7)), py+i), fill=mul(q, .6))
    for _ in range(manchas):
        x, y = r.randrange(S), r.randrange(S)
        for i in range(12): im.putpixel(((x+r.randrange(-3, 4)) % S, (y+r.randrange(-2, 3)) % S), mul(im.getpixel((x, y)), .75))
    guardar(ruido(im, r, .07), n)
damero('damero', '#d8d2c4', '#3c3a44'); damero('damero_rojo', '#9a2038', '#2c1018', semilla=9); damero('baldosa', '#7a6590', '#4a3c5c', semilla=11); damero('patio', '#a87058', '#805040', junta='#3a2018', semilla=13)

def azulejo():
    r = random.Random(8); im = nueva(64, 64, '#5f6f68'); d = ImageDraw.Draw(im)
    for y in range(8):
        for x in range(8):
            c = mul('#c4dcd0', .86+r.random()*.2)
            if y == 1: c = mul(VC if x % 2 else CR, .9+r.random()*.15)
            if r.random() < .05: c = rgb('#4a4640')
            d.rectangle((x*8, y*8, x*8+6, y*8+6), fill=c); d.line((x*8, y*8, x*8+6, y*8), fill=mul(c, 1.15)); d.point((x*8+1, y*8+1), fill=(255, 255, 255))
            if r.random() < .12: d.line((x*8+r.randrange(6), y*8+1, x*8+r.randrange(6), y*8+6), fill=mul(c, .55))
    guardar(im, 'azulejo')
azulejo()

def afiches():
    """16 afiches de 64x64 en una plancha de 256: uno por género, y pavadas de Discos Raros."""
    im = nueva(256, 256, NE); r = random.Random(12)
    def smiley(d, cx, cy, R, c=AM, o=NE, x_x=False):
        d.ellipse((cx-R, cy-R, cx+R, cy+R), fill=c, outline=o)
        for s in (-1, 1):
            ex = cx+s*R*.36
            if x_x: d.line((ex-3, cy-R*.3-3, ex+3, cy-R*.3+3), fill=o, width=2); d.line((ex+3, cy-R*.3-3, ex-3, cy-R*.3+3), fill=o, width=2)
            else: d.ellipse((ex-R*.12, cy-R*.5, ex+R*.12, cy-R*.05), fill=o)
        d.arc((cx-R*.62, cy-R*.55, cx+R*.62, cy+R*.62), 15, 165, fill=o, width=max(2, int(R*.12)))
    def vinilo(d, cx, cy, R, c):
        d.ellipse((cx-R, cy-R, cx+R, cy+R), fill=NE)
        for k in range(int(R)-2, int(R*.45), -3): d.ellipse((cx-k, cy-k, cx+k, cy+k), outline='#3a3a4a')
        d.ellipse((cx-R*.4, cy-R*.4, cx+R*.4, cy+R*.4), fill=c); d.ellipse((cx-1, cy-1, cx+1, cy+1), fill=NE)
    def a(i, bg, f):
        t = nueva(64, 64, bg); d = ImageDraw.Draw(t); d.fontmode = '1'; f(t, d)
        d.rectangle((0, 0, 63, 63), outline=mul(bg, .6)); im.paste(ruido(t, r, .07), (i % 4*64, i//4*64))
    def techno(t, d):
        for i in range(9): d.rectangle((6+i*6, 40-abs(4-i)*6, 9+i*6, 44), fill=NE)
        texto(d, (8, 50), 'TECHNO', NE); 
    def house(t, d): d.polygon([(32, 6), (56, 26), (50, 26), (50, 44), (14, 44), (14, 26), (8, 26)], fill=CR); smiley(d, 32, 30, 10); texto(d, (12, 50), 'HOUSE', CR)
    def dnb(t, d):
        for i in range(5): d.line((4, 10+i*8, 60, 4+i*9), fill=AM, width=2)
        texto(d, (9, 18), 'DnB', CR, 16, NE); texto(d, (16, 50), '174', AM, 8)
    def psy(t, d):
        for k in range(30, 0, -4): d.ellipse((32-k, 26-k*.8, 32+k, 26+k*.8), fill=[ROJO, AM, VC, ROSA][k//4 % 4])
        d.ellipse((28, 20, 36, 32), fill=NE); texto(d, (20, 52), 'PSY', CR)
    def garage(t, d): d.rectangle((8, 12, 56, 42), fill='#8a8a98'); [d.line((8, y, 56, y), fill='#4a4a58') for y in range(14, 42, 4)]; d.rectangle((26, 34, 38, 42), fill=NE); texto(d, (8, 50), 'GARAGE', NE)
    def ukg(t, d): d.line((0, 0, 63, 44), fill=CR, width=7); d.line((63, 0, 0, 44), fill=CR, width=7); d.line((32, 0, 32, 44), fill=CR, width=12); d.line((0, 22, 63, 22), fill=CR, width=12); d.line((32, 0, 32, 44), fill=ROJO, width=6); d.line((0, 22, 63, 22), fill=ROJO, width=6); d.rectangle((0, 45, 63, 63), fill=NE); texto(d, (20, 51), 'UKG', AM)
    def cono(t, d): d.polygon([(32, 6), (46, 44), (18, 44)], fill='#ff7a1a'); d.polygon([(28, 18), (36, 18), (39, 27), (25, 27)], fill=CR); d.rectangle((12, 44, 52, 48), fill='#ff7a1a'); texto(d, (8, 53), 'SE BUSCA'[:8], NE) if False else texto(d, (12, 53), 'RAROS', NE)
    def busca(t, d): texto(d, (12, 5), 'SE', NE); texto(d, (4, 14), 'BUSCA', NE); smiley(d, 32, 39, 13, '#c8a070'); texto(d, (8, 54), '$ 303', ROJO)
    def ojo(t, d): d.ellipse((6, 14, 58, 44), fill=CR); d.ellipse((20, 16, 44, 42), fill=VC); d.ellipse((27, 23, 37, 35), fill=NE); [d.line((32, 29, 32+40*math.cos(q*.52), 29+40*math.sin(q*.52)), fill=AM) for q in range(0)]; texto(d, (12, 52), 'TE VI', AM)
    def pulpo(t, d):
        d.ellipse((18, 6, 46, 34), fill=ROSA)
        for i in range(6): d.arc((8+i*8, 24, 20+i*8, 48), 0 if i % 2 else 180, 180 if i % 2 else 360, fill=ROSA, width=3)
        d.ellipse((24, 16, 29, 23), fill=NE); d.ellipse((35, 16, 40, 23), fill=NE); texto(d, (16, 52), 'WAWA', AM)
    def fader(t, d):
        for i in range(4): d.rectangle((12+i*12, 8, 14+i*12, 44), fill=NE); y = [30, 14, 22, 36][i]; d.rectangle((8+i*12, y, 18+i*12, y+5), fill=[ROJO, AM, VC, CR][i])
        texto(d, (4, 51), 'MAS BPM'[:7], NE)
    def gato(t, d): d.polygon([(14, 10), (24, 18), (40, 18), (50, 10), (50, 40), (40, 48), (24, 48), (14, 40)], fill=NE); d.ellipse((20, 24, 29, 33), fill=AM); d.ellipse((35, 24, 44, 33), fill=AM); d.line((24, 24, 24, 33), fill=NE); d.line((39, 24, 39, 33), fill=NE); texto(d, (16, 53), 'MIAU', NE)
    F = [(ROJO, techno), (VC, house), ('#2a2a6a', dnb), ('#5a1a7a', psy), (AM, garage), ('#1f3d99', ukg), (AM, lambda t, d: smiley(d, 32, 32, 26, AM)), (ROJO, lambda t, d: vinilo(d, 32, 32, 27, AM)),
         ('#3a8fd0', cono), (CR, busca), (ROJO, ojo), ('#1a6a7a', pulpo), (ROSA, fader), ('#ff7a1a', gato), (NE, lambda t, d: smiley(d, 32, 32, 26, ROSA, NE, True)), (CR, lambda t, d: vinilo(d, 32, 32, 27, ROJO))]
    for i, (bg, f) in enumerate(F): a(i, bg, f)
    guardar(im, 'afiches')
afiches()

def pintadas():
    """Pared del pasillo pintada con aerosol: 256x128, entera (no se repite)."""
    r = random.Random(33); im = nueva(256, 128, '#54466a'); d = ImageDraw.Draw(im)
    ruido(im, r, .12)
    for _ in range(26):
        x, y, R = r.randrange(256), r.randrange(128), 4+r.random()*16; c = r.choice(['#6a5688', '#41355a', '#7a4a6a', '#3f5a5a'])
        for _ in range(int(R*R*1.6)):
            q, k = r.random()*6.28, r.random()**.5*R; px, py = int(x+math.cos(q)*k*1.6), int(y+math.sin(q)*k)
            if 0 <= px < 256 and 0 <= py < 128: im.putpixel((px, py), rgb(c))
    def tag(x, y, t, c, s, borde=NE):
        f = font(s); d.fontmode = '1'
        for dx in range(-2, 4):
            for dy in range(-2, 4): d.text((x+dx, y+dy), t, font=f, fill=borde)
        d.text((x, y), t, font=f, fill=c); w = int(d.textlength(t, font=f))
        for _ in range(w//9): px = x+r.randrange(w); h = r.randrange(4, 16); yy = y+s; d.line((px, yy, px, yy+h), fill=c)
        d.text((x, y-1), t, font=f, fill=mix(c, '#ffffff', .35)); d.text((x, y), t, font=f, fill=c)
    tag(10, 22, 'DR', ROJO, 40, CR); tag(104, 20, 'RAROS', AM, 24); tag(112, 62, 'PUM PUM', ROSA, 16); tag(14, 78, 'DnB<3', VC, 16, CR); tag(164, 92, '303', '#3a8fd0', 24, CR)
    texto(d, (84, 112), 'aca bailo', CR); texto(d, (8, 108), 'wawa', ROSA); texto(d, (60, 8), 'mas graves', '#9a86b4'); texto(d, (196, 8), 'x_x', AM)
    for x, y, R in ((92, 98, 9), (238, 52, 12)): d.ellipse((x-R, y-R, x+R, y+R), outline=AM, width=2); d.line((x-3, y-4, x-3, y-1), fill=AM, width=2); d.line((x+3, y-4, x+3, y-1), fill=AM, width=2); d.arc((x-5, y-5, x+5, y+5), 20, 160, fill=AM, width=2)
    guardar(im, 'pintadas')
pintadas()

def truss():
    im = Image.new('RGBA', (32, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im); a, b = '#b0b0c0', '#6a6a7c'
    d.line((0, 15, 16, 0), fill=b, width=2); d.line((16, 0, 31, 15), fill=b, width=2); d.rectangle((0, 0, 31, 1), fill=a); d.rectangle((0, 14, 31, 15), fill=a); d.rectangle((0, 0, 1, 15), fill=a); guardar(im, 'truss')
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(im)  # follaje: hojas sueltas
    r = random.Random(3)
    for _ in range(46): x, y = r.randrange(32), r.randrange(32); c = r.choice(['#2f8a4a', '#1f6a3a', '#4aa85a', '#16502c']); [im.putpixel(((x+i) % 32, (y+j) % 32), rgb(c)+(255,)) for i in range(4) for j in range(3) if abs(i-1.5)+abs(j-1) < 2.2]
    guardar(im, 'hojas')
truss()

def persiana():
    r = random.Random(17); im = nueva(128, 64, '#7a7a8a'); d = ImageDraw.Draw(im)
    for y in range(0, 64, 4): d.line((0, y, 127, y), fill=rgb('#4a4a5a')); d.line((0, y+1, 127, y+1), fill=rgb('#a2a2b4'))
    f = font(24); d.fontmode = '1'
    for t, x, y, c in (('DR', 6, 18, ROJO), ('303', 58, 22, VC)):
        for dx in (-2, 0, 2):
            for dy in (-2, 0, 2): d.text((x+dx, y+dy), t, font=f, fill=NE)
        d.text((x, y), t, font=f, fill=c)
    for y in range(0, 64, 4): d.line((0, y, 127, y), fill=rgb('#3a3a48'))
    guardar(ruido(im, r, .1), 'persiana')
    im = nueva(64, 64, '#4e4a5c'); d = ImageDraw.Draw(im); ruido(im, r, .22)
    for _ in range(3): x, y = r.randrange(64), r.randrange(64); [d.point(((x+i) % 64, (y+int(4*math.sin(i*.5))) % 64), fill=rgb('#2c2a38')) for i in range(22)]
    guardar(im, 'asfalto')
    im = nueva(64, 64, '#4a4654'); d = ImageDraw.Draw(im)  # vereda porteña: vainillas
    for y in range(2):
        for x in range(2):
            c = mul('#8a8494', .9+r.random()*.2); d.rectangle((x*32, y*32, x*32+30, y*32+30), fill=c)
            for i in range(5): (d.line((x*32+3, y*32+5+i*5, x*32+27, y*32+5+i*5), fill=mul(c, .68)) if (x+y) % 2 else d.line((x*32+5+i*5, y*32+3, x*32+5+i*5, y*32+27), fill=mul(c, .68)))
    guardar(ruido(im, r, .1), 'vereda')
persiana()

def cartelitos():  # plancha de cosas sueltas de 64x32: espejo, heladera, pantallas, salida
    im = nueva(128, 128, NE); d = ImageDraw.Draw(im); d.fontmode = '1'
    d.rectangle((0, 0, 63, 31), fill='#7f9ab0'); [d.polygon([(i, 0), (i+7, 0), (i-13, 31), (i-20, 31)], fill='#a8c0d2') for i in (20, 34, 66)]; texto(d, (6, 18), 'HOLA', ROJO)
    d.rectangle((64, 0, 127, 31), fill=VC); texto(d, (72, 13), 'SALIDA', CR); d.rectangle((65, 1, 126, 30), outline=CR)
    d.rectangle((0, 32, 63, 63), fill='#20303a'); [d.rectangle((3+i*6, 38+j*13, 6+i*6, 46+j*13), fill=[VC, AM, ROJO, CR, '#3a8fd0'][(i+j*2) % 5]) for i in range(10) for j in range(2)]; d.line((0, 47, 63, 47), fill='#8a9aa8')
    d.rectangle((64, 32, 127, 63), fill=NE); [d.line((66+i, 48-int(12*abs(math.sin(i*.37)*math.sin(i*.09))), 66+i, 48+int(12*abs(math.sin(i*.37)*math.sin(i*.09)))), fill=[ROJO, AM, VC][i//8 % 3]) for i in range(60)]
    d.rectangle((0, 64, 63, 95), fill='#6a4a8a'); texto(d, (4, 68), 'NO', CR); texto(d, (4, 78), 'TOCAR', AM); d.rectangle((1, 65, 62, 94), outline=CR)
    d.rectangle((64, 64, 127, 95), fill=AM); texto(d, (68, 70), 'BIRRA', NE); texto(d, (68, 82), '$ 303', ROJO)
    d.rectangle((0, 96, 63, 127), fill=CR); texto(d, (4, 100), 'TAXI', NE); d.rectangle((64, 96, 127, 127), fill=NE); texto(d, (68, 100), '60 DR', AM); texto(d, (68, 112), 'BAILE', AM)
    guardar(im, 'cosas')
cartelitos()
