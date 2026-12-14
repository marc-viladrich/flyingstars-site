// Kleine Bühnen haben viele Punkte pro CSS-Pixel. Kern und Lichthof
// zusammen verkleinern, mit stetigem Übergang zur großen Darstellung.
export function lightSize(width, dpr, spacing, card = false) {
  const narrow = Math.min(1, Math.max(0, (580-width/dpr)/180));
  const mix = (wide, small) => wide + (small-wide)*narrow;
  const min = mix(1.1,.74)*dpr;
  const max = mix(card ? 3.1 : 3.4,1.28)*dpr;
  const dot = Math.max(min, Math.min(max, spacing*mix(card ? .18 : .17,.125)));
  const glow = mix(dot*(card ? 4.6 : 5)+(card ? 2.5 : 3)*dpr, dot*3.25);
  const halo = Math.max(dot*1.6, Math.min(glow,spacing*mix(card ? .52 : .5,.35)));
  return {dot,halo};
}
