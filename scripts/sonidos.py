"""Fabrica los sonidos del sitio (menús y juegos): python scripts/sonidos.py [carpeta-demo]

Todo sale de acá, sin muestras de nadie: batería, acordes de rave, púa, scratch y freno de bandeja,
afinados en la misma tonalidad (la menor). Deja public/sonidos/menu.mp3 y juegos.mp3 (todos los sonidos
en fila, en estéreo; necesita ffmpeg) y src/style-kit/sonidos.ts (dónde empieza y cuánto dura cada uno).
El MP3 corre todo unos milisegundos, y cada navegador distinto: por eso arranca con un chasquido (MARCA)
que el sitio busca para saber dónde quedó el cero.
Los de la caja de ritmos se hacen en scripts/kits.py. Con una carpeta como argumento deja además un demo.mp3 para escucharlos de corrido.
"""
import subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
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
    n = max(int(a * SR) + x.shape[-1] for a, _, x in partes)
    y = np.zeros((2, n) if any(x.ndim == 2 for *_, x in partes) else n)
    for a, v, x in partes:
        i = int(a * SR); y[..., i:i + x.shape[-1]] += v * x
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

def lados(a, b):
    """Dos sonidos parecidos, uno por oído: suena ancho."""
    n = max(len(a), len(b)); return np.stack([np.pad(a, (0, n - len(a))), np.pad(b, (0, n - len(b)))])
def pan(x, p): return np.stack([x * np.cos((p + 1) * np.pi / 4), x * np.sin((p + 1) * np.pi / 4)]) * 1.4
def aire(x, cola=0.25, v=0.25):
    """La sala en estéreo: el sonido al medio y un rebote distinto en cada oído."""
    x = x if x.ndim == 2 else np.stack([x, x]); y = []
    for c in x:
        ir = filtro(ruido(cola) * cae(cola, cola / 5, 0.004), 'bandpass', [250, 9000]); ir /= np.sqrt((ir ** 2).sum()); n = len(c) + len(ir)
        h = np.fft.irfft(np.fft.rfft(c, n) * np.fft.rfft(ir, n), n) * v; h[:len(c)] += c; y.append(h)
    return np.stack(y)
def chico(x, cuanto=0.5):
    """Para el parlante del celu, que no da graves: les suma armónicos, y el oído completa el resto."""
    g = filtro(x, 'lowpass', 220); pico = np.abs(g).max()
    if pico < 1e-6: return x
    return x + cuanto * pico * filtro(np.tanh(g / pico * 5) + 0.5 * np.abs(np.tanh(g / pico * 3)), 'bandpass', [330, 2200])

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
def ancho(notas, d=0.35, tau=0.1, brillo=7500): return lados(stab(notas, d, tau, brillo), stab(notas, d, tau, brillo))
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
    """Una piña: el bombo de abajo, el cachetazo del medio (es lo que se oye en el celu) y cuero."""
    d = 0.18 + 0.18 * peso; t = T(d)
    cachetazo = sucio(filtro(ruido(d), 'bandpass', [500, 3200]) * cae(d, 0.014 + 0.022 * peso, 0.0003), 2.5)
    crujido = filtro(ruido(d) * (rng.uniform(0, 1, len(t)) > 0.985) * 6, 'bandpass', [900, 5000]) * cae(d, 0.03 + 0.03 * peso)
    return sucio(suma((0, 0.8, bombo(d, 66 - 18 * peso, 210, 0.04 + 0.05 * peso)), (0, 1.0, cachetazo), (0, 0.6 * peso, crujido), (0.005, 0.5, aplauso(0.14)), (0, 0.7, seno(230 * np.exp(-t / 0.09) + 110, d) * cae(d, 0.035))), 1.5 + peso)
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

# --- Las cosas del escritorio ---
def clac(d=0.03, f=3000, tau=0.003): return filtro(ruido(d), 'bandpass', [f * 0.6, f * 1.6]) * cae(d, tau, 0.0002) + 0.4 * seno(f * 0.23, d) * cae(d, tau * 1.6, 0.0002)
def campanita(n, d=0.5, tau=0.12):
    """Un golpecito de vidrio (dos operadores)."""
    t = T(d); f = nota(n); return np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t / 0.05) * np.sin(2 * np.pi * f * 3.51 * t)) * cae(d, tau, 0.0008)
def servo(a, b, d):
    """Un motorcito de robot que va de un tono a otro y frena en seco."""
    t = T(d); f = a + (b - a) * np.minimum(t / (d * 0.8), 1) ** 0.8
    x = 0.6 * np.sign(seno(f, d)) + 0.5 * seno(f * 2.02, d) + 0.35 * filtro(ruido(d), 'bandpass', [1800, 4200]) * (0.5 + 0.5 * np.sign(seno(f / 7, d)))
    return filtro(x, 'bandpass', [280, 3800]) * np.minimum(t / 0.008, 1) * np.minimum((d - t) / 0.012, 1)
def cierre(d=0.3):
    """El cierre de una campera: dientitos cada vez más seguidos."""
    y = np.zeros(int((d + 0.05) * SR)); at = 0.0
    while at < d:
        x = clac(0.012, 2600 + 3600 * at / d, 0.0018); i = int(at * SR); y[i:i + len(x)] += x * (0.5 + 0.5 * at / d); at += 0.0105 - 0.006 * at / d
    return y
def fichin(notas, paso=0.055, d=0.3):
    return suma(*[(k * paso, 0.8, filtro(np.sign(seno(nota(n), paso if k < len(notas) - 1 else d)), 'lowpass', 6500) * (cae(paso, 0.2) if k < len(notas) - 1 else cae(d, 0.1))) for k, n in enumerate(notas)])
def pito(d=0.42):
    """El silbato del trencito: tres tubos y vapor."""
    t = T(d); x = sum(seno(nota(n) * (1 + 0.012 * np.minimum(t / 0.05, 1)), d) + 0.3 * seno(nota(n) * 2, d) for n in (15, 18, 22)) / 3
    return (x + 0.25 * filtro(ruido(d), 'bandpass', [1500, 6000])) * np.minimum(t / 0.03, 1) * np.minimum((d - t) / 0.07, 1)
def globito(f, d=0.07):
    """Una burbuja que revienta."""
    return seno(f * (1 + 1.6 * (T(d) / d) ** 2), d) * cae(d, 0.02, 0.002)
def arranque(x, d):
    """La bandeja que toma velocidad (el freno al revés)."""
    t = T(d); pos = np.where(t < d * 0.55, t ** 2 / (2 * d * 0.55), t - d * 0.275); return np.interp(pos * SR, np.arange(len(x)), x, right=0)
def tacho(d=0.14): return suma((0, 1, filtro(sum(seno(f, d) for f in (1430, 2210, 3170, 4480)), 'highpass', 900) * cae(d, 0.016, 0.0003)), (0, 0.6, clac(0.02, 3600)))
def campanazo(n, d=0.4):
    """La campana de un pinball viejo: el martillito y el metal."""
    return suma((0, 0.9, sum(seno(nota(n) * m, d) * cae(d, 0.13 / m ** 0.6, 0.0004) / m ** 0.7 for m in (1, 2.76, 5.4))), (0, 0.6, clac(0.02, 2600)))
def resorte(d=0.3):
    """El resorte que se estira: un tono que sube temblando."""
    t = T(d); f = 170 + 420 * (t / d) ** 1.5
    return filtro(sierra(f, d) * (0.6 + 0.4 * np.sign(seno(38, d))), 'bandpass', [300, 3000]) * np.minimum(t / 0.02, 1) * np.minimum((d - t) / 0.02, 1)
def nudillo(): return suma((0, 1, seno(300 * np.exp(-T(0.12) / 0.2), 0.12) * cae(0.12, 0.022, 0.0005)), (0, 0.8, clac(0.03, 1500, 0.005)), (0, 0.5, filtro(ruido(0.12), 'bandpass', [180, 900]) * cae(0.12, 0.018)))
# Navegar toca una progresión: cada "elegir" y cada ventana cae en el acorde que sigue (la menor, fa, do, sol).
VUELTA = (0, 3, 7, 12), (-4, 0, 3, 8), (-2, 3, 7, 10), (-5, -2, 2, 10)
def elige(ns): return aire(suma((0, 0.9, ancho(ns, 0.22, 0.05, 8500)), (0, 0.5, bombo(0.14, 72, 160, 0.03)), (0, 0.35, clac(0.02, 4200)), (0, 0.25, campanita(ns[-1] + 12, 0.25, 0.05))), 0.22, 0.4)
def abre(ns): return aire(suma((0, 0.7, scratch(0.09, ida(0.2, 0.48))), (0.085, 0.9, ancho(ns, 0.3, 0.085, 8000)), (0.085, 0.55, bombo(0.18, 60, 170, 0.05)), (0.085, 0.3, hat(0.08, 0.02))), 0.3, 0.4)
disparo = suma((0, 0.9, clac(0.03, 2300, 0.005)), (0.012, 0.5, filtro(ruido(0.05), 'bandpass', [1200, 5000]) * cae(0.05, 0.012)), (0.075, 1, clac(0.035, 1700, 0.006)), (0.08, 0.4, tom(180, 0.06)))

# nombre: (sonido, cuánto se oye en dB: -22 un roce, -17 un botón, -13 algo importante)
MENU = {
    'pua1': (suma((0, 1, clac(0.035, 2500, 0.004)), (0, 0.5, pua()), (0, 0.4, globito(700, 0.04))), -23),
    'pua2': (suma((0, 1, clac(0.035, 3000, 0.004)), (0, 0.5, pua(f=2900)), (0, 0.4, globito(790, 0.04))), -23),
    'pua3': (suma((0, 1, clac(0.035, 2100, 0.004)), (0, 0.5, pua(f=2050)), (0, 0.4, globito(620, 0.04))), -23),
    **{f'elegir{k + 1}': (elige(ns), -18) for k, ns in enumerate(VUELTA)},
    **{f'abrir{k + 1}': (abre(ns), -16.5) for k, ns in enumerate(VUELTA)},
    'volver': (aire(scratch(0.13, ida(0.62, 0.3)), 0.12, 0.3), -18),
    'cerrar': (aire(suma((0, 0.7, scratch(0.12, ida(0.7, 0.22))), (0.115, 0.7, tom(120, 0.14)), (0.115, 0.9, clac(0.04, 1500, 0.006))), 0.16, 0.35), -17),
    'bajar': (aire(suma((0, 1, soplido(0.18, 4200, 500)), (0.12, 0.5, globito(300, 0.06)[::-1])), 0.12, 0.3), -20),
    'subir': (aire(suma((0, 1, soplido(0.18, 500, 4200)), (0.12, 0.5, globito(420, 0.06))), 0.12, 0.3), -20),
    'error': (aire(suma((0, 1, cencerro()), (0, 0.5, tom(150, 0.2)), (0, 0.5, clac(0.03, 1900, 0.005))), 0.2, 0.35), -17),
    'entrar': (aire(suma((0, 0.7, scratch(0.24, vaiven(0.2, 0.3, 1.5))), (0.24, 1, ancho(MENOR, 0.16, 0.06)), (0.24, 0.8, bombo()), (0.42, 0.8, ancho(MAYOR, 0.14, 0.05)), (0.42, 0.6, caja()), (0.54, 1, ancho((3, 7, 10, 15), 0.7, 0.24, 9000)), (0.54, 0.9, bombo()), (0.54, 0.5, lados(platillo(1.0), platillo(1.0)))), 0.5, 0.4), -13),
    'prender': (aire(suma((0, 0.5, lados(fritura(1.7), fritura(1.7))), (0, 0.6, bombo(0.2, 60, 80, 0.05)), *[(0.25 + k * 0.15, 0.6, pan(campanita(n, 0.9, 0.25), p)) for k, (n, p) in enumerate(((12, -0.6), (7, 0.6), (15, -0.3)))], (0.7, 0.8, campanita(19, 1.2, 0.35)), (0.7, 0.7, ancho((-4, 0, 3, 7, 12), 1.1, 0.45, 5200)), (0.7, 0.6, bombo())), 0.7, 0.5), -14),
    'apagar': (aire(suma((0, 1, freno(suma(*[(k * 0.17, 0.8, bombo(0.17)) for k in range(0, 6, 2)], *[(k * 0.17, 0.35, hat()) for k in range(1, 6, 2)], *[(k * 0.17, 0.7, stab(MENOR, 0.17, 0.09, 8000)) for k in range(6)]), 1.2)), (1.12, 0.6, clac(0.04, 1500, 0.006))), 0.2, 0.25), -14),
    'alzar': (grito(260, 620, 0.2), -18), 'volar': (aire(grito(560, 240, 0.55), 0.3, 0.3), -17),
    'aterriza': (suma((0, 1, tom(120, 0.2)), (0, 0.8, clac(0.05, 900, 0.01)), (0, 0.4, caja(0.08))), -18),
    'spray': (lados(*[filtro(ruido(0.13), 'bandpass', [2400, 9500]) * np.sin(np.pi * T(0.13) / 0.13) for _ in 'ab']), -24),
    'foto': (aire(disparo, 0.15, 0.3), -17),
    'mensaje': (aire(suma((0, 0.8, campanita(15, 0.3, 0.08)), (0.09, 1, campanita(22, 0.5, 0.14))), 0.3, 0.4), -18),
    'robot': (aire(suma((0, 0.9, servo(330, 620, 0.16)), (0.16, 0.8, clac(0.03, 1700)), (0.24, 0.9, servo(620, 210, 0.2)), (0.44, 1, clac(0.03, 1300)), (0.5, 0.6, servo(240, 180, 0.07)), (0.6, 0.45, servo(210, 170, 0.06))), 0.2, 0.3), -17),
    # Cada programa abre con lo suyo.
    'abreSets': (aire(suma((0, 0.8, clac(0.05, 900, 0.01)), (0, 0.6, tom(110, 0.12)), (0.04, 0.8, lados(fritura(0.8, 90), fritura(0.8, 90))), (0.16, 0.9, arranque(stab((0, 3, 7, 10), 0.8, 0.5, 8000), 0.6))), 0.3, 0.35), -16),
    'abreFotos': (aire(suma((0, 1, disparo), (0.16, 0.45, filtro(ruido(0.3), 'bandpass', [900, 3800]) * (0.5 + 0.5 * np.sign(seno(46, 0.3))) * np.minimum((0.3 - T(0.3)) / 0.1, 1))), 0.2, 0.3), -17),
    'abreCrear': (aire(suma((0, 0.9, cierre()), (0.31, 0.8, ancho(VUELTA[2], 0.2, 0.06))), 0.2, 0.35), -17),
    'abreRaros': (aire(suma(*[(a, 0.7, pan(grito(f, g, 0.16), p)) for a, f, g, p in ((0, 240, 330, -0.7), (0.07, 420, 520, 0.7), (0.13, 310, 250, 0), (0.2, 520, 680, -0.4))], (0, 0.5, bombo(0.2, 64, 150, 0.05))), 0.35, 0.4), -17),
    'abreChat': (aire(suma((0, 0.9, campanita(10, 0.3, 0.08)), (0.1, 0.9, campanita(7, 0.3, 0.08)), (0.2, 1, campanita(15, 0.6, 0.16))), 0.35, 0.4), -17),
    'abreJuegos': (aire(fichin((12, 15, 19, 24, 27)), 0.2, 0.3), -18),
    'abreRitmos': (aire(suma(*[(k * 0.0815, v, x) for k, v, x in ((0, 1, bombo(0.2, 56)), (1, 0.4, hat()), (2, 0.8, caja()), (3, 0.9, bombo(0.2, 56)), (4, 0.8, aplauso()), (4.5, 0.5, caja()), (5, 0.7, caja()))]), 0.2, 0.3), -15),
    'abreInfo': (aire(suma((0, 0.8, scratch(0.2, vaiven(0.2, 0.3, 1.5))), (0.2, 0.9, grito(300, 420, 0.16)), (0.2, 0.7, ancho(VUELTA[0], 0.3, 0.1))), 0.3, 0.4), -16.5),
    'abrePaint': (aire(suma(*[(a, 0.8, pan(tacho(), p)) for a, p in ((0, -0.5), (0.07, 0.5), (0.15, -0.5), (0.22, 0.5))], (0.33, 0.6, filtro(ruido(0.3), 'bandpass', [2400, 9500]) * np.sin(np.pi * T(0.3) / 0.3))), 0.15, 0.25), -18),
    'abreRecords': (aire(suma((0, 0.8, ancho(VUELTA[1], 0.12, 0.06)), (0.12, 0.8, ancho(VUELTA[3], 0.12, 0.06)), (0.24, 1, ancho((0, 4, 7, 12), 0.6, 0.2, 9000)), (0.24, 0.5, platillo(0.7)), (0.24, 0.7, campanita(24, 0.6, 0.2))), 0.4, 0.4), -15.5),
    'abrePatova': (aire(suma((0, 1, nudillo()), (0.15, 1, nudillo()), (0.3, 1, nudillo()), (0.46, 0.5, servo(140, 90, 0.16))), 0.35, 0.45), -15),
    'abreTrencito': (aire(suma((0, 0.9, pito(0.16)), (0.2, 1, pito(0.42)), *[(0.1 + k * 0.13, 0.5, filtro(ruido(0.1), 'bandpass', [400, 2600]) * cae(0.1, 0.03, 0.008)) for k in range(4)]), 0.4, 0.4), -17),
    'abrePinball': (aire(suma((0, 0.8, resorte(0.3)), (0.3, 0.9, campanazo(12)), (0.4, 0.9, campanazo(19)), (0.5, 1, campanazo(24))), 0.3, 0.4), -17),
    'abreBuscararos': (aire(suma(*[(k * 0.06, 0.8, pan(globito(f), p)) for k, (f, p) in enumerate(((520, -0.6), (660, 0.5), (590, -0.2), (880, 0.6), (1180, 0)))]), 0.3, 0.45), -18),
}
JUEGOS = {
    'golpe1': (carne(0.25), -12), 'golpe2': (carne(0.45), -12), 'golpeFuerte': (aire(suma((0, 1, carne(1)), (0, 0.35, platillo(0.35))), 0.25, 0.25), -10),
    'bloqueo': (aire(suma((0, 0.9, cencerro(-5, 0.14)), (0, 0.8, caja(0.1)), (0, 0.6, clac(0.04, 1500, 0.007))), 0.15, 0.3), -14),
    'agarre': (suma((0, 0.6, scratch(0.14, ida(0.2, 0.7))), (0, 0.5, cierre(0.1)), (0.12, 0.9, aplauso())), -14),
    'caida': (aire(suma((0, 0.9, bombo(0.5, 46, 160, 0.14)), (0, 1, filtro(ruido(0.4), 'bandpass', [160, 2200]) * cae(0.4, 0.05)), (0.0, 0.5, clac(0.05, 1100, 0.01)), (0.14, 0.5, tom(105)), (0.14, 0.4, filtro(ruido(0.12), 'bandpass', [300, 2600]) * cae(0.12, 0.02))), 0.3, 0.3), -11),
    'vinilo': (suma((0, 0.7, scratch(0.3, vaiven(0.15, 0.32, 2))), (0.1, 0.8, soplido(0.35, 700, 7000))), -15),
    'humo': (lados(soplido(0.75, 5200, 420), soplido(0.75, 5200, 420)), -16),
    'trago': (suma(*[(k * 0.14, 0.9, suma((0, 1, globito(230 + 30 * k, 0.1)), (0, 0.5, globito(520 + 60 * k, 0.05)), (0.03, 0.25, filtro(ruido(0.06), 'bandpass', [500, 1800]) * cae(0.06, 0.015)))) for k in range(3)]), -14),
    'eructo': (aire(eructo(), 0.3, 0.3), -13),
    'choque': (suma((0, 0.8, clac(0.05, 1900, 0.008)), (0, 0.5, hat(0.15, 0.04)), (0, 0.6, scratch(0.09, ida(0.6, 0.3)))), -14),
    'campana': (aire(sum(seno(523 * m, 1.1) * cae(1.1, 0.36 / m ** 0.5, 0.0004) / m ** 0.55 for m in (1, 2.01, 2.74, 3.76, 5.4, 6.7)) + 0.5 * np.pad(clac(0.04, 3200), (0, int(1.1 * SR) - int(0.04 * SR))), 0.4, 0.35), -14),
    'arranca': (aire(suma((0, 0.8, lados(hoover(0, 0.5, 5), hoover(0.07, 0.5, 5))), (0, 0.9, bombo()), (0, 0.5, lados(platillo(0.8), platillo(0.8)))), 0.35, 0.35), -12),
    'ko': (aire(suma((0, 1, bombo(0.5, 46, 200, 0.16)), (0, 0.8, carne(1)), (0, 0.5, platillo(1)), (0.05, 0.9, freno(suma((0, 1, hoover(-5, 0.7)), (0.35, 0.8, stab(MENOR, 0.35, 0.2, 8000))), 1.1))), 0.4, 0.3), -11),
    'gana': (aire(suma(*[(a, 0.9, ancho(n, l, l * 0.6, 9000)) for a, n, l in ((0, MENOR, 0.15), (0.17, MENOR, 0.15), (0.34, MAYOR, 0.15), (0.51, (-2, 2, 5, 10), 0.15), (0.68, (3, 7, 10, 15), 0.8))], *[(a, 0.8, bombo()) for a in (0, 0.34, 0.68)], *[(a, 0.7, aplauso()) for a in (0.17, 0.51)], (0.68, 0.5, lados(platillo(), platillo())), (0.68, 0.45, lados(gente(1.6), gente(1.6)))), 0.5, 0.35), -12),
    'pierde': (aire(freno(suma((0, 0.9, stab(MENOR, 0.4, 0.25, 7500)), (0.4, 0.9, stab((-2, 1, 5, 8), 0.4, 0.25, 7500)), (0.0, 0.7, bombo()), (0.4, 0.6, caja())), 1.5), 0.4, 0.3), -13),
    'patada': (suma((0, 0.8, tom(150, 0.14)), (0, 1, filtro(ruido(0.12), 'bandpass', [600, 4200]) * cae(0.12, 0.012, 0.0003)), (0, 0.5, clac(0.03, 1300, 0.006))), -13),
    'cabezazo': (suma((0, 0.9, tom(230, 0.16)), (0, 0.8, seno(760, 0.1) * cae(0.1, 0.02, 0.0004)), (0, 0.8, clac(0.04, 1600, 0.006))), -13),
    'pique': (suma((0, 1, seno(310 * (1 + 0.5 * np.exp(-T(0.12) / 0.008)), 0.12) * cae(0.12, 0.026, 0.0004)), (0, 0.6, filtro(ruido(0.05), 'bandpass', [700, 3000]) * cae(0.05, 0.006))), -17),
    'tiro': (aire(suma((0, 0.7, scratch(0.22, vaiven(0.2, 0.4, 1.5))), (0.2, 0.9, soplido(0.45, 500, 8000)), (0.2, 0.9, bombo()), (0.2, 0.7, ancho((0, 7, 12), 0.35, 0.14, 9000))), 0.3, 0.35), -12),
    'gol': (aire(suma((0, 0.9, ancho(MAYOR, 0.13, 0.08, 9000)), (0.13, 0.9, ancho(MAYOR, 0.13, 0.08, 9000)), (0.26, 1, ancho((3, 7, 10, 15), 0.7, 0.3, 9000)), (0, 0.8, bombo()), (0.26, 0.9, bombo()), (0.26, 0.5, lados(platillo(), platillo())), (0.05, 1.0, lados(gente(2.1), gente(2.1)))), 0.5, 0.35), -11),
    'silbato': (aire(silbato(0.32), 0.25, 0.25), -17),
    'final': (aire(suma((0, 1, silbato(0.2)), (0.28, 1, silbato(0.2)), (0.56, 1, silbato(0.6))), 0.3, 0.25), -17),
    # Los de ventana.
    'pasa': (aire(suma((0, 0.8, clac(0.05, 1200, 0.01)), (0.03, 0.8, filtro(stab((0, 3, 7, 10), 0.3, 0.2), 'lowpass', 1500) * np.hanning(int(0.3 * SR))), (0.03, 0.8, bombo(0.22, 58, 160, 0.06)), (0.08, 0.6, fichin((12, 19), 0.05, 0.12))), 0.25, 0.35), -16),
    'afuera': (aire(suma((0, 1, carne(0.3)), (0.03, 0.8, grito(620, 260, 0.38)), (0.03, 0.4, soplido(0.3, 800, 4000))), 0.25, 0.3), -15),
    'regla': (aire(suma((0, 0.8, filtro(ruido(0.12), 'bandpass', [2000, 7000]) * np.sin(np.pi * T(0.12) / 0.12)), (0.13, 1, nudillo()), (0.13, 0.7, clac(0.05, 1300, 0.01)), (0.2, 0.6, campanita(19, 0.4, 0.1))), 0.25, 0.3), -15),
    'revela': (suma((0, 1, globito(560, 0.06)), (0, 0.6, clac(0.02, 2600))), -20),
    'oleada': (aire(suma(*[(k * 0.028, 0.8, pan(globito(480 + 70 * k, 0.05), (-0.6, 0.6)[k % 2])) for k in range(9)]), 0.2, 0.35), -18),
    'bandera': (suma((0, 1, clac(0.04, 1700, 0.007)), (0, 0.6, tom(260, 0.08)), (0.03, 0.5, filtro(ruido(0.09), 'bandpass', [1500, 6000]) * np.sin(np.pi * T(0.09) / 0.09))), -18),
    'boom': (aire(suma((0, 1, bombo(0.6, 44, 260, 0.2)), (0, 1, sucio(filtro(ruido(0.9), 'lowpass', 3200) * cae(0.9, 0.16), 2.5)), (0, 0.6, clac(0.05, 1500, 0.012)), (0.28, 0.8, lados(gente(1.1), gente(1.1)))), 0.5, 0.35), -11),
    'sube': (aire(suma((0, 0.9, fichin((12, 19), 0.045, 0.16)), (0, 0.6, grito(420, 640, 0.13))), 0.18, 0.3), -17),
    # El pinball.
    'paleta': (suma((0, 1, clac(0.04, 1500, 0.006)), (0, 0.7, tom(190, 0.07)), (0.012, 0.5, clac(0.02, 2900))), -19),
    'tarima': (aire(suma((0, 0.8, campanazo(12, 0.3)), (0, 0.8, tom(170, 0.1)), (0, 0.4, stab((0, 7, 12), 0.12, 0.05))), 0.15, 0.3), -16),
    'honda': (suma((0, 1, clac(0.05, 1900, 0.01)), (0, 0.8, tom(240, 0.1)), (0, 0.5, scratch(0.08, ida(0.2, 0.6)))), -16),
    'letra': (aire(suma((0, 0.9, campanita(12, 0.3, 0.09)), (0, 0.4, clac(0.02, 3600))), 0.15, 0.3), -17),
    'lanza': (aire(suma((0, 1, tom(140, 0.12)), (0, 0.9, clac(0.05, 1300, 0.01)), (0.01, 0.8, soplido(0.4, 600, 6000))), 0.15, 0.3), -16),
    'multibola': (aire(suma(*[(k * 0.07, 0.8, pan(campanazo(n, 0.5), (-0.6, 0.6)[k % 2])) for k, n in enumerate((12, 15, 19, 24, 27, 31))], (0.42, 1, ancho((0, 3, 7, 12), 0.6, 0.25, 9000)), (0.42, 0.9, bombo()), (0.42, 0.7, lados(gente(1.2), gente(1.2)))), 0.4, 0.35), -13),
    'jefeDuele': (aire(suma((0, 1, carne(0.8)), (0.02, 1, grito(480, 230, 0.3)), (0, 0.5, campanazo(7, 0.25))), 0.2, 0.3), -13),
    'jefeCae': (aire(suma((0, 0.9, grito(620, 110, 0.9)), (0.85, 1, bombo(0.6, 42, 220, 0.2)), (0.85, 1, carne(1)), (0.95, 0.8, tacho()), (1.1, 0.6, tacho()), (1.2, 0.4, tacho())), 0.45, 0.35), -11),
    'jefeHabla': (aire(suma(*[(k * 0.1, 0.9, grito(f, g, 0.1)) for k, (f, g) in enumerate(((230, 290), (300, 210), (250, 260), (340, 180)))]), 0.12, 0.25), -17),
    'ataque': (aire(suma((0, 0.9, soplido(0.4, 5200, 260)), (0, 1, bombo(0.5, 40, 200, 0.18)), (0, 0.8, caja())), 0.35, 0.35), -13),
    'rampa': (aire(suma(*[(k * 0.06, 0.7, pan(campanita(n, 0.35, 0.1), -0.8 + k * 0.23)) for k, n in enumerate((0, 3, 7, 10, 12, 15, 19, 24))], (0, 0.5, soplido(0.55, 500, 7000))), 0.35, 0.4), -15),
    'macetazo': (suma((0, 1, clac(0.05, 1500, 0.012)), *[(k * 0.028, 0.6, tacho(0.09)) for k in range(5)], (0, 0.7, filtro(ruido(0.2), 'bandpass', [900, 5200]) * cae(0.2, 0.04))), -15),
    'drop': (aire(suma((0, 1, bombo(0.5, 44, 220, 0.18)), (0, 0.9, ancho(MENOR, 0.9, 0.5, 9500)), (0, 0.8, lados(hoover(0, 0.9, 5), hoover(0.07, 0.9, 5))), (0, 0.6, lados(platillo(1.4), platillo(1.4))), (0.1, 1, lados(gente(2.0), gente(2.0)))), 0.5, 0.35), -10.5),
    'parlante': (suma((0, 1, tom(130, 0.18)), (0, 0.8, nudillo()), (0, 0.4, clac(0.04, 900, 0.01))), -17),
}

MARCA = 0.12  # antes del primer sonido: el chasquido en el cero y silencio
def oido(x):
    """Qué tan fuerte se oye (dB) en el peor caso, el parlante del celu: el pedazo de 50 ms más fuerte, sin los graves."""
    y = filtro(np.atleast_2d(x), 'highpass', 250) ** 2; k = int(0.05 * SR)
    return 10 * np.log10(max(np.convolve(y.mean(0), np.ones(k) / k).max(), 1e-12))
def listo(x, db):
    x = np.stack([x, x]) if x.ndim == 1 else x
    x = filtro(chico(x), 'highpass', 35)
    x = x[:, :np.nonzero(np.abs(x).max(0) > np.abs(x).max() * 0.003)[0][-1] + 1]
    x = x * np.minimum(np.arange(x.shape[1])[::-1] / 300, 1)
    x = x * 10 ** ((db - oido(x)) / 20); pico = np.abs(x).max()
    # Lo que se pasa del tope se aplasta en vez de recortarse.
    return x if pico <= 0.92 else 0.92 * np.tanh(x / 0.92)

def escribe(ruta, x):
    with wave.open(str(ruta), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())
def mp3(ruta, x, k='112k'):
    with tempfile.TemporaryDirectory() as d:
        escribe(Path(d) / 'x.wav', x)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(Path(d) / 'x.wav'), '-map_metadata', '-1', '-b:a', k, str(ruta)], check=True)

if __name__ == '__main__':
    (RAIZ / 'public/sonidos').mkdir(exist_ok=True)
    marca = np.zeros((2, int(MARCA * SR))); marca[:, :110] = 0.95 * np.sign(np.sin(2 * np.pi * 1000 * np.arange(110) / SR + 0.01))
    hueco, ts, demo = np.zeros((2, int(0.05 * SR))), [], []
    for archivo, lista in (('menu', MENU), ('juegos', JUEGOS)):
        fila, i, mapa = [marca], marca.shape[1], []
        for n, (x, db) in lista.items():
            y = listo(x, db); largo = y.shape[1]
            mapa.append(f"    {n}: [{i / SR:.4f}, {largo / SR:.4f}],")
            fila += [y, hueco]; i += largo + hueco.shape[1]; demo += [y, np.zeros((2, int(0.45 * SR)))]
            print(f"{n:14s} {largo / SR:.2f}s  pico {np.abs(y).max():.2f}  se oye {oido(y):.1f} dB")
        mp3(RAIZ / f'public/sonidos/{archivo}.mp3', np.concatenate(fila, 1))
        ts.append(f"  {archivo}: {{\n" + '\n'.join(mapa) + '\n  },')
    (RAIZ / 'src/style-kit/sonidos.ts').write_text("/** Lo escribe scripts/sonidos.py: no tocar a mano. Cada sonido: [dónde empieza, cuánto dura], en segundos desde el chasquido del principio. */\nexport const SONIDOS = {\n" + '\n'.join(ts) + "\n} as const;\n", encoding='utf8', newline='\n')
    if len(sys.argv) > 1: mp3(Path(sys.argv[1]) / 'demo.mp3', np.concatenate(demo, 1), '192k')
