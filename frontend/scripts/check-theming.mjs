#!/usr/bin/env node
/**
 * Lint de theming (npm run lint:theme). Hace cumplir la separación entre estructura y estilo:
 *
 *   1. Ningún valor de estilo escrito a mano fuera de src/theme/: colores (hex, rgb/hsl/oklch…, nombres),
 *      font-family, radios, fontSize/borderRadius en línea, clases de la paleta por defecto de Tailwind y valores
 *      arbitrarios de color/tipografía/radio/sombra (`bg-[#…]`, `text-[13px]`, `rounded-[6px]`…).
 *   2. Ningún token desconocido: todo var(--x) está definido en algún CSS o en un style en línea; y los tokens con
 *      valor (colores, fuentes) solo se definen en src/theme/.
 *   3. src/theme/tokens.css define todos los tokens de src/theming/contract.json en cada paleta y modo, los
 *      globales y los de la identidad de la app; y las paletas de palettes.ts y de tokens.css coinciden.
 *
 * Lo que se permite: var(--x), calc()/color-mix() sobre tokens, currentColor/transparent/inherit/none, 0 y porcentajes en
 * radios, y medidas de maquetación (anchos, márgenes, w-[…]/h-[…]). Una línea con `theming-ignore` en un comentario
 * se salta (para ilustraciones, con un motivo).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "src");
const THEME = join(SRC, "theme");
const contract = JSON.parse(readFileSync(join(SRC, "theming", "contract.json"), "utf8"));

const problems = [];
const report = (file, line, rule, msg) => problems.push({ file: relative(ROOT, file), line, rule, msg });

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!["node_modules", "dist", "test", "__tests__"].includes(name)) walk(path, out);
    } else out.push(path);
  }
  return out;
}

/** Quita comentarios conservando los saltos de línea (para que los números de línea sigan valiendo). */
const stripBlockComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const stripVars = (value) => {
  let prev;
  do {
    prev = value;
    value = value.replace(/var\([^()]*\)/g, "");
  } while (value !== prev);
  return value;
};

const COLOR_FN = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/;
const HEX = /(?<![\w&/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/;
const NAMED =
  /\b(?:white|black|red|blue|green|yellow|orange|purple|gray|grey|pink|brown|navy|teal|silver|gold|maroon|olive|lime|aqua|fuchsia|cyan|magenta|crimson|tomato|coral|salmon|ivory|beige|indigo|violet)\b/i;
const COLOR_PROP = /^(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|block|inline))?(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|stop-color)$/;
const GENERIC_FONT = /(?:["']|\b(?:serif|sans-serif|monospace|system-ui|cursive|ui-monospace|ui-sans-serif|ui-serif)\b)/;
const LENGTH = /\d(?:\.\d+)?(?:px|rem|em)\b/;
/** var(--x, <color>): el respaldo escrito a mano esconde un token que falta. */
const LITERAL_FALLBACK = /var\(\s*--[\w-]+\s*,\s*(?!var\()[^)]*?(?:#[0-9a-fA-F]{3}|\b(?:rgba?|hsla?|oklch)\()/;

function checkCss(file) {
  const lines = stripBlockComments(readFileSync(file, "utf8")).split("\n");
  lines.forEach((line, i) => {
    if (line.includes("theming-ignore")) return;
    if (LITERAL_FALLBACK.test(line)) report(file, i + 1, "token", "respaldo escrito a mano en var(--x, …): el token debe estar definido");
    for (const [, prop, rawValue] of line.matchAll(/(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const value = stripVars(rawValue);
      if (prop.startsWith("--")) {
        if (HEX.test(value) || COLOR_FN.test(value) || /["']/.test(value))
          report(file, i + 1, "token", `${prop}: los tokens con valor (colores, fuentes) se definen en src/theme/`);
        continue;
      }
      if (HEX.test(value) || COLOR_FN.test(value)) report(file, i + 1, "color", `${prop}: valor de color escrito a mano`);
      else if (COLOR_PROP.test(prop) && NAMED.test(value)) report(file, i + 1, "color", `${prop}: color con nombre`);
      if (prop === "font-family" && !/^\s*(?:inherit|initial|unset)?\s*$/.test(value))
        report(file, i + 1, "font", "font-family escrito a mano (usa var(--font-*))");
      if (prop === "font" && /(?:^|\s)\d+(?:\.\d+)?(?:px|rem)(?=\s*\/|\s)/.test(value))
        report(file, i + 1, "size", "tamaño escrito a mano en font: (usa var(--fs-*))");
      if (prop === "font" && GENERIC_FONT.test(value)) report(file, i + 1, "font", "familia escrita a mano en font:");
      // Tamaños fijos (px, rem); los fluidos con clamp()/min()/max() son de cada diseño y se permiten.
      if (prop === "font-size" && /^\s*-?\d+(?:\.\d+)?(?:px|rem)\s*(?:!important)?\s*$/.test(rawValue))
        report(file, i + 1, "size", "font-size escrito a mano (usa var(--fs-*))");
      if (/^border(?:-[a-z]+)*-radius$/.test(prop) && LENGTH.test(value) && !rawValue.includes("var("))
        report(file, i + 1, "radius", `${prop}: radio escrito a mano (usa var(--radius-*))`);
    }
  });
}

const TW_COLORS =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const TW_COLOR_UTIL = "bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|from|to|via|outline|divide|decoration|accent|caret|placeholder|shadow";
const TW_PALETTE = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*(?:${TW_COLOR_UTIL})-(?:(?:${TW_COLORS})-\\d{2,3}|white|black)(?:\\/\\d+)?(?![\\w-])`);
const TW_ARBITRARY = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*(?:${TW_COLOR_UTIL}|rounded(?:-[a-z]+)?|font|leading|tracking)-\\[(?!var\\()[^\\]\\s]+\\]`,
);
/** Tamaños absolutos en línea (13, "13px", "1rem"); los relativos (em, %) escalan con el texto y se permiten. */
const INLINE_SIZE = /\b(fontSize|borderRadius)\s*:\s*(?:-?\d+(?:\.\d+)?\s*[,}\s]|["'`]\s*-?\d+(?:\.\d+)?(?:px|rem)\b)/;
const INLINE_FONT = /\bfontFamily\s*:\s*["'`](?!var\()/;
const INLINE_NAMED = new RegExp(`\\b(?:color|background|backgroundColor|borderColor|fill|stroke)\\s*:\\s*["'\`](?:${NAMED.source.slice(2, -2)})["'\`]`, "i");

function checkTs(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (line.includes("theming-ignore") || /^\s*(?:\/\/|\*|\/\*|import\b)/.test(line)) return;
    if (LITERAL_FALLBACK.test(line)) report(file, i + 1, "token", "respaldo escrito a mano en var(--x, …): el token debe estar definido");
    const value = stripVars(line);
    if (HEX.test(value)) report(file, i + 1, "color", "color hex escrito a mano");
    if (COLOR_FN.test(value)) report(file, i + 1, "color", "rgb()/hsl()… escrito a mano");
    if (INLINE_NAMED.test(line)) report(file, i + 1, "color", "color con nombre en un style");
    if (INLINE_SIZE.test(line)) report(file, i + 1, "size", `${line.match(INLINE_SIZE)[1]} escrito a mano (usa var(--fs-*) / var(--radius-*))`);
    if (INLINE_FONT.test(line)) report(file, i + 1, "font", "fontFamily escrito a mano");
    const pal = line.match(TW_PALETTE);
    if (pal) report(file, i + 1, "tailwind", `${pal[0]}: paleta por defecto de Tailwind (usa los tokens: bg-surface, text-ink…)`);
    const arb = line.match(TW_ARBITRARY);
    if (arb) report(file, i + 1, "tailwind", `${arb[0]}: valor arbitrario de estilo`);
  });
}

// ---- 1. Valores escritos a mano y recogida de tokens ----
const files = walk(SRC).filter((f) => !/\.(test|spec)\.[jt]sx?$/.test(f) && !f.endsWith(".d.ts"));
const defined = new Set();
const used = [];
for (const file of files) {
  const isCss = file.endsWith(".css");
  const isTs = /\.[jt]sx?$/.test(file);
  if (!isCss && !isTs) continue;
  const text = isCss ? stripBlockComments(readFileSync(file, "utf8")) : readFileSync(file, "utf8");
  for (const m of text.matchAll(isCss ? /(?<![\w-])--([\w-]+)\s*:/g : /["'`]--([\w-]+)["'`]\s*:/g)) defined.add(m[1]);
  const inTheme = file.startsWith(THEME + sep);
  if (!inTheme) {
    text.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/var\(\s*--([\w-]+)(\$\{)?/g)) used.push({ file, line: i + 1, name: m[1], dynamic: !!m[2] });
    });
    if (isCss) checkCss(file);
    else checkTs(file);
  }
}

// ---- 2. Tokens desconocidos ----
for (const u of used) {
  const known = u.dynamic ? [...defined].some((d) => d.startsWith(u.name)) : defined.has(u.name) || u.name.startsWith("tw-");
  if (!known) report(u.file, u.line, "token", `--${u.name} no está definido en ningún sitio`);
}

// ---- 3. Contrato de src/theme/tokens.css ----
const tokensFile = join(THEME, "tokens.css");
const tokensCss = stripBlockComments(readFileSync(tokensFile, "utf8"));
const bySelector = new Map();
for (const [, selectors, body] of tokensCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const names = [...body.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]);
  for (const s of selectors.split(",").map((x) => x.trim().replace(/\s+/g, " "))) {
    if (!bySelector.has(s)) bySelector.set(s, new Set());
    names.forEach((n) => bySelector.get(s).add(n));
  }
}
const lineOf = (needle) => tokensCss.slice(0, Math.max(0, tokensCss.indexOf(needle))).split("\n").length;
const cssPalettes = new Map();
for (const [selector, names] of bySelector) {
  const m = selector.match(/^\[data-palette="([\w-]+)"\]\[data-mode="(light|dark)"\]$/);
  if (!m) continue;
  cssPalettes.set(`${m[1]}/${m[2]}`, true);
  const missing = contract.paletteTokens.filter((t) => !names.has(t));
  if (missing.length) report(tokensFile, lineOf(selector), "palette", `${m[1]} (${m[2]}): faltan ${missing.map((t) => `--${t}`).join(", ")}`);
}
const rootTokens = bySelector.get(":root") ?? new Set();
const missingGlobal = contract.globalTokens.filter((t) => !rootTokens.has(t));
if (missingGlobal.length) report(tokensFile, lineOf(":root"), "palette", `:root: faltan ${missingGlobal.map((t) => `--${t}`).join(", ")}`);

const appId = readFileSync(join(SRC, "app.config.ts"), "utf8").match(/APP_ID\s*=\s*"([^"]+)"/)?.[1];
const appTokens = new Set([...rootTokens, ...(bySelector.get(`[data-app="${appId}"]`) ?? [])]);
const missingApp = contract.appTokens.filter((t) => !appTokens.has(t));
if (missingApp.length) report(tokensFile, 1, "palette", `identidad de "${appId}": faltan ${missingApp.map((t) => `--${t}`).join(", ")}`);

const catalog = [...readFileSync(join(THEME, "palettes.ts"), "utf8").matchAll(/^\s*id:\s*"([\w-]+)"/gm)].map((m) => m[1]);
for (const id of catalog)
  for (const mode of ["light", "dark"])
    if (!cssPalettes.has(`${id}/${mode}`)) report(tokensFile, 1, "palette", `la paleta "${id}" de palettes.ts no tiene bloque ${mode} en tokens.css`);
for (const key of cssPalettes.keys())
  if (!catalog.includes(key.split("/")[0])) report(tokensFile, 1, "palette", `la paleta "${key.split("/")[0]}" de tokens.css no está en palettes.ts`);

// ---- Informe ----
if (problems.length) {
  for (const p of problems) console.error(`${p.file}:${p.line}  [${p.rule}]  ${p.msg}`);
  console.error(`\n${problems.length} problema(s) de theming. Los valores van en src/theme/; fuera, solo var(--token).`);
  process.exit(1);
}
console.log("theming: OK");
