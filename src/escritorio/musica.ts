/**
 * Una sola música a la vez en el escritorio. El reproductor suena de fondo y le hace lugar al que
 * llega con lo suyo (un set en la ventana de Sets, Ritmos, los juegos con música); cuando ese
 * termina, sigue. Si el visitante le da play al reproductor, se callan los demás.
 */
const otros = new Map<string, (() => void) | undefined>();
let pausa = () => {}, sigue = () => {}, suena = () => false;

export const musica = {
  get sonando() { return suena(); },
  get ocupada() { return otros.size > 0; },
  /** `callar`: cómo se corta lo de ese, si el visitante prefiere el reproductor. */
  ceder(quien: string, callar?: () => void) {
    const estaba = otros.size > 0;
    otros.set(quien, callar);
    if (!estaba) pausa();
  },
  devolver(quien: string) {
    if (otros.delete(quien) && !otros.size) sigue();
  },
  tomar() {
    const callan = [...otros.values()];
    otros.clear();
    for (const f of callan) f?.();
  },
  conectar(o: { pausa(): void; sigue(): void; suena(): boolean }) { ({ pausa, sigue, suena } = o); },
};
