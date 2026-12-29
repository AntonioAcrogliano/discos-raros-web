"""Fabrica los sonidos del sitio (menús y juegos): python scripts/sonidos.py [carpeta-demo]

Todo sale de acá, sin muestras de nadie: batería, acordes de rave, púa, scratch y freno de bandeja,
afinados en la misma tonalidad (la menor). Deja public/sonidos/menu.wav, juegos.wav y ritmos.wav (todos los
sonidos en fila) y src/style-kit/sonidos.ts (dónde empieza y cuánto dura cada uno).
Con una carpeta como argumento deja además un demo.mp3 para escucharlos de corrido.
"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

SR, OUT = 44100, 22050
RAIZ = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(66)
LA = 220.0
nota = lambda n: LA * 2 ** (n / 12)

def T(d): return np.arange(int(d * SR)) / SR
def ruido(d): return rng.uniform(-1, 1, int(d * SR))
def cae(d, tau, ataque=0.001):
    t = T(d)
    return np.minimum(t / ataque, 1) * np.exp(-t / tau)
def filtro(x, tipo, f, orden=2):
    return sosfilt(butter(orden, f, tipo, fs=SR, output='sos'), x)
def sierra(f, d, fase=0.0):
    ph = fase + (np.cumsum(f) / SR if np.ndim(f) else f * T(d))
    return 2 * (ph % 1) - 1
def seno(f, d):
    return np.sin(2 * np.pi * (np.cumsum(f) / SR if np.ndim(f) else f * T(d)))
def suma(*partes):
    """(segundo, volumen, sonido)…"""
    n = max(int(a * SR) + len(x) for a, _, x in partes)
    y = np.zeros(n)
    for a, v, x in partes:
        i = int(a * SR); y[i:i + len(x)] += v * x
    return y
def sucio(x, k=2.0): return np.tanh(x * k) / np.tanh(k)
def sala(x, cola=0.25, v=0.25):
    """Un cuarto chico: ruido que se apaga."""
    ir = filtro(ruido(cola) * cae(cola, cola / 5), 'lowpass', 5000)
    ir /= np.sqrt((ir ** 2).sum())
    n = len(x) + len(ir)
    h = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    h[:len(x)] += x / max(v, 1e-6)
    return h * v

# --- La batería ---
def bombo(d=0.3, f=48, punch=170, tau=0.09):
    t = T(d)
    return sucio(seno(f + punch * np.exp(-t / 0.018), d) * cae(d, tau) + 0.25 * filtro(ruido(d), 'highpass', 2500) * cae(d, 0.003), 1.8)
def caja(d=0.2):
    return seno(185 + 90 * np.exp(-T(d) / 0.01), d) * cae(d, 0.04) * 0.7 + filtro(ruido(d), 'bandpass', [1200, 8500]) * cae(d, 0.055)
def aplauso(d=0.26):
    x = filtro(ruido(d), 'bandpass', [900, 4200])
    return suma(*[(k * 0.011, 0.7, x[:int(0.02 * SR)] * cae(0.02, 0.004)) for k in range(3)], (0.033, 1.0, x * cae(d, 0.05)))
def hat(d=0.06, tau=0.012):
    m = sum(np.sign(seno(f, d)) for f in (2990, 4210, 5330, 6470, 7610)) / 5
    return filtro(m + ruido(d) * 0.6, 'highpass', 6500) * cae(d, tau)
def platillo(d=1.0): return hat(d, d / 4.5)
def cencerro(n=0, d=0.22):
    x = np.sign(seno(562 * 2 ** (n / 12), d)) + np.sign(seno(845 * 2 ** (n / 12), d))
    return filtro(x, 'bandpass', [500, 3800]) * (cae(d, 0.012) + 0.35 * cae(d, 0.07))
def tom(f, d=0.25): return seno(f * (1 + 0.6 * np.exp(-T(d) / 0.03)), d) * cae(d, 0.07)

# --- Los acordes de rave ---
def stab(notas, d=0.35, tau=0.1, brillo=5200):
    x = sum(sierra(nota(n) * 2 ** (c / 1200), d, rng.random()) for n in notas for c in (-11, 0, 9)) / (3 * len(notas)) * 2
    oscuro, claro = filtro(x, 'lowpass', 900), filtro(x, 'lowpass', brillo)
    e = np.exp(-T(d) / (tau * 0.6))
    return sucio((claro * e + oscuro * (1 - e)) * cae(d, tau, 0.002), 2.2)
def hoover(n, d, sube=0.0):
    """El bajo de aspiradora del hardcore."""
    t = T(d); f = nota(n) * 2 ** ((np.minimum(t / 0.09, 1) * 7 - 7 + sube * t / d) / 12)
    x = sum(sierra(f * m * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * t + k)), d, k / 3) for k, m in enumerate((0.5, 1, 1.008, 1.5)))
    return sucio(filtro(x, 'lowpass', 3800) * 0.5, 1.6) * np.minimum(t / 0.01, 1) * np.minimum((d - t) / 0.05, 1)
MENOR, MAYOR = (0, 3, 7, 10), (-4, 0, 3, 7)

# --- La bandeja ---
def voz(d=1.0, f=150):
    """Un "aaah" sucio: lo que hay grabado en el disco que se rasca."""
    x = sierra(f * (1 + 0.01 * np.sin(2 * np.pi * 5 * T(d))), d) + 0.35 * ruido(d)
    return sum(v * filtro(x, 'bandpass', b) for v, b in ((1, [600, 900]), (0.9, [1050, 1500]), (0.7, [2300, 3300]))) * 2
DISCO = voz(1.6)
def scratch(d, donde):
    """Lee el disco según `donde` (segundo del disco en cada momento): la mano para adelante y para atrás."""
    t = T(d); pos = donde(t / d)
    # Una mano no va a más de unas 2,6 veces la velocidad del disco: más rápido ya no es scratch, es chillido.
    pos = pos[0] + (pos - pos[0]) * min(1, 2.6 / (np.abs(np.gradient(pos)).max() * SR))
    x = np.interp(pos * SR, np.arange(len(DISCO)), DISCO)
    vel = np.abs(np.gradient(pos) * SR)
    x = x * np.minimum(vel / 0.8, 1) + 0.12 * filtro(ruido(d), 'highpass', 3000) * np.minimum(vel / 2, 1)
    return filtro(sucio(x, 1.5), 'lowpass', 6000) * np.minimum(t / 0.002, 1) * np.minimum((d - t) / 0.006, 1)
def freno(x, d):
    """La bandeja que se apaga: lo que suena se va frenando."""
    t = T(d); pos = d * 0.5 * (1 - (1 - t / d) ** 2)
    return np.interp(pos * SR, np.arange(len(x)), x) * np.minimum((d - t) / (d * 0.35), 1)
def pua(d=0.03, f=2400):
    return filtro(ruido(d), 'bandpass', [f * 0.7, f * 1.5]) * cae(d, 0.003, 0.0002) + 0.5 * seno(f / 6, d) * cae(d, 0.006, 0.0002)
def fritura(d, cuanta=60):
    x = 0.03 * filtro(ruido(d), 'highpass', 2500)
    for i in rng.integers(0, len(x) - 60, int(d * cuanta)): x[i:i + 50] += rng.uniform(-0.8, 0.8) * np.exp(-np.arange(50) / 7)
    return x * np.minimum((d - T(d)) / 0.08, 1)
def pianito(n, d=0.5): return sum(seno(nota(n) * k, d) * cae(d, 0.16 / k) / k for k in (1, 2, 3, 4))
def gente(d=1.6):
    x = sum(v * filtro(ruido(d), 'bandpass', b) for v, b in ((1, [500, 1100]), (0.7, [1300, 2300])))
    t = T(d)
    return x * np.minimum(t / 0.12, 1) * np.exp(-np.maximum(t - 0.4, 0) / 0.45) * (1 + 0.25 * np.sin(2 * np.pi * 7 * t))
def soplido(d, a, b):
    """Algo que pasa volando: ruido con el filtro barriendo de `a` a `b` Hz."""
    t = T(d); x = ruido(d); capas = np.geomspace(a, b, 6); y = 0
    for k, f in enumerate(capas): y = y + filtro(x, 'bandpass', [f * 0.75, f * 1.3]) * np.exp(-((t / d - (k + 0.5) / 6) / 0.16) ** 2)
    return y * np.minimum((d - t) / 0.03, 1)
def carne(peso):
    """Una piña: bombo corto, golpe seco y cuero."""
    d = 0.16 + 0.16 * peso
    return sucio(suma((0, 1.0, bombo(d, 62 - 18 * peso, 150, 0.04 + 0.05 * peso)), (0, 0.8, filtro(ruido(d), 'bandpass', [350, 1900]) * cae(d, 0.018 + 0.02 * peso)), (0.004, 0.35, aplauso(0.12))), 1.6 + peso)
def silbato(d):
    t = T(d); f = 2350 + 130 * np.sign(np.sin(2 * np.pi * 38 * t))
    return (seno(f, d) + 0.25 * filtro(ruido(d), 'bandpass', [2000, 4500])) * np.minimum(t / 0.01, 1) * np.minimum((d - t) / 0.03, 1)
def eructo(d=0.62):
    t = T(d); f = 88 - 34 * t / d + 9 * np.sin(2 * np.pi * 13 * t) + np.interp(t, np.arange(0, d + .02, .02), rng.uniform(-9, 9, len(np.arange(0, d + .02, .02))))
    x = sierra(f, d) + 0.3 * ruido(d); ab = np.sin(np.pi * t / d)
    return sucio(filtro(x, 'bandpass', [280, 620]) * 1.6 + filtro(x, 'bandpass', [750, 1250]) * ab, 2.2) * np.minimum(t / 0.02, 1) * np.minimum((d - t) / 0.12, 1) * (0.7 + 0.3 * np.sin(2 * np.pi * 26 * t))
def bajo(n, d=0.3):
    """Bajo ácido: sierra con el filtro que se cierra."""
    x = sierra(nota(n), d); y = 0
    for f, tau in ((260, 0.3), (700, 0.09), (1700, 0.04)): y = y + filtro(x, 'bandpass', [f * 0.6, f * 1.5]) * cae(d, tau)
    return sucio(filtro(x, 'lowpass', 200) * cae(d, 0.16) + y, 2.4) * np.minimum((d - T(d)) / 0.02, 1)
def grito(a, b, d):
    t = T(d); f = a + (b - a) * (t / d) ** 0.7 + 14 * np.sin(2 * np.pi * 9 * t); x = sierra(f, d)
    return sum(v * filtro(x, 'bandpass', q) for v, q in ((1, [560, 900]), (0.8, [1100, 1600]), (0.4, [2400, 3200]))) * np.minimum(t / 0.015, 1) * np.minimum((d - t) / 0.08, 1)
ida = lambda a, b: (lambda u: a + (b - a) * np.sin(u * np.pi / 2))
vaiven = lambda a, amp, n: (lambda u: a + amp * (1 - np.cos(2 * np.pi * n * u)) / 2)

# nombre: (sonido, volumen de pico)
MENU = {
    'pua1': (suma((0, 1, pua()), (0, 0.25, hat(0.04, 0.006))), 0.5),
    'pua2': (suma((0, 1, pua(f=2900)), (0, 0.25, hat(0.04, 0.005))), 0.5),
    'pua3': (suma((0, 1, pua(f=2050)), (0, 0.25, hat(0.04, 0.007))), 0.5),
    'elegir': (sala(suma((0, 0.9, stab(MENOR, 0.2, 0.05)), (0, 0.55, bombo(0.14, 70, 140, 0.03)), (0, 0.2, hat())), 0.18, 0.5), 0.8),
    'volver': (scratch(0.13, ida(0.62, 0.3)), 0.7),
    'abrir': (sala(suma((0, 0.8, scratch(0.09, ida(0.2, 0.48))), (0.09, 0.9, stab(MENOR, 0.24, 0.07)), (0.09, 0.6, bombo(0.18, 58, 150, 0.05)), (0.05, 0.2, fritura(0.3))), 0.2, 0.5), 0.85),
    'cerrar': (suma((0, 0.8, scratch(0.12, ida(0.7, 0.22))), (0.12, 0.5, tom(92, 0.14)), (0.12, 0.5, pua())), 0.75),
    'error': (suma((0, 1, cencerro()), (0, 0.5, tom(110, 0.2))), 0.7),
    'entrar': (sala(suma((0, 0.7, scratch(0.24, vaiven(0.2, 0.3, 1.5))), (0.24, 1, stab(MENOR, 0.16, 0.06)), (0.24, 0.8, bombo()), (0.42, 0.8, stab(MAYOR, 0.14, 0.05)), (0.42, 0.5, caja()), (0.54, 1, stab((3, 7, 10, 15), 0.6, 0.2)), (0.54, 0.9, bombo()), (0.54, 0.35, platillo(0.8))), 0.35, 0.5), 0.9),
    'prender': (sala(suma((0, 0.6, fritura(1.5)), (0, 0.6, bombo(0.2, 55, 60, 0.05)), (0.25, 0.7, pianito(12)), (0.4, 0.7, pianito(7)), (0.55, 0.7, pianito(15)), (0.7, 0.9, pianito(19, 0.9)), (0.7, 0.55, stab(MAYOR, 0.7, 0.28, 2600)), (0.7, 0.6, bombo())), 0.5, 0.4), 0.8),
    'alzar': (grito(260, 620, 0.2), 0.5), 'volar': (grito(560, 240, 0.55), 0.55), 'aterriza': (suma((0, 1, tom(80, 0.2)), (0, 0.4, caja(0.07))), 0.7),
    'spray': (filtro(ruido(0.12), 'highpass', 2200) * np.sin(np.pi * T(0.12) / 0.12), 0.35),
    'apagar': (suma((0, 1, freno(suma(*[(k * 0.17, 0.8, bombo(0.17)) for k in range(0, 6, 2)], *[(k * 0.17, 0.6, stab(MENOR, 0.17, 0.09)) for k in range(6)]), 1.2)), (1.1, 0.5, pua())), 0.8),
}
JUEGOS = {
    'golpe1': (carne(0.25), 0.85), 'golpe2': (carne(0.4), 0.85), 'golpeFuerte': (suma((0, 1, carne(1)), (0, 0.35, platillo(0.3))), 0.95),
    'bloqueo': (suma((0, 0.8, cencerro(-5, 0.12)), (0, 0.6, caja(0.09)), (0, 0.4, tom(150, 0.1))), 0.7),
    'agarre': (suma((0, 0.7, scratch(0.14, ida(0.2, 0.7))), (0.12, 0.8, aplauso())), 0.8),
    'caida': (suma((0, 1, bombo(0.5, 40, 110, 0.16)), (0, 0.6, filtro(ruido(0.4), 'lowpass', 900) * cae(0.4, 0.07)), (0.13, 0.35, tom(75))), 0.95),
    'vinilo': (suma((0, 0.7, scratch(0.3, vaiven(0.15, 0.32, 2))), (0.1, 0.8, soplido(0.35, 700, 5200))), 0.8),
    'humo': (soplido(0.75, 2600, 420), 0.7),
    'trago': (suma(*[(k * 0.13, 0.9, seno(190 + 260 * T(0.09) / 0.09, 0.09) * np.sin(np.pi * T(0.09) / 0.09)) for k in range(3)]), 0.7),
    'eructo': (eructo(), 0.95),
    'choque': (suma((0, 0.7, pua(0.05, 1700)), (0, 0.5, hat(0.15, 0.04)), (0, 0.6, scratch(0.09, ida(0.6, 0.3)))), 0.7),
    'campana': (sala(sum(seno(523 * m, 0.9) * cae(0.9, 0.32 / m ** 0.5) / m ** 0.6 for m in (1, 2.01, 2.74, 3.76, 5.4)), 0.3, 0.6), 0.75),
    'arranca': (sala(suma((0, 0.9, hoover(0, 0.45, 5)), (0, 0.9, bombo()), (0, 0.35, platillo(0.6))), 0.3, 0.5), 0.9),
    'ko': (suma((0, 1, bombo(0.5, 42, 160, 0.16)), (0, 0.5, platillo(1)), (0.05, 0.9, freno(suma((0, 1, hoover(-5, 0.7)), (0.35, 0.8, stab(MENOR, 0.35, 0.2))), 1.1))), 0.95),
    'gana': (sala(suma(*[(a, 0.9, stab(n, l, l * 0.6)) for a, n, l in ((0, MENOR, 0.15), (0.17, MENOR, 0.15), (0.34, MAYOR, 0.15), (0.51, (-2, 2, 5, 10), 0.15), (0.68, (3, 7, 10, 15), 0.7))], *[(a, 0.8, bombo()) for a in (0, 0.34, 0.68)], *[(a, 0.6, aplauso()) for a in (0.17, 0.51)], (0.68, 0.4, platillo()), (0.68, 0.35, gente(1.4))), 0.35, 0.5), 0.95),
    'pierde': (freno(suma((0, 0.9, stab(MENOR, 0.4, 0.25)), (0.4, 0.9, stab((-2, 1, 5, 8), 0.4, 0.25)), (0.0, 0.7, bombo())), 1.5), 0.85),
    'patada': (suma((0, 0.9, tom(130, 0.14)), (0, 0.7, filtro(ruido(0.1), 'bandpass', [500, 2600]) * cae(0.1, 0.012))), 0.85),
    'cabezazo': (suma((0, 1, tom(210, 0.16)), (0, 0.6, seno(640, 0.09) * cae(0.09, 0.018)), (0, 0.4, pua())), 0.85),
    'pique': (suma((0, 1, tom(165, 0.1) * cae(int(0.1 * SR) / SR, 0.03)), (0, 0.3, pua(f=1500))), 0.6),
    'tiro': (suma((0, 0.8, scratch(0.22, vaiven(0.2, 0.4, 1.5))), (0.2, 0.9, soplido(0.4, 500, 6000)), (0.2, 0.9, bombo()), (0.2, 0.6, stab((0, 7, 12), 0.3, 0.12))), 0.9),
    'gol': (sala(suma((0, 0.9, stab(MAYOR, 0.13, 0.08)), (0.13, 0.9, stab(MAYOR, 0.13, 0.08)), (0.26, 1, stab((3, 7, 10, 15), 0.6, 0.28)), (0, 0.8, bombo()), (0.26, 0.9, bombo()), (0.26, 0.4, platillo()), (0.05, 0.9, gente(1.9))), 0.35, 0.5), 0.95),
    'silbato': (silbato(0.32), 0.55),
    'final': (suma((0, 1, silbato(0.2)), (0.28, 1, silbato(0.2)), (0.56, 1, silbato(0.6))), 0.55),
}

# La caja de ritmos del escritorio (una pista por sonido, en este orden).
RITMOS = {
    'bombo': (bombo(0.36, 46, 190, 0.12), 0.95), 'caja': (caja(), 0.75), 'palmas': (sala(aplauso(), 0.25, 0.6), 0.75), 'hat': (hat(), 0.4),
    'platillo': (hat(0.3, 0.09), 0.4), 'bajo': (bajo(-24), 0.8), 'acorde': (sala(stab(MENOR, 0.32, 0.1), 0.3, 0.5), 0.7), 'scratch': (scratch(0.22, vaiven(0.2, 0.22, 1.5)), 0.6),
}

def listo(x, pico):
    x = resample_poly(filtro(x, 'highpass', 30), 1, 2)
    fin = np.nonzero(np.abs(x) > np.abs(x).max() * 0.004)[0][-1] + 1
    x = x[:fin] * np.minimum(np.arange(fin)[::-1] / 90, 1)
    return x / np.abs(x).max() * pico

def escribe(ruta, x):
    with wave.open(str(ruta), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(OUT)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())

if __name__ == '__main__':
    (RAIZ / 'public/sonidos').mkdir(exist_ok=True)
    hueco, ts, demo = np.zeros(int(0.03 * OUT)), [], []
    for archivo, lista in (('menu', MENU), ('juegos', JUEGOS), ('ritmos', RITMOS)):
        fila, i, mapa = [], 0, []
        for n, (x, pico) in lista.items():
            y = listo(x, pico)
            mapa.append(f"    {n}: [{i / OUT:.4f}, {len(y) / OUT:.4f}],")
            fila += [y, hueco]; i += len(y) + len(hueco); demo += [y, np.zeros(int(0.45 * OUT))]
            print(f"{n:12s} {len(y) / OUT:.2f}s  rms {np.sqrt((y ** 2).mean()):.3f}")
        escribe(RAIZ / f'public/sonidos/{archivo}.wav', np.concatenate(fila))
        ts.append(f"  {archivo}: {{\n" + '\n'.join(mapa) + '\n  },')
    (RAIZ / 'src/style-kit/sonidos.ts').write_text("/** Lo escribe scripts/sonidos.py: no tocar a mano. Cada sonido: [dónde empieza, cuánto dura], en segundos. */\nexport const SONIDOS = {\n" + '\n'.join(ts) + "\n} as const;\n", encoding='utf8', newline='\n')
    if len(sys.argv) > 1:
        d = Path(sys.argv[1]); escribe(d / 'demo.wav', np.concatenate(demo))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(d / 'demo.wav'), '-b:a', '160k', str(d / 'demo.mp3')], check=True)
