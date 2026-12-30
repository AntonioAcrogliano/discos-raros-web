"""Los kits de la caja de ritmos, uno por género: python scripts/kits.py [carpeta-demo]

Todo sintetizado acá, sin muestras de nadie. Deja public/sonidos/kit-<nombre>.wav (los 8 sonidos en
fila, a 44,1 kHz: los platillos necesitan el agudo) y src/escritorio/kits.ts (dónde está cada sonido y
el ritmo de arranque). Con una carpeta deja además demo-ritmos.mp3: cuatro compases de cada uno.
"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, lfilter, sosfilt
from sonidos import RAIZ, SR, T, aplauso, cae, chico, filtro, grito, hoover, nota, sala, scratch, seno, sierra, soplido, sucio, suma, vaiven
import sonidos

rng = sonidos.rng = np.random.default_rng(303)
ruido = lambda d: rng.uniform(-1, 1, int(d * SR))

# --- Herramientas ---
def lp(x, fc, q=0.8):
    """Pasabajos con resonancia y el corte en movimiento (de a pedacitos de 32 muestras)."""
    y, zi = np.empty(len(x)), np.zeros(2)
    fc = np.broadcast_to(fc, len(x))
    for i in range(0, len(x), 32):
        w = 2 * np.pi * min(fc[i], SR * 0.45) / SR; al, c = np.sin(w) / (2 * q), np.cos(w)
        b = np.array([(1 - c) / 2, 1 - c, (1 - c) / 2]) / (1 + al); a = np.array([1, -2 * c / (1 + al), (1 - al) / (1 + al)])
        y[i:i + 32], zi = lfilter(b, a, x[i:i + 32], zi=zi)
    return y
def bp(x, a, b, orden=2): return filtro(x, 'bandpass', [a, b], orden)
def hp(x, f, orden=2): return filtro(x, 'highpass', f, orden)
def sale(x, f=0.01):
    n = int(f * SR); y = x.copy(); y[-n:] *= np.linspace(1, 0, n); return y
def cuadrada(f, d, pw=0.5): return np.where((np.cumsum(np.broadcast_to(f, int(d * SR))) / SR) % 1 < pw, 1.0, -1.0)
def bombo(d, f, caida, t1, t2=0.0, a2=0, tau=0.15, clic=0.3, drive=1.5, cuerpo=0.0):
    """Tono que cae en dos tiempos (el golpe y el cuerpo), con su clic y su saturación."""
    t = T(d); fr = f + caida * np.exp(-t / t1) + (a2 * np.exp(-t / t2) if t2 else 0)
    x = np.sin(2 * np.pi * np.cumsum(fr) / SR)
    env = np.exp(-np.maximum(t - cuerpo, 0) / tau)
    y = x * env + clic * hp(ruido(d), 3000) * cae(d, 0.0025, 0.0002) + clic * 0.6 * bp(ruido(d), 900, 2800) * cae(d, 0.005, 0.0002)
    return sale(sucio(y, drive), 0.03)
def metal(d, base=1.0, fs=(205.3, 304.4, 369.6, 522.7, 540.0, 800.0)):
    """Los seis osciladores de los platillos de caja de ritmos."""
    return sum(np.sign(seno(f * base * 4.1, d)) for f in fs) / 6
def hat(d, tau, base=1.0, corte=7000, aire=0.5):
    return hp(metal(d, base) + aire * ruido(d), corte, 3) * cae(d, tau, 0.0004)
def open_(d=0.32, tau=0.12, **k): return sale(hat(d, tau, **k), 0.05)
def snare(d, f, tono=0.6, tau=0.09, brillo=9000, chasquido=0.5, tau_t=0.05):
    t = T(d); fr = f * (1 + 0.9 * np.exp(-t / 0.006))
    c = seno(fr, d) + 0.5 * seno(fr * 1.79, d)
    return tono * c * cae(d, tau_t, 0.0005) + bp(ruido(d), 1500, brillo) * cae(d, tau, 0.0005) + chasquido * hp(ruido(d), 4500) * cae(d, 0.008, 0.0002)
def clap(d=0.3, a=1000, b=5200, tau=0.07, v=0.5): return sala(bp(aplauso(d)[:int(d * SR)], a, b, 1) + 0.2 * hp(ruido(d), 5000) * cae(d, tau * .4), 0.3, v)
def super_(n, d, voces=5, abre=14, onda=sierra):
    return sum(onda(nota(n) * 2 ** (c / 1200), d, rng.random()) for c in np.linspace(-abre, abre, voces)) / voces ** 0.6
def acorde(ns, d, **k): return sum(super_(n, d, **k) for n in ns) / len(ns) ** 0.7
def eco(x, seg, vueltas=3, k=0.42, f=2600):
    y, z = [(0, 1.0, x)], x
    for i in range(1, vueltas + 1): z = lp(z, f / i ** 0.5, 0.7); y.append((seg * i, k ** i, z))
    return suma(*y)
def ap(x, d): return x[:int(d * SR)]

MENOR7, MENOR9 = (0, 3, 7, 10), (0, 3, 7, 10, 14)

# --- Techno: el galpón ---
def techno():
    k = bombo(0.46, 47, 230, 0.011, 0.045, 60, 0.15, 0.28, 2.6, 0.05)
    t = T(0.19); rum = sucio(seno(55 + 6 * np.exp(-t / 0.02), 0.19) + 0.5 * seno(110, 0.19) + 0.5 * lp(ruido(0.19), 420), 3.0) * np.minimum(t / 0.02, 1) * np.minimum((0.19 - t) / 0.07, 1)
    d = 0.42; st = acorde((0, 3, 7, 10), d, voces=4, abre=9); st = lp(st, 350 + 2600 * np.exp(-T(d) / 0.07), 2.2) * cae(d, 0.13, 0.002)
    rim = (seno(1720, 0.06) + seno(1130, 0.06)) * cae(0.06, 0.009, 0.0002) + 0.5 * bp(ruido(0.06), 1200, 5000) * cae(0.06, 0.004)
    return [k, sala(rim, 0.2, 0.55), clap(0.28, 900, 4800, 0.06, 0.45), hat(0.06, 0.014, 1.0, 7800), open_(0.3, 0.11), rum, sale(sala(sucio(st, 1.8), 0.6, 0.55), 0.1),
            sale(eco(bp(seno(420 + 900 * np.exp(-T(0.12) / 0.02), 0.12) * cae(0.12, 0.03) * (1 + ruido(0.12) * 0.5), 300, 5000), 0.11, 3, 0.5), 0.05)]
# --- House: Chicago ---
def house():
    k = bombo(0.36, 50, 150, 0.02, 0.0, 0, 0.12, 0.6, 2.3, 0.03)
    d = 0.3; b = sum(v * seno(nota(-24) * m, d) for m, v in ((1, 1), (2, 0.55), (3, 0.28), (4, 0.1))) * np.minimum(T(d) / 0.004, 1) * np.exp(-T(d) / 0.22); b = sale(sucio(b + 0.25 * bp(ruido(d), 600, 1800) * cae(d, 0.004), 2.4), 0.03)
    d = 0.5; p = 0
    for n in (-12, 0, 3, 7, 10):
        f = nota(n); p = p + sum(seno(f * m * (1 + 0.0004 * m * m), d) * cae(d, 0.3 / m ** 0.8, 0.001) / m ** 0.9 for m in range(1, 9))
    p = p / 5 + 0.15 * bp(ruido(d), 1500, 5000) * cae(d, 0.004); p = sucio(p + 0.35 * hp(p, 1800), 1.6)
    return [k, snare(0.18, 210, 0.7, 0.05, 8000), clap(0.3, 950, 6000, 0.07, 0.5), hat(0.07, 0.02, 1.1, 8500, 0.9), open_(0.34, 0.13, base=0.95, corte=6500), b, sale(sala(p, 0.35, 0.65), 0.06),
            sale(sala(grito(330, 392, 0.24), 0.45, 0.6), 0.08)]
# --- UKG: la vereda de Londres ---
def ukg():
    k = bombo(0.24, 54, 190, 0.012, 0.0, 0, 0.075, 0.4, 1.8, 0.02)
    c = snare(0.17, 260, 0.8, 0.045, 10000, 0.7, 0.03) + 0.5 * ap(aplauso(0.17), 0.17)
    d = 0.34; t = T(d); f = nota(-24) * 2 ** (np.where(t < 0.05, 5 * (1 - t / 0.05), 0) / 12)
    b = sale(sucio(lp(cuadrada(f, d, 0.5) * 0.7 + seno(f, d), 240 + 1500 * np.exp(-t / 0.045), 2.4) * np.exp(-t / 0.25), 1.9), 0.03)
    d = 0.3; o = sum(sum(v * seno(nota(n) * m, d) for m, v in ((1, 1), (2, 0.7), (3, 0.35), (4, 0.3), (6, 0.12))) for n in MENOR9) / 5 * cae(d, 0.11, 0.003) + 0.05 * hp(ruido(d), 3000) * cae(d, 0.004)
    v = suma((0, 1, ap(grito(440, 523, 0.13), 0.13)), (0.13, 0.8, ap(grito(587, 440, 0.12), 0.12)))
    return [k, sala(c, 0.16, 0.7), sala(snare(0.12, 420, 1.0, 0.02, 9000, 0.9, 0.014), 0.14, 0.7), hat(0.045, 0.011, 1.2, 9000, 0.8), open_(0.2, 0.07, base=1.1), b, sale(sala(sucio(o, 1.7), 0.28, 0.6), 0.05), sale(eco(v, 0.17, 2, 0.4), 0.05)]
# --- DnB ---
def dnb():
    k = bombo(0.22, 58, 260, 0.009, 0.03, 50, 0.07, 0.55, 2.2, 0.02)
    c = sucio(snare(0.26, 196, 1.0, 0.075, 11000, 0.9, 0.06) + 0.35 * bp(ruido(0.26), 350, 900) * cae(0.26, 0.04), 1.7)
    d = 0.42; t = T(d); r = sum(sierra(nota(-24) * m, d, p) for m, p in ((1, 0), (1.011, 0.3), (0.989, 0.7), (2.004, 0.5)))
    r = lp(r, 260 + 520 * (0.5 - 0.5 * np.cos(2 * np.pi * 3.2 * t)), 1.6); r = sale(sucio(r + 0.9 * seno(nota(-24), d), 1.5) * np.minimum(t / 0.006, 1), 0.06)
    d = 1.25; t = T(d); p = acorde((-12, 0, 7, 14, 15), d, voces=5, abre=16); p = lp(p, 500 + 1500 * np.sin(np.pi * t / d), 0.9) * np.minimum(t / 0.12, 1) * np.minimum((d - t) / 0.6, 1)
    return [k, sala(c, 0.18, 0.8), sala(snare(0.09, 230, 0.6, 0.022, 7000, 0.5, 0.02), 0.12, 0.8), hat(0.06, 0.016, 0.85, 6500, 1.1), sale(hat(0.55, 0.2, 0.9, 5200, 0.7), 0.15), r, sale(sala(p, 0.6, 0.6), 0.2),
            sale(eco(lp(cuadrada(620 + 260 * np.sign(np.sin(2 * np.pi * 9 * T(0.34))), 0.34), 2400, 1.5) * np.minimum((0.34 - T(0.34)) / 0.1, 1), 0.172, 2, 0.4), 0.08)]
# --- Psytrance ---
def psy():
    k = bombo(0.25, 49, 900, 0.0045, 0.028, 150, 0.085, 0.35, 1.7, 0.02)
    d = 0.115; t = T(d); b = lp(sierra(nota(-24), d) + 0.4 * cuadrada(nota(-24), d), 170 + 2600 * np.exp(-t / 0.016), 2.0) * np.minimum(t / 0.0015, 1) * np.exp(-t / 0.1); b = sale(sucio(b, 1.6), 0.018)
    d = 0.24; t = T(d); q = lp(sierra(nota(0) * 2 ** (-np.exp(-t / 0.012) / 3), d), 300 + 3800 * np.exp(-t / 0.055), 9) * cae(d, 0.1, 0.002)
    z = seno(3200 * np.exp(-T(0.42) / 0.09) + 180 + 90 * np.sin(2 * np.pi * 31 * T(0.42)), 0.42) * cae(0.42, 0.15, 0.003)
    return [k, sala(snare(0.15, 240, 0.5, 0.04, 11000, 0.8), 0.15, 0.7), clap(0.24, 1300, 7000, 0.05, 0.5), hat(0.04, 0.01, 1.3, 9500, 0.8), open_(0.17, 0.055, base=1.2, corte=8500), b, sale(eco(sucio(q, 1.8), 0.155, 2, 0.35, 5000), 0.05), sale(eco(z, 0.155, 2, 0.4, 6000), 0.06)]
# --- Hardcore ---
def hardcore():
    x = bombo(0.34, 56, 340, 0.013, 0.05, 90, 0.17, 0.3, 1.2, 0.06)
    k = sale(lp(np.clip(sucio(hp(x, 45) * 3.2, 3.5) + 0.25 * bp(sucio(x * 6, 4), 900, 3200), -0.92, 0.92), 6500, 0.7) * np.exp(-T(0.34) / 0.3), 0.05)
    h = lp(hoover(-12, 0.32), 5200, 0.8); s = acorde((-12, 0, 3, 7, 12), 0.4, voces=5, abre=18); s = lp(s, 700 + 6500 * np.exp(-T(0.4) / 0.09), 1.1) * cae(0.4, 0.15, 0.002)
    return [k, sala(snare(0.2, 200, 0.8, 0.07, 10000, 0.8), 0.18, 0.6), clap(0.26, 1000, 6500, 0.06, 0.5), hat(0.05, 0.012, 1.1, 8000), open_(0.24, 0.09, corte=6500, aire=0.8), sale(sucio(h, 1.4), 0.03), sale(sala(sucio(s, 2.2), 0.35, 0.6), 0.08), scratch(0.24, vaiven(0.2, 0.26, 1.5))]
# --- Electro: la 808 ---
def electro():
    k = bombo(0.62, 46, 95, 0.012, 0, 0, 0.24, 0.4, 2.4, 0.04)
    c = (seno(180, 0.2) + 0.7 * seno(331, 0.2)) * cae(0.2, 0.05, 0.0004) * 0.7 + hp(ruido(0.2), 1800) * cae(0.2, 0.06, 0.0004)
    d = 0.24; t = T(d); b = lp(sierra(nota(-24), d) + cuadrada(nota(-24) * 1.004, d, 0.4), 200 + 2400 * np.exp(-t / 0.06), 3.2) * np.exp(-t / 0.2); b = sale(sucio(b, 1.6), 0.025)
    d = 0.42; s = acorde((0, 7, 12, 15), d, voces=3, abre=8); s = sum(v * bp(s, f * 0.82, f * 1.2) for f, v in ((620, 1), (1250, 0.8), (2600, 0.7))) * cae(d, 0.2, 0.006)
    cb = bp(np.sign(seno(540, 0.3)) + np.sign(seno(800, 0.3)), 500, 5000) * (0.6 * cae(0.3, 0.015, 0.0003) + 0.4 * cae(0.3, 0.09, 0.0003))
    return [k, sala(c, 0.14, 0.7), clap(0.3, 900, 4500, 0.08, 0.6), hat(0.05, 0.012, 1.0, 8200, 0.1), open_(0.36, 0.14, aire=0.1), b, sale(sala(sucio(s * 3, 1.6), 0.35, 0.6), 0.06), sale(cb, 0.05)]
# --- Cumbia: la villera, con teclado de hombro ---
def cumbia():
    k = bombo(0.28, 62, 80, 0.018, 0, 0, 0.09, 0.6, 2.2, 0.02)
    timbal = (seno(330 * (1 + 0.25 * np.exp(-T(0.2) / 0.015)), 0.2) + 0.6 * seno(612, 0.2) + 0.3 * seno(985, 0.2)) * cae(0.2, 0.05, 0.0004) + 0.4 * hp(ruido(0.2), 2500) * cae(0.2, 0.01)
    def raspa(d, n): return hp(ruido(d), 2600) * np.maximum(np.sin(np.pi * n * T(d) / d), 0) ** 3 * np.sin(np.pi * np.minimum(T(d) / d + 0.15, 1)) + 0.0
    d = 0.32; b = (seno(nota(-24), d) + 0.5 * seno(nota(-24) * 2, d) + 0.2 * seno(nota(-24) * 3, d)) * cae(d, 0.19, 0.004) + 0.2 * bp(ruido(d), 500, 1500) * cae(d, 0.005)
    d = 0.17; o = sum(cuadrada(nota(n) * 2 ** (c / 1200), d, 0.35) for n in (0, 3, 7) for c in (-7, 8)) / 4; o = lp(o, 3200, 1.1) * np.minimum(T(d) / 0.008, 1) * np.minimum((d - T(d)) / 0.04, 1)
    d = 0.3; t = T(d); f = nota(12) * 2 ** ((-2.5 * np.exp(-t / 0.03) + 0.35 * np.sin(2 * np.pi * 6.5 * t) * np.minimum(t / 0.12, 1)) / 12); l = lp(cuadrada(f, d, 0.25) + sierra(f * 1.006, d), 4200, 1.3) * np.minimum(t / 0.006, 1) * np.minimum((d - t) / 0.08, 1)
    cam = (seno(1180, 0.28) + 0.6 * seno(1795, 0.28) + 0.4 * seno(2710, 0.28)) * cae(0.28, 0.06, 0.0004)
    return [k, sala(timbal, 0.16, 0.7), raspa(0.13, 11), raspa(0.055, 5), sala(cam, 0.12, 0.8), sale(sucio(b, 2.6), 0.03), sale(sala(sucio(o, 1.3), 0.15, 0.8), 0.03), sale(eco(sucio(l, 1.4), 0.16, 2, 0.38), 0.05)]

# --- Ritmos de arranque ---
# notas: semitonos del bajo en cada paso; tonos: los del acorde y el efecto; vuelta: cuánto se corre
# la armonía en cada uno de los cuatro compases; swing: cuánto se atrasa el paso par (0 a 0,35 de paso).
KITS = {
 'Techno': dict(f=techno, bpm=138, swing=0, nombres='Bombo Rim Palmas Hat Platillo Bajo Acorde Gota', vuelta=[0, 0, 0, 3], notas=[0]*16, tonos=[0]*16, vol=[.82, .58, .80, .57, .61, .55, .75, .55], pasos=[
  'x...x...x...x...', '...x..x....x....', '....x.......x...', 'xxxxxxxxxxxxxxxx', '..x...x...x...x.', '.xxx.xxx.xxx.xxx', '...x......x.....', '..............x.']),
 'House': dict(f=house, bpm=124, swing=.14, nombres='Bombo Caja Palmas Shaker Platillo Bajo Piano Voz', vuelta=[0, 0, 3, -2], notas=[0,0,0,0,0,0,7,0,0,0,10,0,12,0,0,-2], tonos=[0]*16, vol=[.82, .58, .87, .53, .65, .63, .78, .58], pasos=[
  'x...x...x...x...', '.......x......x.', '....x.......x...', 'x.xxx.xxx.xxx.xx', '..x...x...x...x.', 'x..x..x...x.x..x', 'x..x..x...x..x..', '..........x.....']),
 'UKG': dict(f=ukg, bpm=132, swing=.3, nombres='Bombo Caja Rim Hat Platillo Bajo Órgano Voz', vuelta=[0, 0, 3, -2], notas=[0,0,0,0,0,0,3,0,0,0,-2,0,0,7,0,0], tonos=[0]*16, vol=[.82, .96, .49, .57, .61, .69, .69, .58], pasos=[
  'x.........x..x..', '....x.......x...', '.......x..x....x', 'x.xx.xxxx.xx.xxx', '..x...x...x...x.', 'x..x..x...x..x..', '...x..x....x....', '..............x.']),
 'DnB': dict(f=dnb, bpm=174, swing=.05, nombres='Bombo Caja Fantasma Hat Crash Reese Pad Sirena', vuelta=[0, 0, -4, -2], notas=[0,0,0,0,0,0,0,0,0,0,0,0,3,0,-2,0], tonos=[0]*16, vol=[.82, 1.16, .38, .57, .54, .55, .54, .35], pasos=[
  'x.........x.....', '....x.......x...', '.......x.x.....x', 'x.x.x.x.x.x.x.x.', 'x...............', 'x...x.....x.x...', 'x...............', '........x.......']),
 'Psytrance': dict(f=psy, bpm=145, swing=0, nombres='Bombo Caja Palmas Hat Platillo Bajo Ácido Láser', vuelta=[0, 0, 0, 1], notas=[0]*16, tonos=[0,0,0,12,0,0,3,0,0,10,0,7,0,0,3,1], vol=[.82, .58, .72, .53, .61, .65, .60, .43], pasos=[
  'x...x...x...x...', '..............xx', '....x.......x...', '.x.x.x.x.x.x.x.x', '..x...x...x...x.', '.xxx.xxx.xxx.xxx', 'x..x..x..x.x..xx', '............x...']),
 'Hardcore': dict(f=hardcore, bpm=180, swing=0, nombres='Bombo Caja Palmas Hat Platillo Aspiradora Rave Scratch', vuelta=[0, 0, 3, -2], notas=[0,0,0,0,0,0,3,0,0,0,0,0,0,0,-2,0], tonos=[0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0], vol=[.82, .72, .72, .49, .61, .37, .75, .61], pasos=[
  'x...x...x...x...', '...............x', '....x.......x...', '', '..x...x...x...x.', '..x...x...x...x.', 'x..x..x...x.....', '............x...']),
 'Electro': dict(f=electro, bpm=128, swing=0, nombres='Bombo Caja Palmas Hat Platillo Bajo Robot Cencerro', vuelta=[0, 0, -4, -2], notas=[0,0,0,12,0,0,0,0,10,0,0,0,0,0,7,0], tonos=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], vol=[.82, .90, .58, .49, .54, .55, .66, .43], pasos=[
  'x.....x...x.....', '....x.......x...', '............x...', 'xxxxxxxxxxxxxxxx', '......x.......x.', 'x..x..x.x.....x.', 'x.........x.....', '..x..x..x..x..x.']),
 'Cumbia': dict(f=cumbia, bpm=94, swing=.1, nombres='Bombo Timbal Güiro Raspa Campana Bajo Teclado Keytar', vuelta=[0, 0, 5, 7], notas=[0,0,0,0,0,0,0,0,3,0,0,0,7,0,0,0], tonos=[0,0,0,0,0,0,0,0,0,0,0,3,0,2,0,0], vol=[.82, .67, .58, .57, .47, .75, .63, .49], pasos=[
  'x.......x.......', '..............xx', 'x...x...x...x...', '..xx..xx..xx..xx', 'x...x...x...x...', 'x.......x...x...', '..x...x...x...x.', '.........x.x.x..']),
}

def listo(x, cuanto=0):
    if cuanto: x = chico(x, cuanto)
    x = filtro(filtro(x, 'highpass', 28), 'lowpass', 17500)
    fin = np.nonzero(np.abs(x) > np.abs(x).max() * 0.004)[0][-1] + 1
    x = x[:fin] * np.minimum(np.arange(fin)[::-1] / 120, 1)
    return x / np.abs(x).max() * 0.95
def escribe(ruta, x):
    with wave.open(str(ruta), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
def tocar(k, son, compases=4):
    """Lo mismo que hace el sitio, para escucharlo sin abrirlo."""
    paso = 15 / k['bpm']; y = np.zeros(int((compases * 16 * paso + 2) * SR)); agacha = np.ones(len(y))
    for c in range(compases):
        for s in range(16):
            at = int((c * 16 + s + (k['swing'] if s % 2 else 0)) * paso * SR)
            if k['pasos'][0][s:s + 1] == 'x': n = int(0.16 * SR); agacha[at:at + n] = np.minimum(agacha[at:at + n], np.linspace(0.35, 1, n))
    for i, x in enumerate(son):
        for c in range(compases):
            for s in range(16):
                if k['pasos'][i][s:s + 1] != 'x': continue
                n = k['vuelta'][c] * (i in (5, 6)) + (k['notas'][s] if i == 5 else k['tonos'][s] if i in (6, 7) else 0)
                r = 2 ** (n / 12); z = np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
                at = int((c * 16 + s + (k['swing'] if s % 2 else 0)) * paso * SR); v = k['vol'][i] * ((1, .55, .8, .55)[s % 4] if i == 3 else 1)
                z = z * v * (agacha[at:at + len(z)] if i in (5, 6) else 1); y[at:at + len(z)] += z
    return np.tanh(y * 0.8)

if __name__ == '__main__':
    datos, demo = [], []
    for n, k in KITS.items():
        son = [listo(x, .4 if i == 0 else .5 if i == 5 else 0) for i, x in enumerate(k['f']())]  # al bombo y al bajo, armónicos para el celu
        fila, donde, i = [], [], 0; hueco = np.zeros(int(0.02 * SR))
        for x in son: donde.append([round(i / SR, 4), round(len(x) / SR, 4)]); fila += [x, hueco]; i += len(x) + len(hueco)
        clave = n.lower(); escribe(RAIZ / f'public/sonidos/kit-{clave}.wav', np.concatenate(fila))
        for p in k['pasos']: assert len(p) in (0, 16), (n, p)
        assert len(k['nombres'].split()) == 8 and len(k['notas']) == len(k['tonos']) == 16, n
        d = dict(nombre=n, archivo=f'kit-{clave}', bpm=k['bpm'], swing=k['swing'], nombres=k['nombres'].split(), donde=donde, vol=k['vol'], vuelta=k['vuelta'], notas=k['notas'], tonos=k['tonos'], pasos=k['pasos'])
        datos.append(d); y = tocar(k, son); demo += [y, np.zeros(SR // 4)]
        print(f"{n:10s} {i / SR:.1f}s  mezcla rms {20 * np.log10(np.sqrt((y[:int(60 / k['bpm'] * 16 * SR)] ** 2).mean())):.1f} dB  " + ' '.join(f'{len(x) / SR:.2f}' for x in son))
    (RAIZ / 'src/escritorio/kits.ts').write_text("""/** Lo escribe scripts/kits.py: no tocar a mano. Un kit por género, con su ritmo de arranque. */
export interface Kit {
  nombre: string;
  archivo: string;
  bpm: number;
  /** Cuánto se atrasan los pasos pares (en pasos). */
  swing: number;
  nombres: string[];
  /** Cada sonido: [dónde empieza, cuánto dura], en segundos. */
  donde: [number, number][];
  vol: number[];
  /** Cuántos semitonos se corre la armonía en cada uno de los cuatro compases. */
  vuelta: number[];
  /** Semitonos del bajo, y del acorde y el efecto, en cada paso. */
  notas: number[];
  tonos: number[];
  pasos: string[];
}
export const KITS: Kit[] = [
""" + ''.join('  ' + json.dumps(d, ensure_ascii=False) + ',\n' for d in datos) + '];\n', encoding='utf8', newline='\n')
    if len(sys.argv) > 1:
        c = Path(sys.argv[1]); escribe(c / 'demo-ritmos.wav', np.concatenate(demo))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(c / 'demo-ritmos.wav'), '-b:a', '192k', str(c / 'demo-ritmos.mp3')], check=True)
