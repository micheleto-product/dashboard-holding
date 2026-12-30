#!/usr/bin/env node
/**
 * Gera os arquivos raster da identidade própria do Sinal, sem dependências.
 *
 * Por que gerar no build: o conector de publicação do repositório só aceita
 * arquivos de texto, então PNG/ICO não sobem pelo push. A geometria e os
 * contornos tipográficos (scripts/brand-glyphs.json, extraídos das fontes
 * Noto OFL) ficam versionados como texto e os binários nascem em cada build
 * (Vercel, GitHub Pages e local), sempre idênticos.
 *
 * Marca: quatro barras de sinal ascendentes em azul tecnológico e verde
 * leve, ligadas por uma linha de decisão branca, com nó de decisão no
 * terceiro pico e ponto de sinal emitindo arcos no topo. Sem o M da
 * Micheleto Company.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const BRAND = path.join(PUBLIC, "brand");
const GLYPHS = JSON.parse(readFileSync(path.join(ROOT, "scripts/brand-glyphs.json"), "utf8"));

const NAVY = [7, 24, 46];
const DEEP = [11, 42, 74];
const BLUE_DARK = [20, 86, 184];
const BLUE = [29, 111, 224];
const CYAN = [34, 184, 207];
const GREEN = [127, 227, 177];
const WHITE = [244, 248, 252];
const MUTED = [159, 195, 232];
const INK = [52, 78, 104];
const PAPER = [240, 244, 248];

class Canvas {
  constructor(width, height, ss = 2) {
    this.w = width;
    this.h = height;
    this.ss = ss;
    this.W = width * ss;
    this.H = height * ss;
    this.data = new Float32Array(this.W * this.H * 4); // RGBA 0..255, alpha 0..1
  }
  blend(x, y, [r, g, b], alpha) {
    if (alpha <= 0 || x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = (y * this.W + x) * 4;
    const a = Math.min(1, alpha);
    const inv = 1 - a;
    this.data[i] = r * a + this.data[i] * inv;
    this.data[i + 1] = g * a + this.data[i + 1] * inv;
    this.data[i + 2] = b * a + this.data[i + 2] * inv;
    this.data[i + 3] = a + this.data[i + 3] * inv;
  }
  /** Preenche onde sdf(x,y) <= 0, com antialiasing pela distância. */
  shape(bbox, sdf, color, alpha = 1) {
    const [x0, y0, x1, y1] = bbox.map((v) => v * this.ss);
    const xa = Math.max(0, Math.floor(x0 - 2));
    const xb = Math.min(this.W - 1, Math.ceil(x1 + 2));
    const ya = Math.max(0, Math.floor(y0 - 2));
    const yb = Math.min(this.H - 1, Math.ceil(y1 + 2));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const d = sdf((x + 0.5) / this.ss, (y + 0.5) / this.ss) * this.ss;
        const cover = Math.max(0, Math.min(1, 0.5 - d));
        if (cover > 0) this.blend(x, y, color, cover * alpha);
      }
    }
  }
  gradientBg() {
    const glowCx = this.w * 0.92;
    const glowCy = this.h * 0.02;
    const glowR = Math.min(this.w, this.h) * 0.62;
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const px = (x + 0.5) / this.ss;
        const py = (y + 0.5) / this.ss;
        const t = px / this.w;
        let r = NAVY[0] + (DEEP[0] - NAVY[0]) * t;
        let g = NAVY[1] + (DEEP[1] - NAVY[1]) * t;
        let b = NAVY[2] + (DEEP[2] - NAVY[2]) * t;
        const dist = Math.hypot(px - glowCx, py - glowCy) / glowR;
        if (dist < 1) {
          const a = 0.1 * (1 - dist) * (1 - dist);
          r = GREEN[0] * a + r * (1 - a);
          g = GREEN[1] * a + g * (1 - a);
          b = GREEN[2] * a + b * (1 - a);
        }
        const i = (y * this.W + x) * 4;
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
        this.data[i + 3] = 1;
      }
    }
  }
  solidBg(color) {
    for (let i = 0; i < this.W * this.H; i++) {
      this.data[i * 4] = color[0];
      this.data[i * 4 + 1] = color[1];
      this.data[i * 4 + 2] = color[2];
      this.data[i * 4 + 3] = 1;
    }
  }
  /** Polígonos (contornos tipográficos) por scanline par-ímpar. */
  polygons(polys, color, alpha = 1) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const poly of polys)
      for (const [, y] of poly) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    const ya = Math.max(0, Math.floor(minY * this.ss));
    const yb = Math.min(this.H - 1, Math.ceil(maxY * this.ss));
    for (let y = ya; y <= yb; y++) {
      const py = (y + 0.5) / this.ss;
      const hits = [];
      for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
          const [x1, y1] = poly[i];
          const [x2, y2] = poly[(i + 1) % poly.length];
          if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
            hits.push(x1 + ((py - y1) / (y2 - y1)) * (x2 - x1));
          }
        }
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const xa = Math.max(0, Math.round(hits[i] * this.ss));
        const xb = Math.min(this.W - 1, Math.round(hits[i + 1] * this.ss) - 1);
        for (let x = xa; x <= xb; x++) this.blend(x, y, color, alpha);
      }
    }
  }
  text(value, x, baselineY, size, color, { font = "regular", spacing = 0, align = "left" } = {}) {
    const face = GLYPHS[font];
    const scale = size / face.upm;
    const width = [...value].reduce((sum, ch) => {
      const adv = ch === " " ? face.space : (face.glyphs[ch]?.adv ?? face.space);
      return sum + adv * scale + spacing;
    }, -spacing);
    let cursor = align === "center" ? x - width / 2 : x;
    const polys = [];
    for (const ch of value) {
      if (ch !== " ") {
        const glyph = face.glyphs[ch];
        if (glyph) {
          for (const poly of glyph.polys) {
            polys.push(poly.map(([gx, gy]) => [cursor + gx * scale, baselineY - gy * scale]));
          }
        }
        cursor += (glyph?.adv ?? face.space) * scale + spacing;
      } else {
        cursor += face.space * scale + spacing;
      }
    }
    this.polygons(polys, color);
    return width;
  }
  paste(other, dx, dy, dw, dh) {
    const src = other.downscale();
    for (let y = 0; y < dh * this.ss; y++) {
      for (let x = 0; x < dw * this.ss; x++) {
        const sx = Math.min(src.w - 1, Math.floor((x / (dw * this.ss)) * src.w));
        const sy = Math.min(src.h - 1, Math.floor((y / (dh * this.ss)) * src.h));
        const i = (sy * src.w + sx) * 4;
        this.blend(
          Math.round(dx * this.ss) + x,
          Math.round(dy * this.ss) + y,
          [src.data[i], src.data[i + 1], src.data[i + 2]],
          src.data[i + 3] / 255,
        );
      }
    }
  }
  downscale() {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    const n = this.ss * this.ss;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        let r = 0,
          g = 0,
          b = 0,
          a = 0;
        for (let dy = 0; dy < this.ss; dy++) {
          for (let dx = 0; dx < this.ss; dx++) {
            const i = ((y * this.ss + dy) * this.W + x * this.ss + dx) * 4;
            const alpha = this.data[i + 3];
            r += this.data[i] * alpha;
            g += this.data[i + 1] * alpha;
            b += this.data[i + 2] * alpha;
            a += alpha;
          }
        }
        const o = (y * this.w + x) * 4;
        const avgA = a / n;
        out[o] = avgA > 0 ? r / a : 0;
        out[o + 1] = avgA > 0 ? g / a : 0;
        out[o + 2] = avgA > 0 ? b / a : 0;
        out[o + 3] = avgA * 255;
      }
    }
    return { w: this.w, h: this.h, data: out };
  }
  png() {
    return encodePng(this.downscale());
  }
}

// --- PNG / ICO -------------------------------------------------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng({ w, h, data }) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 4);
    raw[row] = 1; // filtro Sub
    for (let x = 0; x < w * 4; x++) {
      const left = x >= 4 ? data[y * w * 4 + x - 4] : 0;
      raw[row + 1 + x] = (data[y * w * 4 + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function encodeIco(pngs) {
  const header = Buffer.alloc(6 + pngs.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.png)]);
}

// --- Geometria da marca (mesma de public/icon.svg) -------------------------
function drawMark(canvas, cx, cy, size) {
  const u = size / 512;
  const X = (v) => cx + (v - 256) * u;
  const Y = (v) => cy + (v - 256) * u;
  const bars = [
    [96, 84, BLUE_DARK],
    [182, 146, BLUE],
    [268, 208, CYAN],
    [354, 270, GREEN],
  ];
  for (const [x, height, color] of bars) {
    const top = 392 - height;
    // Barra de sinal: topo arredondado, base reta alinhada.
    canvas.shape(
      [X(x), Y(top), X(x + 52), Y(392)],
      (px, py) => {
        const lx = (px - X(x)) / u;
        const ly = (py - Y(top)) / u;
        if (ly >= 26) return Math.max(-lx, lx - 52, ly - height) * u;
        return (Math.hypot(lx - 26, ly - 26) - 26) * u;
      },
      color,
    );
  }
  const segment = (x1, y1, x2, y2, width, color, alpha = 1) => {
    canvas.shape(
      [Math.min(X(x1), X(x2)) - width * u, Math.min(Y(y1), Y(y2)) - width * u,
       Math.max(X(x1), X(x2)) + width * u, Math.max(Y(y1), Y(y2)) + width * u],
      (px, py) => {
        const ax = X(x1), ay = Y(y1), bx = X(x2), by = Y(y2);
        const dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) - (width / 2) * u;
      },
      color,
      alpha,
    );
  };
  segment(82, 338, 430, 108, 34, [3, 12, 24], 0.35);
  segment(82, 330, 430, 100, 30, WHITE);
  const circle = (x, y, r, color, alpha = 1) =>
    canvas.shape([X(x - r), Y(y - r), X(x + r), Y(y + r)],
      (px, py) => Math.hypot(px - X(x), py - Y(y)) - r * u, color, alpha);
  const ring = (x, y, r, width, color, alpha = 1) =>
    canvas.shape([X(x - r - width), Y(y - r - width), X(x + r + width), Y(y + r + width)],
      (px, py) => Math.abs(Math.hypot(px - X(x), py - Y(y)) - r * u) - (width / 2) * u, color, alpha);
  for (const [radius, alpha] of [[44, 0.59], [64, 0.31]]) {
    canvas.shape(
      [X(430 - radius - 6), Y(100 - radius - 6), X(430 + radius + 6), Y(100 + radius + 6)],
      (px, py) => {
        const dx = (px - X(430)) / u;
        const dy = (py - Y(100)) / u;
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < -78 || angle > 18) return 1e6;
        return (Math.abs(Math.hypot(dx, dy) - radius) - 5) * u;
      },
      GREEN,
      alpha,
    );
  }
  circle(294, 190, 27, NAVY);
  ring(294, 190, 27, 11, GREEN);
  circle(294, 190, 9, WHITE);
  circle(430, 100, 24, GREEN);
  ring(430, 100, 24, 8, NAVY);
}

function icon(size, markScale = 1) {
  const canvas = new Canvas(size, size, size <= 512 ? 3 : 2);
  canvas.gradientBg();
  drawMark(canvas, size / 2, size / 2, size * markScale);
  return canvas;
}
function lockup(width, height, headline, subline, footer) {
  const canvas = new Canvas(width, height, 2);
  canvas.gradientBg();
  const mark = Math.min(height * 0.78, width * 0.34);
  drawMark(canvas, mark * 0.62, height / 2, mark);
  const x = mark * 1.18;
  canvas.text("Sinal", x, height * 0.20 + height * 0.24 * 0.78, height * 0.24, WHITE, { font: "display" });
  canvas.text("GROWTH INTELLIGENCE", x + 4, height * 0.47 + height * 0.055 * 0.78, height * 0.055, GREEN,
    { font: "bold", spacing: height * 0.012 });
  canvas.text(headline, x + 4, height * 0.58 + height * 0.062 * 0.78, height * 0.062, WHITE);
  if (subline) canvas.text(subline, x + 4, height * 0.68 + height * 0.062 * 0.78, height * 0.062, MUTED);
  if (footer) canvas.text(footer, x + 4, height * 0.86 + height * 0.04 * 0.78, height * 0.04, MUTED);
  return canvas;
}
function splash(width, height) {
  const canvas = new Canvas(width, height, 2);
  canvas.gradientBg();
  const mark = Math.min(width, height) * 0.52;
  drawMark(canvas, width / 2, height * 0.40, mark);
  const nameSize = Math.min(width, height) * 0.13;
  canvas.text("Sinal", width / 2, height * 0.58 + nameSize * 0.78, nameSize, WHITE,
    { font: "display", align: "center" });
  const tagSize = Math.min(width, height) * 0.032;
  canvas.text("GROWTH INTELLIGENCE", width / 2, height * 0.68 + tagSize * 0.78, tagSize, GREEN,
    { font: "bold", spacing: tagSize * 0.22, align: "center" });
  return canvas;
}
function logoPng(darkText) {
  const canvas = new Canvas(1200, 360, 2);
  drawMark(canvas, 180, 180, 340);
  canvas.text("Sinal", 380, 62 + 150 * 0.78, 150, darkText ? NAVY : WHITE, { font: "display" });
  canvas.text("GROWTH INTELLIGENCE", 386, 238 + 42 * 0.78, 42, darkText ? BLUE : GREEN,
    { font: "bold", spacing: 9 });
  return canvas;
}
function brandSheet() {
  const canvas = new Canvas(1600, 1000, 2);
  canvas.solidBg(PAPER);
  canvas.text("Sinal · identidade própria", 72, 54 + 58 * 0.78, 58, NAVY, { font: "bold" });
  canvas.text("Barras de sinal + linha de decisão + nó no pico. Sem o M da Micheleto Company.",
    72, 132 + 30 * 0.78, 30, INK);
  canvas.paste(icon(420), 72, 220, 420, 420);
  [192, 96, 48, 32, 16].forEach((size, i) => {
    const x = 560 + i * 205;
    canvas.paste(icon(size), x, 220, 160, 160);
    canvas.text(`${size}px`, x + 80, 398 + 24 * 0.78, 24, NAVY, { font: "bold", align: "center" });
  });
  const panel = new Canvas(1456, 300, 2);
  panel.gradientBg();
  canvas.paste(panel, 72, 650, 1456, 300);
  drawMark(canvas, 250, 800, 260);
  canvas.text("Sinal", 410, 700 + 118 * 0.78, 118, WHITE, { font: "display" });
  canvas.text("GROWTH INTELLIGENCE", 416, 842 + 36 * 0.78, 36, GREEN, { font: "bold", spacing: 4 });
  [["Azul profundo #07182E", NAVY], ["Azul sinal #1D6FE0", BLUE],
   ["Ciano #22B8CF", CYAN], ["Verde leve #7FE3B1", GREEN]].forEach(([name, color], i) => {
    const x = 920;
    const y = 678 + i * 62;
    canvas.shape([x, y, x + 44, y + 44], (px, py) => {
      const dx = Math.max(x + 10 - px, 0, px - (x + 34));
      const dy = Math.max(y + 10 - py, 0, py - (y + 34));
      return Math.hypot(dx, dy) - 10;
    }, color);
    canvas.text(name, x + 60, y + 6 + 27 * 0.78, 27, WHITE);
  });
  return canvas;
}

mkdirSync(BRAND, { recursive: true });
const write = (file, canvas) => writeFileSync(file, canvas.png());
write(path.join(PUBLIC, "icon-512.png"), icon(512));
write(path.join(PUBLIC, "icon-192.png"), icon(192));
write(path.join(PUBLIC, "icon-maskable-512.png"), icon(512, 0.8));
write(path.join(PUBLIC, "apple-touch-icon.png"), icon(180));
writeFileSync(
  path.join(PUBLIC, "favicon.ico"),
  encodeIco([16, 32, 48, 64, 128, 256].map((size) => ({ size, png: icon(size).png() }))),
);
write(path.join(PUBLIC, "og-image.png"),
  lockup(1200, 630, "Onde manter, onde cortar", "e o que testar no Growth.",
    "Produto da Micheleto Company · produção aberta"));
write(path.join(BRAND, "feature-graphic.png"),
  lockup(1024, 500, "Onde manter, onde cortar", "e o que testar no Growth.", ""));
for (const [w, h] of [[750, 1334], [1170, 2532], [1290, 2796], [1536, 2048]]) {
  write(path.join(PUBLIC, `splash-${w}x${h}.png`), splash(w, h));
}
{
  const mark = new Canvas(1024, 1024, 2);
  drawMark(mark, 512, 512, 1024);
  write(path.join(BRAND, "sinal-mark.png"), mark);
}
write(path.join(BRAND, "sinal-logo-dark-bg.png"), logoPng(false));
write(path.join(BRAND, "sinal-logo-light-bg.png"), logoPng(true));
write(path.join(BRAND, "sinal-brand-sheet.png"), brandSheet());
console.log("Identidade do Sinal gerada em public/ e public/brand/");
