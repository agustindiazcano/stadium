export const site = {
  id: 'monumental', name: 'Mâs Monumental', logo: 'river.svg', file: 'mas-monumental.glb',
  // River's flag carries the red sash diagonally; Boca's has a gold stripe.
  flag: [0xffffff,0xec152c], flagBand: 'diagonal' as const, turfWord: 'MÂS MONUMENTAL', paintedCrest: true,
  terraceWidth: 7.5, terraceDepth: 8,
  // The bowl rises above the skyline around it: no city from the seats.
  cityFromSeats: false,
}

export const copy = {
  es: {
    brandSub: 'CANCHA DE RIVER <i></i> 360° · BLENDER',
    helpTitle: 'Recorré el Monumental',
    titleSuffix: 'Monumental 3D · Cancha de River Plate en 360° y Blender',
    bootLoading: 'Cargando la cancha de River…',
    viewBanda: 'Restaurante Banda',
    viewBodegon: 'Bodegón 1901',
    approx: (source: string, total: string) => `Distancia y vista aproximadas. Capacidades: ${source}; total oficial ${total}.`,
    seatTip: 'Tocá una butaca o elegí tu lugar en el plano (con el mouse, pasá por encima para ver el dato). En Sívori Baja y Centenario Baja, que son de pie, elegís un punto.',
  },
  en: {
    brandSub: 'RIVER PLATE STADIUM <i></i> 360° · BLENDER',
    helpTitle: 'Explore El Monumental',
    titleSuffix: 'Monumental 3D · River Plate Stadium 360° & Blender',
    bootLoading: 'Loading River Plate stadium…',
    viewBanda: 'Banda Restaurant',
    viewBodegon: 'Bodegón 1901',
    approx: (source: string, total: string) => `Approximate distance and view. Capacities: ${source}; official total ${total}.`,
    seatTip: 'Tap a seat or pick your spot on the map (hover with a mouse to inspect). Sívori Baja and Centenario Baja are standing areas.',
  },
}
