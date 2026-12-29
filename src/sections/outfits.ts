import { LOOK, type Look, type LookKey } from '../../shared/look';

/**
 * Conjuntos armados para el creador: cambian la ropa y los accesorios de un saque y dejan lo
 * demás (cuerpo, baile) como estaba. Se escriben con el nombre de cada opción, no con el índice.
 */
const OUTFITS: Record<string, Partial<Record<LookKey, string>>> = {
  GAUCHO: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'VAQUERO', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'PONCHO', remera: '#7a0024', abajo: 'ANCHO', pantalon: '#1a1a1a', calzado: 'BOTAS', zapas: '#6a4a2a', neon: '#0f1217', cara: 'BIGOTE' },
  TURISTA: { estampa: 'FLORES', dibujo: 'LISO', accesorio: 'PILUSO', anteojos: 'OSCUROS', boca: 'NADA', encima: 'COLLAR DE FLORES', mano: 'NADA', arriba: 'CAMISA ABIERTA', remera: '#2ab0b0', abajo: 'SHORT', pantalon: '#f9f2e8', calzado: 'OJOTAS', zapas: '#ff004a', neon: '#ff5ad0' },
  NIEVE: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'PASAMONTAÑAS', anteojos: 'ANTIPARRAS', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'INFLABLE', remera: '#ff7a3c', abajo: 'CARGO', pantalon: '#22283a', calzado: 'BOTAS', zapas: '#0f1217', neon: '#ff5ad0' },
  CYBER: { estampa: 'LISA', dibujo: 'FRANJA', accesorio: 'NADA', anteojos: 'VISOR', boca: 'NADA', encima: 'CADENA', mano: 'PALITOS DE LUZ', arriba: 'RED', remera: '#0f1217', abajo: 'ANCHO', pantalon: '#1a1a1a', calzado: 'PLATAFORMAS', zapas: '#0f1217', neon: '#b6ff00', pelo: 'CRESTA', peloColor: '#b6ff00' },
  HADA: { estampa: 'CORAZON', dibujo: 'LISO', accesorio: 'CORONA', anteojos: 'CORAZONES', boca: 'NADA', encima: 'ALAS', mano: 'PULSERAS', arriba: 'TOP', remera: '#fee0ea', abajo: 'TUTU', pantalon: '#ff5ad0', calzado: 'PLATAFORMAS', zapas: '#ff5ad0', neon: '#ff5ad0', pelo: 'RODETES', peloColor: '#ff5ad0' },
  'BOLA DE ESPEJOS': { estampa: 'LISA', dibujo: 'LISO', accesorio: 'BOLA DE ESPEJOS', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'SACO', remera: '#0f1217', abajo: 'OXFORD', pantalon: '#1a1a1a', calzado: 'PLATAFORMAS', zapas: '#f9f2e8', neon: '#ff004a' },
  PELUCHE: { estampa: 'ANIMAL PRINT', dibujo: 'LISO', accesorio: 'NADA', anteojos: 'FINITOS', boca: 'NADA', encima: 'CADENA', mano: 'NADA', arriba: 'PELUCHE', remera: '#ff5ad0', abajo: 'CALZAS', pantalon: '#1a1a1a', calzado: 'PLATAFORMAS', zapas: '#ff5ad0', neon: '#0f1217', pelo: 'MULLET', peloColor: '#d8d8d8' },
  SKATER: { estampa: 'BOCA', dibujo: 'LISO', accesorio: 'GORRO DE LANA', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'REMERON', remera: '#f9f2e8', abajo: 'ANCHO', pantalon: '#5a6a8a', calzado: 'ZAPATONES', zapas: '#0f1217', neon: '#ff004a' },
  HONGO: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'HONGO', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'VESTIDO', remera: '#f9f2e8', abajo: 'POLAINAS', pantalon: '#f9f2e8', calzado: 'DESCALZO', neon: '#ff004a', cara: 'HIPNOTIZADO' },
  PATITO: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'PATITO', anteojos: 'NADA', boca: 'NADA', encima: 'FLOTADOR', mano: 'PISTOLA DE AGUA', arriba: 'EN CUERO', abajo: 'SHORT', pantalon: '#ff5ad0', calzado: 'OJOTAS', zapas: '#2f6bb0', neon: '#ffe600' },
  TELE: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'TELE', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'SACO', remera: '#8a3ab0', abajo: 'LARGO', pantalon: '#8a3ab0', calzado: 'ZAPAS', zapas: '#f9f2e8', neon: '#ffe600' },
  JARDIN: { estampa: 'RAYAS', dibujo: 'LISO', accesorio: 'NADA', anteojos: 'NADA', boca: 'CHUPETIN', encima: 'NADA', mano: 'NADA', arriba: 'REMERA', remera: '#ffe600', abajo: 'JARDINERO', pantalon: '#5a6a8a', calzado: 'BOTAS', zapas: '#ff004a', pelo: 'TRENZAS', peloColor: '#ff8a00', neon: '#ff004a' },
  VAQUITA: { estampa: 'VAQUITA', dibujo: 'VAQUITA', accesorio: 'OREJITAS', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'NADA', arriba: 'BUZO', remera: '#f9f2e8', abajo: 'LARGO', pantalon: '#f9f2e8', calzado: 'PANTUFLAS', zapas: '#ff5ad0', neon: '#0f1217' },
  PUNK: { estampa: 'CALAVERA', dibujo: 'ESCOCES', accesorio: 'NADA', anteojos: 'NADA', boca: 'NADA', encima: 'CADENA', mano: 'NADA', arriba: 'MUSCULOSA', remera: '#0f1217', abajo: 'POLLERA', pantalon: '#7a0024', calzado: 'BOTAS', zapas: '#0f1217', pelo: 'PARADO', peloColor: '#b6ff00', cara: 'ENOJADO' },
  DISCO: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'NADA', anteojos: 'REDONDOS', boca: 'NADA', encima: 'CADENA', mano: 'NADA', arriba: 'CAMISA ABIERTA', remera: '#9a4dff', abajo: 'OXFORD', pantalon: '#f9f2e8', calzado: 'PATINES', zapas: '#f9f2e8', pelo: 'AFRO', peloColor: '#3e2a1e', neon: '#ff8a00' },
  ESQUELETO: { estampa: 'ESQUELETO', dibujo: 'LISO', accesorio: 'GALERA', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'MARACAS', arriba: 'BUZO', remera: '#0f1217', abajo: 'LARGO', pantalon: '#1a1a1a', calzado: 'ZAPAS', zapas: '#f9f2e8', neon: '#0f1217', cara: 'PAYASO' },
  OBRERO: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'CASCO', anteojos: 'NADA', boca: 'SILBATO', encima: 'NADA', mano: 'AGUA', arriba: 'CHALECO', remera: '#f9f2e8', abajo: 'CARGO', pantalon: '#5a6a8a', calzado: 'BOTAS', zapas: '#0f1217', neon: '#ff8a00' },
  LLUVIA: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'NADA', anteojos: 'NADA', boca: 'NADA', encima: 'PARLANTE', mano: 'NADA', arriba: 'PILOTO', remera: '#ffe600', abajo: 'SHORT', pantalon: '#22283a', calzado: 'BOTAS', zapas: '#ffe600', neon: '#ff004a', pelo: 'TAZA' },
  GABBER: { estampa: 'LISA', dibujo: 'FRANJA', accesorio: 'NADA', anteojos: 'NADA', boca: 'NADA', encima: 'CADENA', mano: 'NADA', pelo: 'PELADO', cara: 'ENOJADO', arriba: 'BUZO', remera: '#8a3ab0', abajo: 'LARGO', pantalon: '#1a1a1a', calzado: 'ZAPAS', zapas: '#f9f2e8' },
  'RAVER 90': { estampa: 'CARITA', dibujo: 'ESTRELLAS', accesorio: 'VINCHA', anteojos: 'NADA', boca: 'CHUPETE', encima: 'MOCHILA', mano: 'GUANTES', pelo: 'DOS COLITAS', arriba: 'TOP', remera: '#b6ff00', abajo: 'ANCHO', pantalon: '#ff7a3c', calzado: 'ZAPATONES', zapas: '#f9f2e8', neon: '#00e5ff' },
  ALIEN: { estampa: 'ERROR', dibujo: 'LISO', accesorio: 'ANTENITAS', anteojos: 'NADA', boca: 'NADA', encima: 'NADA', mano: 'PALITOS DE LUZ', piel: '#7dff6a', cara: 'HIPNOTIZADO', pelo: 'PELADO', arriba: 'REMERON', remera: '#c8c8d0', abajo: 'CALZAS', pantalon: '#c8c8d0', calzado: 'BOTAS', zapas: '#9a4dff', neon: '#9a4dff' },
  ELFA: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'OREJAS DE ELFA', anteojos: 'NADA', boca: 'NADA', encima: 'CAPA', mano: 'PULSERAS', cara: 'GUIÑO', pelo: 'TRENZAS', peloColor: '#c09050', arriba: 'VESTIDO', remera: '#016239', abajo: 'CALZAS', pantalon: '#6a4a2a', calzado: 'BOTAS', zapas: '#6a4a2a', neon: '#016239' },
  ANGEL: { estampa: 'LISA', dibujo: 'LISO', accesorio: 'AUREOLA', anteojos: 'NADA', boca: 'NADA', encima: 'ALAS DE ANGEL', mano: 'NADA', cara: 'CONTENTO', pelo: 'RULOS', peloColor: '#c09050', arriba: 'VESTIDO', remera: '#f9f2e8', abajo: 'SHORT', pantalon: '#f9f2e8', calzado: 'DESCALZO', alas: '#f9f2e8', neon: '#ffe600' },
  DIABLO: { estampa: 'LISA', dibujo: 'LLAMAS', accesorio: 'CUERNOS', anteojos: 'NADA', boca: 'NADA', encima: 'CAPA', mano: 'NADA', cara: 'VAMPIRO', arriba: 'EN CUERO', abajo: 'LARGO', pantalon: '#1a1a1a', calzado: 'BOTAS', zapas: '#ff004a', neon: '#ff004a' },
};

export const OUTFIT_NAMES = Object.keys(OUTFITS);

/** Los campos del look que cambia un conjunto. */
export function outfit(name: string): Partial<Look> {
  const out: Partial<Look> = {};
  for (const [k, v] of Object.entries(OUTFITS[name] ?? {}) as [LookKey, string][]) {
    const i = (LOOK[k] as readonly string[]).indexOf(v);
    if (i >= 0) out[k] = i;
    else if (import.meta.env.DEV) console.warn(`Conjunto ${name}: no existe ${k} = ${v}`);
  }
  return out;
}
