// Generates the dark theme of src/style.css. Every literal colour of the light
// stylesheet becomes a variable per role (text, background, border); the dark
// value is computed in OKLCH so hues are kept and contrast follows the role.
// Real paper (the A4 preview) stays white in both themes.
// Usage: node scripts/build-theme.mjs   (idempotent: rewrites the generated block)
import { readFile, writeFile } from "node:fs/promises";

const FILE = new URL("../src/style.css", import.meta.url);
const START = "/* @generated theme: start */";
const END = "/* @generated theme: end */";
// Real paper and the deck-test playmat keep their colours in both themes.
const PAPER = /\.paper\b|\.paper-|\.empty-sheet|\.card-visual|\.card-placeholder|\.test-(board|zone|card|pile|lp|hand|token|badge)|\.qr-code/;
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function parse(value) {
  if (value === "white") return [1, 1, 1, 1];
  if (value === "black") return [0, 0, 0, 1];
  if (value.startsWith("rgb")) {
    const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number);
    return [r / 255, g / 255, b / 255, a];
  }
  let hex = value.slice(1);
  if (hex.length <= 4) hex = [...hex].map((c) => c + c).join("");
  const n = (i) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [n(0), n(2), n(4), hex.length === 8 ? n(6) : 1];
}
function oklch([r, g, b]) {
  [r, g, b] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
function rgbFrom([L, C, h]) {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255));
}
const hex = (rgb, alpha = 1) =>
  "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("") + (alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, "0") : "");

// Dark counterpart of one colour for one role.
function dark(value, role) {
  const [r, g, b, alpha] = parse(value);
  const lch = oklch([r, g, b]);
  const h = lch[2];
  let [L, C] = lch;
  const accent = C > 0.07;
  if (alpha < 0.6 && role !== "text") return hex([0, 0, 0], Math.min(0.6, alpha * 1.8)); // shadows, veils
  const inverted = 0.17 + (1 - L) ** 0.9 * 0.8;
  if (role === "text") {
    if (L > 0.97) return value; // white text sits on a coloured background
    L = accent ? Math.max(inverted, 0.74) : Math.max(inverted, 0.6);
    C = Math.min(C, 0.13);
  } else if (role === "border") {
    L = accent && L < 0.75 ? Math.max(L, 0.6) : 0.31 + (1 - L) * 0.55;
    C = accent ? Math.min(C, 0.12) : Math.min(C, 0.025);
  } else {
    if (accent && L < 0.75) {
      L = Math.min(Math.max(L, 0.5), 0.6); // filled buttons and marks keep their hue
    } else {
      L = L >= 0.985 ? 0.25 : inverted;
      C = Math.min(C * 0.7, 0.05);
    }
  }
  return hex(rgbFrom([L, C, h]), alpha);
}
const roleOf = (property) =>
  /^(color|caret-color|-webkit-text-fill-color)$/.test(property)
    ? "text"
    : /border|outline|stroke|box-shadow|text-decoration|column-rule/.test(property)
      ? "border"
      : "background";

let css = await readFile(FILE, "utf8");
const begin = css.indexOf(START);
if (begin >= 0) css = css.slice(0, begin).trimEnd() + "\n";
// Restore literal colours from a previous run, so the script can be re-applied.
const previous = (await readFile(FILE, "utf8")).match(/--tv-(\d+): ([^;]+);/g) || [];
// Only the first (light) definition of each variable holds the original colour.
const literal = new Map();
for (const d of previous) {
  const [, n, color] = d.match(/--tv-(\d+): ([^;]+);/);
  if (!literal.has(n)) literal.set(n, color);
}
css = css.replace(/var\(--tv-(\d+)\)/g, (_, n) => literal.get(n) ?? _);

const variables = new Map();
let output = "", selector = "", i = 0;
// Walk declarations: track the selector of each block, rewrite colours in values.
for (const token of css.split(/(?<=[{};])/)) {
  if (token.endsWith("{")) selector = token;
  const decl = token.match(/^(\s*)([-\w]+)\s*:([^;{}]*)(;|})$/s);
  if (decl && !decl[2].startsWith("--") && !PAPER.test(selector) && !/:root/.test(selector)) {
    const role = roleOf(decl[2]);
    const value = decl[3].replace(COLOR, (color) => {
      const key = `${role}:${color.toLowerCase()}`;
      if (!variables.has(key)) variables.set(key, { n: i++, color, role });
      return `var(--tv-${variables.get(key).n})`;
    });
    output += `${decl[1]}${decl[2]}:${value}${decl[4]}`;
  } else output += token;
}
const light = [...variables.values()].map((v) => `  --tv-${v.n}: ${v.color};`).join("\n");
const darkValues = [...variables.values()].map((v) => `  --tv-${v.n}: ${dark(v.color, v.role)};`).join("\n");
const tokens = {
  "--ink": ["#243749", "#dbe5ef"],
  "--blue": ["#2763ba", "#2f6fc4"],
  "--line": ["#dfe5eb", "#3a4654"],
  "--muted": ["#6e7e8e", "#9aabbc"],
  "--paper": ["#fff", "#1f2934"],
  "--base": ["#f7f9fb", "#19212b"],
  "--danger": ["#ae273b", "#ff9aa6"],
  "--danger-soft": ["#fff4f4", "#3a1e24"],
  "--danger-line": ["#efcfd2", "#6b343d"],
};
const darkTokens = Object.entries(tokens).map(([k, [, d]]) => `  ${k}: ${d};`).join("\n");
const darkBlock = `  color-scheme: dark;\n  color: #dbe5ef;\n  background: #141b23;\n${darkTokens}\n${darkValues}`;
output += `
${START}
/* Generated by scripts/build-theme.mjs from the colours above. Do not edit. */
:root {
${light}
}
:root[data-theme="dark"] {
${darkBlock}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${darkBlock.replace(/^/gm, "  ")}
  }
}
${END}
`;
await writeFile(FILE, output);
console.log(`${variables.size} couleurs thématisées.`);
