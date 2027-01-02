import { Texture } from 'pixi.js';
import type { CueSkin } from '../core/types.ts';

export const CUE_LOGIC_LENGTH = 398;
export const CUE_LOGIC_HEIGHT = 24;
export const TRIDENT_LOGIC_HEIGHT = 52;

const textureCache = new Map<string, Texture>();
const previewUrlCache = new Map<string, string>();

/**
 * Generates an anime-grade Poseidon Trident cue stick where the CENTER PRONG
 * extends significantly farther forward (x = 0) to strike the cue ball accurately.
 */
function buildTridentCanvas(_skin: CueSkin, scale = 3): HTMLCanvasElement {
  const L = CUE_LOGIC_LENGTH;
  const H = TRIDENT_LOGIC_HEIGHT;
  const halfH = H * 0.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(L * scale);
  canvas.height = Math.ceil(H * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(0, halfH);

  // Subtle ambient aqua aura around the trident head
  const aura = ctx.createRadialGradient(40, 0, 4, 40, 0, 52);
  aura.addColorStop(0, 'rgba(56, 242, 255, 0.34)');
  aura.addColorStop(0.55, 'rgba(56, 242, 255, 0.12)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(40, 0, 52, 0, Math.PI * 2);
  ctx.fill();

  // 1. Long slender glowing aquamarine & gold ocean shaft (74..394)
  const shaftGrad = ctx.createLinearGradient(0, -7, 0, 7);
  shaftGrad.addColorStop(0, '#0a2d40');
  shaftGrad.addColorStop(0.28, '#53e8ff');
  shaftGrad.addColorStop(0.52, '#167d9e');
  shaftGrad.addColorStop(0.82, '#0b3c54');
  shaftGrad.addColorStop(1, '#04141f');
  ctx.beginPath();
  ctx.moveTo(74, -4.0);
  ctx.lineTo(384, -7.2);
  ctx.lineTo(394, -5.0);
  ctx.lineTo(394, 5.0);
  ctx.lineTo(384, 7.2);
  ctx.lineTo(74, 4.0);
  ctx.closePath();
  ctx.fillStyle = shaftGrad;
  ctx.fill();
  ctx.strokeStyle = '#04121b';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Luminous aqua energy vein running along center of shaft
  ctx.strokeStyle = 'rgba(124, 247, 255, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(82, 0);
  ctx.lineTo(372, 0);
  ctx.stroke();

  // Golden spiral filigree wraps along the handle & mid-shaft
  ctx.strokeStyle = '#f5c856';
  ctx.lineWidth = 1.65;
  for (let wx = 92; wx <= 364; wx += 18) {
    ctx.beginPath();
    ctx.moveTo(wx, -5.4);
    ctx.quadraticCurveTo(wx + 6, 0, wx + 2, 5.6);
    ctx.stroke();
  }

  // Ornate dark-leather & gold wrap band (278..354)
  ctx.fillStyle = 'rgba(6, 26, 40, 0.88)';
  ctx.fillRect(278, -5.8, 76, 11.6);
  ctx.strokeStyle = '#f5c856';
  ctx.lineWidth = 1.05;
  for (let x = 282; x < 352; x += 6.5) {
    ctx.beginPath();
    ctx.moveTo(x, -5.8);
    ctx.lineTo(x + 3.2, 5.8);
    ctx.moveTo(x + 3.2, -5.8);
    ctx.lineTo(x, 5.8);
    ctx.stroke();
  }

  // Sea-crystal pommel butt cap (378..397)
  const pomGrad = ctx.createLinearGradient(378, -8, 396, 8);
  pomGrad.addColorStop(0, '#fff2b2');
  pomGrad.addColorStop(0.5, '#f5c856');
  pomGrad.addColorStop(1, '#8c6316');
  ctx.fillStyle = pomGrad;
  ctx.fillRect(378, -7.8, 7, 15.6);
  ctx.beginPath();
  ctx.moveTo(385, -6.5);
  ctx.lineTo(397, 0);
  ctx.lineTo(385, 6.5);
  ctx.closePath();
  ctx.fillStyle = '#38f2ff';
  ctx.fill();
  ctx.strokeStyle = '#e0ffff';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // 2. Sculpted Golden Wave Crossguard & Center Aquamarine Gem (58..82)
  const goldGrad = ctx.createLinearGradient(0, -22, 0, 22);
  goldGrad.addColorStop(0, '#fff6c7');
  goldGrad.addColorStop(0.32, '#f5c856');
  goldGrad.addColorStop(0.65, '#c99322');
  goldGrad.addColorStop(1, '#7a5410');

  ctx.beginPath();
  ctx.moveTo(78, -5.5);
  ctx.quadraticCurveTo(66, -18, 52, -19.5);
  ctx.lineTo(24, -14.5); // Shorter top side prong tip!
  ctx.lineTo(38, -11.5);
  ctx.quadraticCurveTo(54, -12, 60, -4.5);
  ctx.lineTo(60, 4.5);
  ctx.quadraticCurveTo(54, 12, 38, 11.5);
  ctx.lineTo(24, 14.5); // Shorter bottom side prong tip!
  ctx.lineTo(52, 19.5);
  ctx.quadraticCurveTo(66, 18, 78, 5.5);
  ctx.closePath();
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.strokeStyle = '#3d2807';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Glowing cyan crystal blades coating the two shorter side prongs
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(22, dir * 14.8);
    ctx.lineTo(39, dir * 17.5);
    ctx.lineTo(37, dir * 11.8);
    ctx.closePath();
    ctx.fillStyle = '#4ff6ff';
    ctx.fill();
    ctx.strokeStyle = '#e6ffff';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // 3. LONG CENTER SPEAR PRONG (x = 0..64) — clearly longest so tip x=0 acts as true cue tip!
  const spearGrad = ctx.createLinearGradient(0, -5, 64, 5);
  spearGrad.addColorStop(0, '#e8ffff');
  spearGrad.addColorStop(0.24, '#38f2ff');
  spearGrad.addColorStop(0.55, '#f5c856');
  spearGrad.addColorStop(1, '#fff3b8');
  ctx.beginPath();
  ctx.moveTo(0.5, 0); // EXACT cue striking tip at x = 0!
  ctx.lineTo(15, -5.8);
  ctx.lineTo(19, -3.3);
  ctx.lineTo(64, -4.4);
  ctx.lineTo(64, 4.4);
  ctx.lineTo(19, 3.3);
  ctx.lineTo(15, 5.8);
  ctx.closePath();
  ctx.fillStyle = spearGrad;
  ctx.fill();
  ctx.strokeStyle = '#183647';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Sharp bright inner crystal ridge down the middle prong
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(1.5, 0);
  ctx.lineTo(60, 0);
  ctx.stroke();

  // Radiant Aquamarine Core Gem set at the trident crown
  ctx.beginPath();
  ctx.moveTo(68, -6.2);
  ctx.lineTo(75.5, 0);
  ctx.lineTo(68, 6.2);
  ctx.lineTo(60.5, 0);
  ctx.closePath();
  ctx.fillStyle = '#22eeff';
  ctx.fill();
  ctx.strokeStyle = '#fff8cf';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(67.2, -1.8, 1.8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  return canvas;
}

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

  // 1. Real Layered Pigskin Tip (0..7) + Red/Black Fiber Pad + Master-Chalk Dust Crown
  traceSegment(0, ferruleStart);
  ctx.fillStyle = skin.leatherTipColor;
  ctx.fill();

  // Compressed dark pigskin laminations (6-8 ply Kamui/Moori style)
  for (let lx = 2.0; lx < ferruleStart - 1.2; lx += 1.05) {
    ctx.strokeStyle =
      Math.round(lx * 2) % 2 === 0 ? 'rgba(0, 0, 0, 0.42)' : 'rgba(210, 175, 130, 0.16)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(lx, -5);
    ctx.lineTo(lx, 5);
    ctx.stroke();
  }

  // Classic thin red/black fiber pad between leather tip & ferrule
  ctx.fillStyle = '#4f1b17';
  ctx.fillRect(ferruleStart - 1.2, -5, 1.0, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(ferruleStart - 0.3, -5, 0.4, 10);

  // Subtle dusty blue chalk crown concentrated on the striking face (realistic, not neon!)
  const chalkGrad = ctx.createRadialGradient(0.9, 0, 0.3, 1.6, 0, 3.8);
  chalkGrad.addColorStop(0, skin.tipColor);
  chalkGrad.addColorStop(0.55, `${skin.tipColor}88`);
  chalkGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = chalkGrad;
  ctx.fillRect(0, -4, 4.4, 8);

  // Micro-scuffed suede leather edge texture
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(186, 214, 232, 0.22)' : 'rgba(15, 8, 4, 0.28)';
    ctx.fillRect(0.6 + rand() * 5.0, (rand() - 0.5) * 5.2, 0.65, 0.55);
  }

  // 2. Turned Bone-Ivory / Juma Ferrule (7..18)
  traceSegment(ferruleStart, ferruleEnd);
  const ferGrad = ctx.createLinearGradient(0, -4, 0, 4);
  ferGrad.addColorStop(0, '#cfc5b2');
  ferGrad.addColorStop(0.28, '#f5eee0');
  ferGrad.addColorStop(0.52, '#e6dcc9');
  ferGrad.addColorStop(0.84, '#b8ac98');
  ferGrad.addColorStop(1, '#847967');
  ctx.fillStyle = ferGrad;
  ctx.fill();

  // Subtle turned-lathe micro-banding on ferrule
  ctx.strokeStyle = 'rgba(110, 96, 76, 0.14)';
  ctx.lineWidth = 0.45;
  for (const fx of [9.5, 12.2, 14.8]) {
    ctx.beginPath();
    ctx.moveTo(fx, -4);
    ctx.lineTo(fx, 4);
    ctx.stroke();
  }

  // Faint chalk smudge right at ferrule lip from repeated chalking
  const smudge = ctx.createLinearGradient(ferruleStart, 0, ferruleStart + 5.5, 0);
  smudge.addColorStop(0, `${skin.tipColor}48`);
  smudge.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = smudge;
  ctx.fillRect(ferruleStart, -4, 5.5, 8);

  // Crisp dark ferrule-to-shaft glue seam
  ctx.fillStyle = 'rgba(32, 20, 10, 0.62)';
  ctx.fillRect(ferruleEnd - 0.65, -5, 0.75, 10);

  // 3. Seasoned Hard-Rock / Birdseye Maple Shaft (18..224)
  traceSegment(ferruleEnd, collarStart);
  const shaftGrad = ctx.createLinearGradient(0, -5, 0, 5);
  shaftGrad.addColorStop(0, shadeHex(skin.shaftColor, -0.26));
  shaftGrad.addColorStop(0.26, shadeHex(skin.shaftColor, 0.16));
  shaftGrad.addColorStop(0.46, shadeHex(skin.shaftColor, 0.06));
  shaftGrad.addColorStop(0.76, shadeHex(skin.shaftColor, -0.18));
  shaftGrad.addColorStop(1, shadeHex(skin.shaftColor, -0.44));
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  // Organic longitudinal maple grain rays + subtle cathedral arches
  for (let i = 0; i < 13; i++) {
    const baseY = -4.6 + i * 0.78;
    ctx.strokeStyle =
      i % 3 === 0
        ? 'rgba(84, 48, 18, 0.18)'
        : i % 2 === 0
          ? 'rgba(110, 68, 28, 0.10)'
          : 'rgba(255, 240, 210, 0.11)';
    ctx.lineWidth = i % 3 === 0 ? 0.65 : 0.45;
    ctx.beginPath();
    ctx.moveTo(ferruleEnd, baseY);
    for (let x = ferruleEnd; x <= collarStart; x += 22) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.042 + i * 1.9) * 0.42);
    }
    ctx.stroke();
  }

  // Subtle birdseye maple speckles along the shaft
  for (let i = 0; i < 24; i++) {
    const bx = ferruleEnd + 14 + rand() * (collarStart - ferruleEnd - 24);
    const by = (rand() - 0.5) * 6.8;
    ctx.fillStyle = 'rgba(92, 52, 20, 0.16)';
    ctx.beginPath();
    ctx.ellipse(bx, by, 1.3 + rand() * 1.1, 0.45 + rand() * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Natural seasoned chalk-bluing patina along bridge stroke zone (18..105)
  const wearGrad = ctx.createLinearGradient(ferruleEnd, 0, 108, 0);
  wearGrad.addColorStop(0, 'rgba(60, 88, 108, 0.24)');
  wearGrad.addColorStop(0.32, 'rgba(82, 68, 52, 0.13)');
  wearGrad.addColorStop(0.7, 'rgba(82, 68, 52, 0.05)');
  wearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wearGrad;
  ctx.fillRect(ferruleEnd, -6, 92, 12);

  // 4. Brushed Metallic Piloted Joint Collar + Twin Railroad Stitch Ringwork (224..240)
  traceSegment(collarStart, collarEnd);
  const colGrad = ctx.createLinearGradient(0, -6, 0, 6);
  colGrad.addColorStop(0, shadeHex(skin.collarColor, -0.35));
  colGrad.addColorStop(0.18, shadeHex(skin.collarColor, 0.25));
  colGrad.addColorStop(0.32, shadeHex(skin.collarColor, 0.52));
  colGrad.addColorStop(0.46, shadeHex(skin.collarColor, -0.15));
  colGrad.addColorStop(0.68, skin.collarColor);
  colGrad.addColorStop(1, shadeHex(skin.collarColor, -0.56));
  ctx.fillStyle = colGrad;
  ctx.fill();

  // Phenolic black collar rings + fine silver/ivory railroad stitch dashes
  ctx.fillStyle = '#0d0f13';
  ctx.fillRect(collarStart, -7, 2.8, 14);
  ctx.fillRect(collarStart + 7.4, -7, 1.3, 14);
  ctx.fillRect(collarEnd - 3.2, -7, 3.2, 14);
  ctx.fillStyle = 'rgba(244, 236, 214, 0.72)';
  for (let ry = -4.5; ry <= 4.5; ry += 2.2) {
    ctx.fillRect(collarStart + 0.8, ry, 1.2, 0.8);
    ctx.fillRect(collarEnd - 2.2, ry, 1.2, 0.8);
  }

  // 5. Forearm Hardwood with Classic Hand-Spliced 4-Point Veneer Daggers (240..294)
  traceSegment(collarEnd, forearmEnd);
  const buttGrad = ctx.createLinearGradient(0, -8, 0, 8);
  buttGrad.addColorStop(0, shadeHex(skin.buttColor, -0.28));
  buttGrad.addColorStop(0.28, shadeHex(skin.buttColor, 0.20));
  buttGrad.addColorStop(0.55, skin.buttColor);
  buttGrad.addColorStop(1, skin.woodDark);
  ctx.fillStyle = buttGrad;
  ctx.fill();

  // Fine hardwood grain pores on forearm
  for (let i = 0; i < 9; i++) {
    const gy = -5.6 + i * 1.4;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 224, 186, 0.06)' : 'rgba(10, 5, 2, 0.22)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(collarEnd, gy);
    ctx.quadraticCurveTo(266, gy + (rand() - 0.5) * 1.5, forearmEnd, gy);
    ctx.stroke();
  }

  // Classic multi-layer mitered veneer points (outer dark -> maple -> accent -> inner ebony)
  const drawPoint = (yCenter: number, spread: number) => {
    const layers: Array<[number, number, string]> = [
      [244, 1.0, '#0d0907'],
      [246.5, 0.82, skin.veneerColor],
      [249.5, 0.66, shadeHex(skin.collarColor, 0.1)],
      [252.5, 0.50, skin.pointColor],
    ];
    for (const [tipPtX, scaleY, color] of layers) {
      ctx.beginPath();
      ctx.moveTo(tipPtX, yCenter);
      ctx.lineTo(forearmEnd, yCenter - spread * scaleY);
      ctx.lineTo(forearmEnd, yCenter + spread * scaleY);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
  };
  drawPoint(0, 3.15);
  drawPoint(-5.3, 2.25);
  drawPoint(5.3, 2.25);

  // Decorative brass/ivory collar ring entering the grip wrap
  drawRingBand(ctx, forearmEnd - 2.6, 2.8, skin.collarColor);

  // 6. Tactile Handle / Pressed Irish-Linen or Stitched Leather Wrap (294..356)
  traceSegment(forearmEnd, wrapEnd);
  const wrapGrad = ctx.createLinearGradient(0, -8, 0, 8);
  wrapGrad.addColorStop(0, shadeHex(skin.wrapColor, -0.3));
  wrapGrad.addColorStop(0.28, shadeHex(skin.wrapColor, 0.16));
  wrapGrad.addColorStop(0.6, skin.wrapColor);
  wrapGrad.addColorStop(1, '#070504');
  ctx.fillStyle = wrapGrad;
  ctx.fill();

  if (skin.wrapStyle === 'linen') {
    // Tightly wound Irish linen cord texture
    for (let x = forearmEnd + 1; x < wrapEnd; x += 1.65) {
      ctx.strokeStyle =
        Math.round(x * 2) % 2 === 0 ? 'rgba(255, 240, 220, 0.12)' : 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x + 0.55, 8);
      ctx.stroke();
    }
  } else {
    // Real pebble-grain leather wrap with subtle center seam stitch
    for (let i = 0; i < 260; i++) {
      const px = forearmEnd + 1 + rand() * (wrapEnd - forearmEnd - 2);
      const py = (rand() - 0.5) * 13;
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(255, 242, 224, 0.07)' : 'rgba(0, 0, 0, 0.30)';
      ctx.fillRect(px, py, 1.15, 0.95);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 0.7;
    ctx.setLineDash([2.0, 2.0]);
    ctx.beginPath();
    ctx.moveTo(forearmEnd + 2, 2.6);
    ctx.lineTo(wrapEnd - 2, 2.6);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Subtle hand-worn palm polish near center of wrap
  const palmGrad = ctx.createRadialGradient(325, -1, 2, 325, -1, 24);
  palmGrad.addColorStop(0, 'rgba(255, 240, 214, 0.08)');
  palmGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = palmGrad;
  ctx.fillRect(forearmEnd, -8, wrapEnd - forearmEnd, 16);

  // Twin brass/ivory trim ring leaving the grip wrap
  drawRingBand(ctx, wrapEnd, 2.8, skin.collarColor);

  // 7. Butt Sleeve (356..387) with Classic Mother-of-Pearl Diamond Inlays & Hoppe Ring
  traceSegment(wrapEnd, sleeveEnd);
  const sleeveGrad = ctx.createLinearGradient(0, -8, 0, 8);
  sleeveGrad.addColorStop(0, shadeHex(skin.buttColor, -0.28));
  sleeveGrad.addColorStop(0.28, shadeHex(skin.buttColor, 0.20));
  sleeveGrad.addColorStop(0.58, skin.buttColor);
  sleeveGrad.addColorStop(1, skin.woodDark);
  ctx.fillStyle = sleeveGrad;
  ctx.fill();

  // Mother-of-pearl / brass diamond inlays framed by crisp dark miter edge
  for (const dx of [366, 376]) {
    ctx.beginPath();
    ctx.moveTo(dx - 3.6, 0);
    ctx.lineTo(dx, -2.85);
    ctx.lineTo(dx + 3.6, 0);
    ctx.lineTo(dx, 2.85);
    ctx.closePath();
    ctx.fillStyle = '#0d0907';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(dx - 2.9, 0);
    ctx.lineTo(dx, -2.2);
    ctx.lineTo(dx + 2.9, 0);
    ctx.lineTo(dx, 2.2);
    ctx.closePath();
    ctx.fillStyle = skin.inlayColor;
    ctx.fill();
  }

  // Classic bone-ivory Hoppe butt ring
  drawRingBand(ctx, sleeveEnd - 4.2, 3.2, '#efe5cf');

  // 8. Ribbed Matte Black Rubber Bumper (387..396) with recessed bolt shadow
  traceSegment(sleeveEnd, bumperEnd + 2);
  const bmpGrad = ctx.createLinearGradient(0, -8, 0, 8);
  bmpGrad.addColorStop(0, '#1f2228');
  bmpGrad.addColorStop(0.32, '#353a42');
  bmpGrad.addColorStop(0.68, '#13151a');
  bmpGrad.addColorStop(1, '#07080a');
  ctx.fillStyle = bmpGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.lineWidth = 0.7;
  for (const rx of [390.5, 393]) {
    ctx.beginPath();
    ctx.moveTo(rx, -7.5);
    ctx.lineTo(rx, 7.5);
    ctx.stroke();
  }

  // 9. Realistic Satin Oil-Rubbed Cylindrical Shading (warm overhead lamp ridge)
  const clearcoat = ctx.createLinearGradient(0, -8, 0, 8);
  clearcoat.addColorStop(0, 'rgba(0, 0, 0, 0.22)');
  clearcoat.addColorStop(0.24, 'rgba(255, 246, 224, 0.22)');
  clearcoat.addColorStop(0.38, 'rgba(255, 246, 224, 0.04)');
  clearcoat.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
  clearcoat.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
  ctx.fillStyle = clearcoat;
  ctx.fillRect(ferruleStart, -9, sleeveEnd - ferruleStart, 18);

  ctx.restore();

  // Crisp subtle silhouette outline so the cue grounds sharply over every felt color
  ctx.save();
  traceFullSilhouette();
  ctx.strokeStyle = 'rgba(6, 4, 3, 0.68)';
  ctx.lineWidth = 0.75;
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

export function getCueLogicHeight(skin: CueSkin): number {
  return skin.style === 'trident' ? TRIDENT_LOGIC_HEIGHT : CUE_LOGIC_HEIGHT;
}

export function getCueTexture(skin: CueSkin): Texture {
  let tex = textureCache.get(skin.id);
  if (!tex) {
    const canvas =
      skin.style === 'trident'
        ? buildTridentCanvas(skin, 3)
        : buildCueCanvas(skin, 3);
    tex = Texture.from(canvas);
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
    const canvas =
      skin.style === 'trident'
        ? buildTridentCanvas(skin, 2)
        : buildCueCanvas(skin, 2);
    url = canvas.toDataURL('image/png');
    previewUrlCache.set(skin.id, url);
  }
  return url;
}
