export const site = {
  id: 'bombonera', name: 'La Bombonera', logo: 'boca.svg', file: 'la-bombonera.glb',
  flag: [0x064388,0xffc32b], flagBand: 'horizontal' as const, turfWord: '', paintedCrest: false,
  terraceWidth: 5.8, terraceDepth: 5.65,
  // Streets and roofs stay in sight from the stands.
  cityFromSeats: true,
}

export const copy = {
  es: {
    brandSub: 'CANCHA DE BOCA <i></i> 360° · BLENDER',
    helpTitle: 'Recorré la Bombonera',
    titleSuffix: 'La Bombonera 3D · Cancha de Boca Juniors en 360° y Blender',
    bootLoading: 'Cargando la cancha de Boca…',
    viewBanda: '', viewBodegon: '',
    approx: (_source: string, _total: string) => 'Vista aproximada. Verificá el sector y el acceso en tu entrada.',
    seatTip: 'Tocá una butaca o elegí una ubicación en el plano. En las populares, elegí una zona y un punto de pie. En los palcos, elegí el piso y el número.',
  },
  en: {
    brandSub: 'BOCA JUNIORS STADIUM <i></i> 360° · BLENDER',
    helpTitle: 'Explore La Bombonera',
    titleSuffix: 'La Bombonera 3D · Boca Juniors Stadium 360° & Blender',
    bootLoading: 'Loading La Bombonera…',
    viewBanda: '', viewBodegon: '',
    approx: (_source: string, _total: string) => 'Approximate view. Check your ticket for the section and gate.',
    seatTip: 'Tap a seat or pick a spot on the map. Choose an area and a standing spot on the terraces. For boxes, choose a floor and box number.',
  },
}
