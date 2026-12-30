"""El dibujo del piso del pinball, plano y a mano alzada: python scripts/blender/pinball_piso.py <salida.png>
Después pinball.py lo pone abajo de la mesa y le hornea las luces y las sombras."""
import json, math, random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
AQUI = Path(__file__).resolve().parent
M = json.loads((AQUI / '../../src/escritorio/juegos/mesa.json').read_text(encoding='utf8'))
K = 16; W, H = M['ancho'] * K, M['alto'] * K
random.seed(12)
im = Image.new('RGB', (W, H), '#2b1458'); d = ImageDraw.Draw(im)
def onda(pts, amp=.35, paso=1.6):
    """Pasa un contorno a trazo tembloroso."""
    out = []
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        n = max(1, int(math.hypot(bx - ax, by - ay) / paso))
        out += [((ax + (bx - ax) * k / n + random.uniform(-amp, amp)) * K, (ay + (by - ay) * k / n + random.uniform(-amp, amp)) * K) for k in range(n)]
    return out
def forma(pts, color, borde='#12081f', g=.9, amp=.25):
    p = onda(pts, amp); d.polygon(p, fill=color)
    if borde: d.line(p + p[:2], fill=borde, width=int(g * K), joint='curve')
def ovalo(x, y, rx, ry, n=40, a0=0, a1=2 * math.pi): return [(x + math.cos(a0 + (a1 - a0) * k / n) * rx, y + math.sin(a0 + (a1 - a0) * k / n) * ry) for k in range(n)]
def letra(t, x, y, tam, color, giro=0, borde='#12081f'):
    f = ImageFont.truetype(str(AQUI / 'letra/LilitaOne.ttf'), int(tam * K)); c = Image.new('RGBA', (int(tam * K * (len(t) + 1)), int(tam * K * 2)), (0, 0, 0, 0))
    ImageDraw.Draw(c).text((c.width / 2, c.height / 2), t, font=f, fill=color, anchor='mm', stroke_width=int(tam * K * .1), stroke_fill=borde)
    c = c.rotate(giro, expand=True, resample=Image.BICUBIC); im.paste(c, (int(x * K - c.width / 2), int(y * K - c.height / 2)), c)
# Rayos que salen de la puerta, torcidos como un disco derretido
cx, cy = 45.5, 34
for k in range(28):
    p = [(cx, cy)]
    for lado in (0, 1):
        q = [(cx + math.cos(a) * r, cy + math.sin(a) * r) for r in range(6, 215, 6) for a in [(k + lado) * 2 * math.pi / 28 + .22 * math.sin(r / 21)]]
        p += q if lado == 0 else q[::-1]
    d.polygon([(x * K, y * K) for x, y in p], fill=('#5a1f8c', '#2b1458')[k % 2] if k % 4 else '#8a1f7a')
# Trama de puntos de historieta
for j in range(0, 120):
    for i in range(0, 62):
        x, y = i * 1.65 + (j % 2) * .82, j * 1.65; r = .46 * max(0, min(1, (y - 70) / 130)); r and d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill='#1c0c3d')
# Damero ondulado alrededor del vinilo
D = M['disco']
for a in range(24):
    for r in range(3):
        if (a + r) % 2: continue
        r0, r1 = D['r'] + 1 + r * 2.6, D['r'] + 1 + (r + 1) * 2.6; t0, t1 = [(a + q) * 2 * math.pi / 24 for q in (0, 1)]
        d.polygon([((D['x'] + math.cos(t + .1 * r) * q) * K, (D['y'] + math.sin(t + .1 * r) * q) * K) for t, q in ((t0, r0), (t1, r0), (t1, r1), (t0, r1))], fill='#f9f2e8' if r < 2 else '#ffe600')
d.ellipse([(D['x'] - D['r'] - 1) * K, (D['y'] - D['r'] - 1) * K, (D['x'] + D['r'] + 1) * K, (D['y'] + D['r'] + 1) * K], fill='#12081f')
# Flechas gordas al jefe
for k, y in enumerate((92, 83)):
    w = 5.5 - k; forma([(47, y - 4), (47 + w, y + 1.5), (47 + w * .45, y + 1.5), (47 + w * .45, y + 5), (47 - w * .45, y + 5), (47 - w * .45, y + 1.5), (47 - w, y + 1.5)], '#ffe600')
# La lengua que invita a la rampa
R = M['rampa']; x, y = R['x'], R['y']
forma([(x - 4, y - 8), (x + 4, y - 8), (x + 4.4, y + 8), (x + 3.4, y + 14), (x, y + 16.5), (x - 3.4, y + 14), (x - 4.4, y + 8)], '#ff4f8b'); d.line([(x * K, (y - 6) * K), ((x + .3) * K, (y + 11) * K)], fill='#b81d5c', width=int(.8 * K))
# Ojos que espían
for ex, ey, mx in ((66.5, 78, -1.2), (72.5, 77, -1.2)):
    forma(ovalo(ex, ey, 3.1, 3.8), '#f9f2e8'); d.ellipse([(ex + mx - 1.1) * K, (ey + .4 - 1.1) * K, (ex + mx + 1.1) * K, (ey + .4 + 1.1) * K], fill='#12081f')
# La boca que se come las bolas, entre las paletas
forma([(23, 175), (31, 171.5), (40, 172.5), (45.5, 174), (51, 172.5), (60, 171.5), (68, 175), (69, 196), (22, 196)], '#ff004a', g=1.2)
forma([(26.5, 178), (34, 175.5), (45.5, 177), (57, 175.5), (64.5, 178), (65, 197), (26, 197)], '#1a0410', g=.8)
for k in range(8):
    a = 28.4 + k * 4.35; forma([(a, 176.8), (a + 3.8, 176.6), (a + 3.4, 181.4 + (k % 3) * .7), (a + .5, 181.2 + (k % 2))], '#fff7dc' if k != 5 else '#ffc21f', g=.5)
forma(ovalo(45.5, 194, 12, 7.5), '#ff4f8b', g=.8)
# Carteles de los costados
letra('CHAU', 6.9, 160, 3.1, '#ff4f8b', 90); letra('CHAU', 84.1, 160, 3.1, '#ff4f8b', -90)
# Carril del resorte
d.rectangle([87 * K, 50 * K, W, H], fill='#14357a')
for y in range(62, 178, 13): forma([(92, y - 4), (95.4, y + 1), (93.4, y + 1), (93.4, y + 5), (90.6, y + 5), (90.6, y + 1), (88.6, y + 1)], '#39d5ff', g=.5)
for l in M['letras']:
    d.ellipse([(l['x'] - 4.2) * K, (l['y'] - 4.2) * K, (l['x'] + 4.2) * K, (l['y'] + 4.2) * K], fill='#12081f'); d.ellipse([(l['x'] - 3.5) * K, (l['y'] - 3.5) * K, (l['x'] + 3.5) * K, (l['y'] + 3.5) * K], fill='#4a2f86'); letra(l['l'], l['x'], l['y'], 5.2, '#8d6fd0', random.uniform(-9, 9))
im.save(sys.argv[1])
