import { Texture } from 'pixi.js';
import type { CueSkin } from '../core/types.ts';

export const CUE_LOGIC_LENGTH = 398;
export const CUE_LOGIC_HEIGHT = 24;

const textureCache = new Map<string, Texture>();
const previewUrlCache = new Map<string, string>();

/**
 * Generates a high-resolution (2x) procedural offscreen canvas resembling a real
 * handcrafted 2.5D wooden billiard cue stick:
 * - Domed worn layered pigskin tip with chalk dust patina
 * - Ivory/Juma ferrule with cylindrical shading
 * - Hard-rock maple shaft with longitudinal grain & subtle tip chalk-wear
 * - Metallic joint collar with twin decorative phenolic/brass ringwork
 * - Classic forearm with 4 tapered veneer dagger points
 * - Tactile Irish-linen or stitched pebble-leather grip wrap
 * - Butt sleeve with mother-of-pearl / brass diamond inlays & Hoppe ring
 * - Molded black rubber bumper & continuous 2.5D clearcoat specular highlight
 */
function buildCueCanvas(skin: CueSkin, scale = 2): HTMLCanvasElement {
  const L = CUE_LOGIC_LENGTH;
  const H = CUE_LOGIC_HEIGHT;
  const halfH = H * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(L * scale);
  canvas.height = Math.ceil(H * scale);
  const ctx = canvas.getContext('2d')!;

  ctx.scale(scale, scale);
  ctx.translate(0, halfH);

  // Cue half-width taper function: slender tip (2.8px) -> thicker butt (7.4px)
  const tipX = 0;
  const ferruleStart = 7;
  const ferruleEnd = 18;
  const collarStart = 224;
  const collarEnd = 240;
  const forearmEnd = 294;
  const wrapEnd = 356;
  const sleeveEnd = 387;
  const bumperEnd = 396;

  const halfWidthAt = (x: number): number => {
    if (x <= ferruleEnd) return 2.8 + (x / ferruleEnd) * 0.35;
    if (x <= collarStart) {
      const t = (x - ferruleEnd) / (collarStart - ferruleEnd);
      return 3.15 + t * 1.65;
    }
    if (x <= bumperEnd) {
      const t = (x - collarStart) / (bumperEnd - collarStart);
      return 4.8 + t * 2.5;
    }
    return 7.3;
  };

  const traceSegment = (x1: number, x2: number) => {
    const r1 = halfWidthAt(x1);
    const r2 = halfWidthAt(x2);
    ctx.beginPath();
    ctx.moveTo(x1, -r1);
    ctx.lineTo(x2, -r2);
    ctx.lineTo(x2, r2);
    ctx.lineTo(x1, r1);
    ctx.closePath();
  };

  // Deterministic pseudo-random helper for consistent wood grain & chalk wear
  let seed = skin.id.charCodeAt(0) * 197 + skin.id.charCodeAt(1) * 31;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Full cue outer silhouette clip (tip dome to rounded rubber bumper)
  const traceFullSilhouette = () => {
    const rTip = halfWidthAt(ferruleStart);
    const rB = halfWidthAt(sleeveEnd);
    ctx.beginPath();
    // Rounded worn domed leather tip at x = 0..ferruleStart
    ctx.moveTo(ferruleStart, -rTip);
    ctx.quadraticCurveTo(tipX + 0.5, -rTip * 0.96, tipX + 0.6, 0);
    ctx.quadraticCurveTo(tipX + 0.5, rTip * 0.96, ferruleStart, rTip);
    // Straight tapered body
    ctx.lineTo(sleeveEnd, rB);
    // Rounded rubber bumper
    ctx.lineTo(bumperEnd - 3, rB - 0.1);
    ctx.quadraticCurveTo(bumperEnd + 1.5, rB - 0.4, bumperEnd + 1.2, 0);
    ctx.quadraticCurveTo(bumperEnd + 1.5, -rB + 0.4, bumperEnd - 3, -rB + 0.1);
    ctx.lineTo(sleeveEnd, -rB);
    ctx.closePath();
  };

  ctx.save();
  traceFullSilhouette();
  ctx.clip();

  // 1. Worn Layered Leather Tip (0..7) with chalk-dusted striking dome
  traceSegment(0, ferruleStart);
  ctx.fillStyle = skin.leatherTipColor;
  ctx.fill();

  // Fine compressed pigskin laminations
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 0.7;
  for (const lx of [3.2, 5.1]) {
    ctx.beginPath();
    ctx.moveTo(lx, -5);
    ctx.lineTo(lx, 5);
    ctx.stroke();
  }

  // Worn powdery chalk coating along the domed tip crown
  const chalkGrad = ctx.createRadialGradient(1.2, 0, 0.5, 2.2, 0, 5.2);
  chalkGrad.addColorStop(0, skin.tipColor);
  chalkGrad.addColorStop(0.58, `${skin.tipColor}b8`);
  chalkGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = chalkGrad;
  ctx.fillRect(0, -5, 6.2, 10);

  // Subtle dusty chalk wear flecks on leather wall
  ctx.fillStyle = '#bae6fd';
  for (let i = 0; i < 12; i++) {
    ctx.globalAlpha = 0.18 + rand() * 0.25;
    ctx.fillRect(0.6 + rand() * 4.5, (rand() - 0.5) * 5.2, 0.8, 0.6);
  }
  ctx.globalAlpha = 1;

  // 2. Ivory / Juma Ferrule (7..18)
  traceSegment(ferruleStart, ferruleEnd);
  const ferGrad = ctx.createLinearGradient(0, -4, 0, 4);
  ferGrad.addColorStop(0, '#ded6c5');
  ferGrad.addColorStop(0.32, '#fffdf7');
  ferGrad.addColorStop(0.65, '#ece4d4');
  ferGrad.addColorStop(1, '#9d9381');
  ctx.fillStyle = ferGrad;
  ctx.fill();

  // Faint chalk smudge right at ferrule lip from repeated chalking
  const smudge = ctx.createLinearGradient(ferruleStart, 0, ferruleStart + 5, 0);
  smudge.addColorStop(0, `${skin.tipColor}55`);
  smudge.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = smudge;
  ctx.fillRect(ferruleStart, -4, 5, 8);

  // Thin crisp seam between ferrule and shaft
  ctx.fillStyle = 'rgba(40, 28, 16, 0.55)';
  ctx.fillRect(ferruleEnd - 0.7, -5, 0.9, 10);

  // 3. Hard-Rock Maple Shaft (18..224) with fine natural wood grain & chalk bluing wear
  traceSegment(ferruleEnd, collarStart);
  const shaftGrad = ctx.createLinearGradient(0, -5, 0, 5);
  shaftGrad.addColorStop(0, shadeHex(skin.shaftColor, -0.18));
  shaftGrad.addColorStop(0.32, shadeHex(skin.shaftColor, 0.24));
  shaftGrad.addColorStop(0.62, skin.shaftColor);
  shaftGrad.addColorStop(1, shadeHex(skin.shaftColor, -0.34));
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  // Longitudinal maple wood grain lines
  ctx.lineWidth = 0.65;
  for (let i = 0; i < 9; i++) {
    const baseY = -4.2 + i * 1.05;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(92, 54, 20, 0.14)' : 'rgba(255, 240, 210, 0.16)';
    ctx.beginPath();
    ctx.moveTo(ferruleEnd, baseY);
    for (let x = ferruleEnd; x <= collarStart; x += 26) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.045 + i * 1.7) * 0.45);
    }
    ctx.stroke();
  }

  // Subtle seasoned patina / chalk wear darkening near the bridge area (18..90)
  const wearGrad = ctx.createLinearGradient(ferruleEnd, 0, 92, 0);
  wearGrad.addColorStop(0, 'rgba(65, 92, 110, 0.20)');
  wearGrad.addColorStop(0.38, 'rgba(90, 72, 52, 0.10)');
  wearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wearGrad;
  ctx.fillRect(ferruleEnd, -6, 76, 12);

  // 4. Joint Collar & Classic Decorative Ringwork (224..240)
  traceSegment(collarStart, collarEnd);
  const colGrad = ctx.createLinearGradient(0, -6, 0, 6);
  colGrad.addColorStop(0, shadeHex(skin.collarColor, -0.25));
  colGrad.addColorStop(0.3, shadeHex(skin.collarColor, 0.42));
  colGrad.addColorStop(0.6, skin.collarColor);
  colGrad.addColorStop(1, shadeHex(skin.collarColor, -0.46));
  ctx.fillStyle = colGrad;
  ctx.fill();

  // Twin phenolic black accent rings framing the joint screw line
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(collarStart, -7, 2.2, 14);
  ctx.fillRect(collarStart + 7.2, -7, 1.4, 14);
  ctx.fillRect(collarEnd - 2.4, -7, 2.4, 14);

  // 5. Forearm Hardwood with Classic 4-Point Inlaid Veneer Daggers (240..294)
  traceSegment(collarEnd, forearmEnd);
  const buttGrad = ctx.createLinearGradient(0, -8, 0, 8);
  buttGrad.addColorStop(0, shadeHex(skin.buttColor, -0.22));
  buttGrad.addColorStop(0.3, shadeHex(skin.buttColor, 0.26));
  buttGrad.addColorStop(0.62, skin.buttColor);
  buttGrad.addColorStop(1, skin.woodDark);
  ctx.fillStyle = buttGrad;
  ctx.fill();

  // Hardwood grain streaks on forearm
  ctx.strokeStyle = 'rgba(255, 225, 190, 0.08)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 6; i++) {
    const gy = -5 + i * 2;
    ctx.beginPath();
    ctx.moveTo(collarEnd, gy);
    ctx.quadraticCurveTo(266, gy + (rand() - 0.5) * 1.4, forearmEnd, gy);
    ctx.stroke();
  }

  // Classic inlaid dagger points pointing toward the shaft (visible on top & bottom edges + center!)
  const drawPoint = (yCenter: number, spread: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(246, yCenter);
    ctx.lineTo(forearmEnd, yCenter - spread);
    ctx.lineTo(forearmEnd, yCenter + spread);
    ctx.closePath();
    ctx.fillStyle = skin.veneerColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(252, yCenter);
    ctx.lineTo(forearmEnd, yCenter - spread * 0.68);
    ctx.lineTo(forearmEnd, yCenter + spread * 0.68);
    ctx.closePath();
    ctx.fillStyle = skin.pointColor;
    ctx.fill();
    ctx.restore();
  };
  drawPoint(0, 3.0);
  drawPoint(-5.2, 2.1);
  drawPoint(5.2, 2.1);

  // Decorative brass/ivory collar ring entering the grip wrap
  drawRingBand(ctx, forearmEnd - 2.5, 2.8, skin.collarColor);

  // 6. Tactile Handle / Grip Wrap (294..356)
  traceSegment(forearmEnd, wrapEnd);
  const wrapGrad = ctx.createLinearGradient(0, -8, 0, 8);
  wrapGrad.addColorStop(0, shadeHex(skin.wrapColor, -0.25));
  wrapGrad.addColorStop(0.32, shadeHex(skin.wrapColor, 0.22));
  wrapGrad.addColorStop(0.65, skin.wrapColor);
  wrapGrad.addColorStop(1, '#080605');
  ctx.fillStyle = wrapGrad;
  ctx.fill();

  if (skin.wrapStyle === 'linen') {
    // Irish linen wrap fine wound cord texture
    ctx.strokeStyle = 'rgba(255, 240, 220, 0.14)';
    ctx.lineWidth = 0.65;
    for (let x = forearmEnd + 1; x < wrapEnd; x += 2.2) {
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x + 0.8, 8);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    for (let x = forearmEnd + 2; x < wrapEnd; x += 2.2) {
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x + 0.8, 8);
      ctx.stroke();
    }
  } else {
    // Stitched pebble-leather grip texture
    for (let i = 0; i < 190; i++) {
      const px = forearmEnd + 1 + rand() * (wrapEnd - forearmEnd - 2);
      const py = (rand() - 0.5) * 13;
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.26)';
      ctx.fillRect(px, py, 1.3, 1.1);
    }
    // Crisp seam stitching groove along center-bottom edge
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2.2, 2.2]);
    ctx.beginPath();
    ctx.moveTo(forearmEnd + 2, 2.5);
    ctx.lineTo(wrapEnd - 2, 2.5);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Twin brass/ivory trim ring leaving the grip wrap
  drawRingBand(ctx, wrapEnd, 2.8, skin.collarColor);

  // 7. Butt Sleeve (356..387) with Classic Diamond Inlays & Hoppe Ring
  traceSegment(wrapEnd, sleeveEnd);
  const sleeveGrad = ctx.createLinearGradient(0, -8, 0, 8);
  sleeveGrad.addColorStop(0, shadeHex(skin.buttColor, -0.22));
  sleeveGrad.addColorStop(0.3, shadeHex(skin.buttColor, 0.26));
  sleeveGrad.addColorStop(0.62, skin.buttColor);
  sleeveGrad.addColorStop(1, skin.woodDark);
  ctx.fillStyle = sleeveGrad;
  ctx.fill();

  // Mother-of-pearl / brass diamond inlays along sleeve
  ctx.fillStyle = skin.inlayColor;
  for (const dx of [366, 376]) {
    ctx.beginPath();
    ctx.moveTo(dx - 3.2, 0);
    ctx.lineTo(dx, -2.5);
    ctx.lineTo(dx + 3.2, 0);
    ctx.lineTo(dx, 2.5);
    ctx.closePath();
    ctx.fill();
  }

  // Classic ivory/brass Hoppe butt ring
  drawRingBand(ctx, sleeveEnd - 4.2, 3.2, '#f3ebd8');

  // 8. Molded Black Rubber Bumper (387..396)
  traceSegment(sleeveEnd, bumperEnd + 2);
  const bmpGrad = ctx.createLinearGradient(0, -8, 0, 8);
  bmpGrad.addColorStop(0, '#30343d');
  bmpGrad.addColorStop(0.35, '#474c57');
  bmpGrad.addColorStop(0.7, '#15181e');
  bmpGrad.addColorStop(1, '#090a0d');
  ctx.fillStyle = bmpGrad;
  ctx.fill();

  // 9. Continuous 2.5D Cylindrical Clearcoat Specular Highlight & Bottom Ambient Shading
  const clearcoat = ctx.createLinearGradient(0, -8, 0, 8);
  clearcoat.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
  clearcoat.addColorStop(0.24, 'rgba(255, 252, 240, 0.34)');
  clearcoat.addColorStop(0.38, 'rgba(255, 255, 255, 0.06)');
  clearcoat.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
  clearcoat.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  ctx.fillStyle = clearcoat;
  ctx.fillRect(ferruleStart, -9, sleeveEnd - ferruleStart, 18);

  ctx.restore();

  // Crisp subtle silhouette outline so the cue pops sharply against every felt color
  ctx.save();
  traceFullSilhouette();
  ctx.strokeStyle = 'rgba(8, 6, 5, 0.58)';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();

  return canvas;
}

function drawRingBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  metalColor: string,
): void {
  ctx.fillStyle = '#0d0f12';
  ctx.fillRect(x - 0.8, -9, width + 1.6, 18);
  const g = ctx.createLinearGradient(0, -8, 0, 8);
  g.addColorStop(0, shadeHex(metalColor, -0.2));
  g.addColorStop(0.32, shadeHex(metalColor, 0.4));
  g.addColorStop(0.7, metalColor);
  g.addColorStop(1, shadeHex(metalColor, -0.45));
  ctx.fillStyle = g;
  ctx.fillRect(x, -9, width, 18);
}

function shadeHex(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const f = 1 + amount;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  return `rgb(${r},${g},${b})`;
}

export function getCueTexture(skin: CueSkin): Texture {
  let tex = textureCache.get(skin.id);
  if (!tex) {
    tex = Texture.from(buildCueCanvas(skin, 2));
    textureCache.set(skin.id, tex);
  }
  return tex;
}

/**
 * Returns a crisp cached data URL showing the real procedural cue for Shop cards.
 */
export function getCuePreviewDataUrl(skin: CueSkin): string {
  let url = previewUrlCache.get(skin.id);
  if (!url) {
    url = buildCueCanvas(skin, 2).toDataURL('image/png');
    previewUrlCache.set(skin.id, url);
  }
  return url;
}
