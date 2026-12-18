import type { PaletteEntry } from "../theming";

/**
 * Paletas que ofrece el selector (id, nombre y muestras). Son valores de la app: los colores de cada paleta y modo
 * están en tokens.css; aquí solo las muestras del selector. Para quitar una paleta, bórrala aquí y en tokens.css.
 */
export const PALETTES: PaletteEntry[] = [
  // >>> design-system: no editar a mano (design-system/sync.py)
  {
    id: "grafito",
    name: "Grafito",
    source: "Estilo común de las apps: grafito, blanco roto y el acento de cada app",
    swatches: { bg: "#fbfbfa", surface: "#1a1b1e", primary: "#1c1d20", accent: "#d4f36b" },
  },
  // <<< design-system
  {
    id: "sello",
    name: "Sello",
    source: "Tiro · mesa de verificación: papel de prensa, rotulador y sello",
    swatches: { bg: "#121419", surface: "#ffffff", primary: "#23324a", accent: "#7a6a12" },
  },
  {
    id: "taller",
    name: "Taller",
    source: "Car · manual de taller: gris cálido y naranja de seguridad",
    swatches: { bg: "#15181c", surface: "#f8f7f3", primary: "#c24a06", accent: "#7fb2d1" },
  },
  {
    id: "discos",
    name: "Discos",
    source: "Gym · sala de pesas: caucho grafito y los colores de los discos",
    swatches: { bg: "#1b1e22", surface: "#ffffff", primary: "#1f5fd6", accent: "#f2c230" },
  },
  {
    id: "libro-mayor",
    name: "Libro mayor",
    source: "Fin · libro de contabilidad: papel verde, tinta negra y roja",
    swatches: { bg: "#0e1714", surface: "#fbfcf9", primary: "#1f5c46", accent: "#e39aa5" },
  },
  {
    id: "tablero",
    name: "Tablero",
    source: "Betting · tablero de cuotas: ámbar sobre azul noche",
    swatches: { bg: "#0f1622", surface: "#ffffff", primary: "#9a6400", accent: "#57c4d3" },
  },
  {
    id: "base",
    name: "Base",
    source: "Neutra tipo SaaS: gris y blanco, acento por app",
    swatches: { surface: "#ffffff", bg: "#f6f7f9", ink: "#15171c", primary: "#2457e6" },
  },
  {
    id: "atelier",
    name: "Atelier",
    source: "Deep blue / Powder Blue / Floral white / Pale Brown",
    swatches: { "deep-blue": "#182350", "powder-blue": "#afd2fa", "floral-white": "#fefaef", "pale-brown": "#b9915e" },
  },
  {
    id: "matchday",
    name: "Matchday",
    source: "Graphite 900 / Neon Sprout / Safety Orange / White / Graphite 700",
    swatches: { "graphite-900": "#23262c", "neon-sprout": "#b1fa63", "safety-orange": "#fe7733", white: "#ffffff", "graphite-700": "#3a3f47" },
  },
  {
    id: "pitlane",
    name: "Pit Lane",
    source: "Gochujang Red / Crimson Blaze / Varden / Cosmos Blue",
    swatches: { "gochujang-red": "#780001", "crimson-blaze": "#c1121f", varden: "#fef0d5", "cosmos-blue": "#002f49" },
  },
  {
    id: "bullion",
    name: "Bullion",
    source: "Black & Gold Elegance — White / Platinum / Gold / Navy / Black",
    swatches: { white: "#ffffff", platinum: "#e5e5e5", gold: "#fca311", navy: "#14213d", black: "#000000" },
  },
  {
    id: "evergreen",
    name: "Evergreen",
    source: "Deep Bluish / Moderate Green / Laurel Green / Light Cream",
    swatches: { "deep-bluish": "#0d3a35", "moderate-green": "#276152", "laurel-green": "#b1b7ab", "light-cream": "#fbf6f0" },
  },
  {
    id: "gunmetal",
    name: "Gunmetal",
    source: "Icy Blue / Gunmetal",
    swatches: { "icy-blue": "#a4d8ff", gunmetal: "#35393c" },
  },
  {
    id: "golden-twilight",
    name: "Golden Twilight",
    source: "Golden Twilight",
    swatches: { gold: "#ffd60a", amber: "#ffc300", twilight: "#003566", midnight: "#001d3d", abyss: "#000814" },
  },
  {
    id: "crimson-hues",
    name: "Crimson Hues",
    source: "Crimson Hues",
    swatches: { crimson: "#ad2831", blood: "#800e13", garnet: "#640d14", oxblood: "#38040e", ember: "#250902" },
  },
  {
    id: "deep-sea",
    name: "Deep Sea",
    source: "Deep Sea",
    swatches: { foam: "#e0e1dd", slate: "#778da9", current: "#415a77", trench: "#1b263b", abyss: "#0d1b2a" },
  },
  {
    id: "ocean-breeze",
    name: "Ocean Breeze",
    source: "Ocean Breeze",
    swatches: { mist: "#caf0f8", sky: "#90e0ef", lagoon: "#00b4d8", ocean: "#0077b6", navy: "#03045e" },
  },
  {
    id: "terracotta",
    name: "Terracotta",
    source: "Linen / Tangelo / Chocolate Brown / Botticelli",
    swatches: { linen: "#f9e8d4", tangelo: "#d54c15", chocolate: "#663924", botticelli: "#8db6c7" },
  },
  {
    id: "sunset-graphite",
    name: "Sunset Graphite",
    source: "Graphite / Tuscan Sun / Coral Glow / Soft Linen / Alabaster Grey",
    swatches: { graphite: "#333533", "tuscan-sun": "#f5cb5c", "coral-glow": "#ff7247", "soft-linen": "#e8eddf", alabaster: "#cfdbd5" },
  },
  {
    id: "lava",
    name: "Lava",
    source: "Molten Lava / Brick Red / Steel Blue / Papaya Whip (zero-toil)",
    swatches: { "molten-lava": "#780000", "brick-red": "#c1121f", "steel-blue": "#669bbc", "papaya-whip": "#fdf0d5" },
  },
];
