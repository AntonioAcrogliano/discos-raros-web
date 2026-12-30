import { audioNow, drum, loadSounds } from '../../style-kit/sfx';
import { KITS } from '../kits';
import { musica } from '../musica';

/** En qué orden entran las pistas del kit: bombo, hat, palmas, bajo, platillo, acorde, caja y efecto. */
const ENTRAN = [0, 3, 2, 5, 4, 6, 1, 7];
/** Si ya hay música en el escritorio (un set o Ritmos), el juego baila eso y no pone la suya. */
const yaSuena = () => musica.sonando || document.querySelector('.p-sets iframe') !== null || document.documentElement.style.getPropertyValue('--pulso') !== '';

/** La música de un juego: un kit de Ritmos al que le van entrando instrumentos. El reloj (en beats) lo lleva el juego. */
export class Tema {
  private kit = KITS[0];
  private nota = 0;
  private bajo: ((t: number) => void) | null = null;
  /** Sortea un género y arranca de cero. Devuelve su tempo. */
  nuevo() {
    this.kit = KITS[Math.floor(Math.random() * KITS.length)];
    this.nota = 0;
    void loadSounds(this.kit.archivo as `kit-${string}`);
    return this.kit.bpm;
  }
  callar() { this.bajo?.(audioNow()); }
  /** Anota con el reloj del audio los golpes que vienen, con los primeros `cuantos` instrumentos. */
  tocar(beat: number, bpm: number, cuantos: number) {
    const { kit } = this, pistas = yaSuena() ? [] : ENTRAN.slice(0, cuantos), ya = audioNow();
    for (; this.nota / 4 < beat + (0.14 * bpm) / 60; this.nota++) {
      const p = this.nota % 16, c = Math.floor(this.nota / 16) % 4, cuando = ya + ((this.nota / 4 - beat) * 60) / bpm + (p % 2 ? (kit.swing * 15) / bpm : 0);
      if (cuando < ya - 0.05) continue;
      for (const i of pistas) {
        if (kit.pasos[i][p] !== 'x') continue;
        if (i === 5) this.bajo?.(cuando);
        const corte = drum({ kit: kit.archivo as `kit-${string}`, donde: kit.donde[i], cuando, vol: kit.vol[i] * 0.8, tono: (i === 5 ? kit.notas[p] : i > 5 ? kit.tonos[p] : 0) + (i === 5 || i === 6 ? kit.vuelta[c] : 0), armonia: i >= 5, bombo: i === 0 });
        if (i === 5) this.bajo = corte;
      }
    }
  }
}
