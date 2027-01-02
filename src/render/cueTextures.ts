import { Texture } from 'pixi.js';
import type { CueSkin } from '../core/types.ts';

export const CUE_LOGIC_LENGTH = 398;
export const CUE_LOGIC_HEIGHT = 24;
export const TRIDENT_LOGIC_HEIGHT = 56;

const textureCache = new Map<string, Texture>();
const previewUrlCache = new Map<string, string>();

/**
 * Generates a realistic 2.5D forged Poseidon Trident cue stick inspired by
 * classical Greek naval bronze/steel weapons:
 * - Long straight central barbed spearhead (tip at x = 0.5 for exact cue alignment)
 * - Gracefully swept forward parallel outer tines (never splayed)
 * - Sculpted antique orichalcum-gold lyre crossbar with wave fillets & faceted aquamarine
 * - Brushed gunmetal/ebony shaft with spiral bronze wire inlay & pebble sharkskin wrap
 * - Counterweight conical bronze butt spike (sauroter)
 * - ZERO offscreen radial glow inside canvas bounds so no rectangular edge can ever clip!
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

  // Deterministic grain/micro-texture helper
  let seed = 4173;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Helper: 2.5D forged metallic double-edged barbed spearhead
  const drawForgedBlade = (
    tipX: number,
    yCenter: number,
    bladeLen: number,
    halfW: number,
    neckHalfW: number,
    barbBack: number,
    tilt = 0,
  ) => {
    ctx.save();
    ctx.translate(tipX, yCenter);
    ctx.rotate(tilt);

    const shoulderX = bladeLen * 0.68;
    const barbTipX = bladeLen * 0.86 + barbBack;
    const barbW = halfW * 1.12;

    // Upper sunlit facet (silver-steel catching zenith light)
    const upperGrad = ctx.createLinearGradient(0, -barbW, 0, 0);
    upperGrad.addColorStop(0, '#ffffff');
    upperGrad.addColorStop(0.28, '#dce7ef');
    upperGrad.addColorStop(0.75, '#95acb9');
    upperGrad.addColorStop(1, '#c9d7e0');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(bladeLen * 0.36, -halfW * 0.88, shoulderX, -halfW);
    ctx.lineTo(barbTipX, -barbW);
    ctx.lineTo(bladeLen, -neckHalfW);
    ctx.lineTo(bladeLen, 0);
    ctx.closePath();
    ctx.fillStyle = upperGrad;
    ctx.fill();

    // Lower shadowed facet (gunmetal ocean steel)
    const lowerGrad = ctx.createLinearGradient(0, 0, 0, barbW);
    lowerGrad.addColorStop(0, '#6e8390');
    lowerGrad.addColorStop(0.42, '#41535f');
    lowerGrad.addColorStop(0.82, '#222f38');
    lowerGrad.addColorStop(1, '#5d7482');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(bladeLen * 0.36, halfW * 0.88, shoulderX, halfW);
    ctx.lineTo(barbTipX, barbW);
    ctx.lineTo(bladeLen, neckHalfW);
    ctx.lineTo(bladeLen, 0);
    ctx.closePath();
    ctx.fillStyle = lowerGrad;
    ctx.fill();

    // Subtle Damascus aqua-steel glint along the blade fuller
    ctx.strokeStyle = 'rgba(130, 224, 240, 0.32)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(bladeLen * 0.25, -halfW * 0.24);
    ctx.quadraticCurveTo(bladeLen * 0.56, -halfW * 0.14, bladeLen * 0.88, -neckHalfW * 0.25);
    ctx.stroke();

    // Razor center ridge highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(1.2, 0);
    ctx.lineTo(bladeLen - 0.8, 0);
    ctx.stroke();

    // Crisp forged dark outer silhouette
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(bladeLen * 0.36, -halfW * 0.88, shoulderX, -halfW);
    ctx.lineTo(barbTipX, -barbW);
    ctx.lineTo(bladeLen, -neckHalfW);
    ctx.lineTo(bladeLen, neckHalfW);
    ctx.lineTo(barbTipX, barbW);
    ctx.quadraticCurveTo(shoulderX + 0.5, halfW * 0.96, shoulderX, halfW);
    ctx.quadraticCurveTo(bladeLen * 0.36, halfW * 0.88, 0, 0);
    ctx.closePath();
    ctx.strokeStyle = '#121b22';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.restore();
  };

  // Helper: turned antique bronze/gold ring collar
  const drawGoldCollar = (x: number, width: number, halfR: number) => {
    const g = ctx.createLinearGradient(0, -halfR, 0, halfR);
    g.addColorStop(0, '#4f3612');
    g.addColorStop(0.24, '#f5d988');
    g.addColorStop(0.42, '#c79232');
    g.addColorStop(0.7, '#875c18');
    g.addColorStop(1, '#312008');
    ctx.fillStyle = g;
    ctx.fillRect(x, -halfR, width, halfR * 2);
    ctx.strokeStyle = 'rgba(26, 16, 4, 0.7)';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(x, -halfR, width, halfR * 2);
    // Fine milled specular rib
    ctx.fillStyle = 'rgba(255, 248, 214, 0.55)';
    ctx.fillRect(x + width * 0.38, -halfR + 0.6, Math.max(0.7, width * 0.2), halfR * 0.85);
  };

  // =========================================================================
  // 1. REALISTIC BALANCED SHAFT (130..382)
  // =========================================================================
  const shaftStart = 130;
  const wrapStart = 278;
  const wrapEnd = 348;
  const capStart = 374;
  const spikeEnd = 396;

  const halfWidthAt = (x: number): number => {
    if (x <= 228) {
      const t = (x - shaftStart) / (228 - shaftStart);
      return 3.7 + t * 1.1;
    }
    if (x <= capStart) {
      const t = (x - 228) / (capStart - 228);
      return 4.8 + t * 2.1;
    }
    return 6.9;
  };

  const traceShaft = (x1: number, x2: number) => {
    const r1 = halfWidthAt(x1);
    const r2 = halfWidthAt(x2);
    ctx.beginPath();
    ctx.moveTo(x1, -r1);
    ctx.lineTo(x2, -r2);
    ctx.lineTo(x2, r2);
    ctx.lineTo(x1, r1);
    ctx.closePath();
  };

  // Seasoned dark sea-ebony & steel-slate hardwood shaft
  traceShaft(shaftStart, capStart);
  const shaftGrad = ctx.createLinearGradient(0, -7, 0, 7);
  shaftGrad.addColorStop(0, '#0c1821');
  shaftGrad.addColorStop(0.24, '#36586e');
  shaftGrad.addColorStop(0.45, '#1d3748');
  shaftGrad.addColorStop(0.76, '#0f202c');
  shaftGrad.addColorStop(1, '#060c11');
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  // Longitudinal wood/brushed-metal grain along the shaft
  ctx.save();
  traceShaft(shaftStart, capStart);
  ctx.clip();
  for (let i = 0; i < 12; i++) {
    const gy = -6.2 + i * 1.12;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(180, 218, 238, 0.10)' : 'rgba(2, 6, 10, 0.30)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(shaftStart, gy);
    for (let x = shaftStart; x <= capStart; x += 26) {
      ctx.lineTo(x, gy + Math.sin(x * 0.036 + i * 1.8) * 0.35);
    }
    ctx.stroke();
  }

  // Spiral antique-gold wire inlay winding cleanly around upper forearm (144..220)
  for (let wx = 148; wx <= 218; wx += 14) {
    const r = halfWidthAt(wx);
    ctx.strokeStyle = 'rgba(24, 15, 4, 0.65)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(wx + 1, -r - 0.5);
    ctx.quadraticCurveTo(wx + 6, 0, wx + 2.5, r + 0.5);
    ctx.stroke();

    ctx.strokeStyle = '#d4a244';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(wx, -r - 0.5);
    ctx.quadraticCurveTo(wx + 5, 0, wx + 1.5, r + 0.5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 245, 200, 0.5)';
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(wx, -r * 0.72);
    ctx.quadraticCurveTo(wx + 2.4, -r * 0.32, wx + 3.6, -r * 0.05);
    ctx.stroke();
  }

  // Tactile dark pebble-leather / sharkskin grip wrap (278..348)
  traceShaft(wrapStart, wrapEnd);
  const wrapGrad = ctx.createLinearGradient(0, -7, 0, 7);
  wrapGrad.addColorStop(0, '#070a0d');
  wrapGrad.addColorStop(0.28, '#262b33');
  wrapGrad.addColorStop(0.58, '#14171c');
  wrapGrad.addColorStop(1, '#040507');
  ctx.fillStyle = wrapGrad;
  ctx.fill();

  for (let i = 0; i < 250; i++) {
    const px = wrapStart + 1 + rand() * (wrapEnd - wrapStart - 2);
    const py = (rand() - 0.5) * 12;
    ctx.fillStyle =
      rand() > 0.45 ? 'rgba(210, 224, 236, 0.08)' : 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(px, py, 1.05, 0.85);
  }
  // Subtle leather wrap spiral cord seam lines
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.lineWidth = 0.55;
  for (let sx = wrapStart + 4; sx < wrapEnd; sx += 5.5) {
    ctx.beginPath();
    ctx.moveTo(sx, -7.5);
    ctx.lineTo(sx + 1.5, 7.5);
    ctx.stroke();
  }

  // Subtle inlaid antique-gold chevron diamonds on butt sleeve (356..369)
  for (const dx of [358, 366]) {
    ctx.beginPath();
    ctx.moveTo(dx - 2.6, 0);
    ctx.lineTo(dx, -2.3);
    ctx.lineTo(dx + 2.6, 0);
    ctx.lineTo(dx, 2.3);
    ctx.closePath();
    ctx.fillStyle = '#d9a742';
    ctx.fill();
    ctx.strokeStyle = '#1b1104';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Continuous satin oil-rubbed cylindrical shading along shaft
  const clearcoat = ctx.createLinearGradient(0, -7, 0, 7);
  clearcoat.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
  clearcoat.addColorStop(0.24, 'rgba(235, 246, 255, 0.20)');
  clearcoat.addColorStop(0.4, 'rgba(255, 255, 255, 0.03)');
  clearcoat.addColorStop(0.75, 'rgba(0, 0, 0, 0.08)');
  clearcoat.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
  ctx.fillStyle = clearcoat;
  ctx.fillRect(shaftStart, -8, capStart - shaftStart, 16);
  ctx.restore();

  traceShaft(shaftStart, capStart);
  ctx.strokeStyle = '#050a0f';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Turned antique-gold structural collar bands along the shaft
  drawGoldCollar(224, 6.2, halfWidthAt(227) + 0.35);
  drawGoldCollar(wrapStart - 2.6, 3.0, halfWidthAt(wrapStart) + 0.3);
  drawGoldCollar(wrapEnd - 0.5, 3.0, halfWidthAt(wrapEnd) + 0.3);

  // Conical Greek butt-spike counterweight (sauroter, 374..396)
  drawGoldCollar(capStart - 1.5, 5.2, 7.15);
  const spikeGrad = ctx.createLinearGradient(0, -6, 0, 6);
  spikeGrad.addColorStop(0, '#4f3a15');
  spikeGrad.addColorStop(0.28, '#e8edf2');
  spikeGrad.addColorStop(0.48, '#8fa2b0');
  spikeGrad.addColorStop(0.82, '#2d3b45');
  spikeGrad.addColorStop(1, '#11181e');
  ctx.beginPath();
  ctx.moveTo(capStart + 3.5, -5.2);
  ctx.lineTo(spikeEnd, 0);
  ctx.lineTo(capStart + 3.5, 5.2);
  ctx.closePath();
  ctx.fillStyle = spikeGrad;
  ctx.fill();
  ctx.strokeStyle = '#0f161b';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // =========================================================================
  // 2. GRACEFUL SYMMETRIC OUTER TINES (Swept cleanly forward — NO duck foot!)
  // =========================================================================
  const drawSideTineShaft = (dir: -1 | 1) => {
    // Smooth tapered S-curve metallic tine emerging from the lyre crossbar at x=114
    // sweeping outward to ±15.2px then straight forward nearly parallel to x=58
    const ptsOuter = [
      [120, dir * 4.4],
      [111, dir * 13.8],
      [96, dir * 18.2],
      [78, dir * 16.8],
      [58, dir * 14.3],
    ] as const;
    const ptsInner = [
      [58, dir * 10.6],
      [79, dir * 12.6],
      [96, dir * 13.2],
      [108, dir * 9.2],
      [113, dir * 3.0],
    ] as const;

    ctx.beginPath();
    ctx.moveTo(ptsOuter[0][0], ptsOuter[0][1]);
    ctx.bezierCurveTo(ptsOuter[1][0], ptsOuter[1][1], ptsOuter[2][0], ptsOuter[2][1], ptsOuter[3][0], ptsOuter[3][1]);
    ctx.lineTo(ptsOuter[4][0], ptsOuter[4][1]);
    ctx.lineTo(ptsInner[0][0], ptsInner[0][1]);
    ctx.lineTo(ptsInner[1][0], ptsInner[1][1]);
    ctx.bezierCurveTo(ptsInner[2][0], ptsInner[2][1], ptsInner[3][0], ptsInner[3][1], ptsInner[4][0], ptsInner[4][1]);
    ctx.closePath();

    const tineGrad = ctx.createLinearGradient(0, dir < 0 ? -19 : 0, 0, dir < 0 ? 0 : 19);
    if (dir < 0) {
      tineGrad.addColorStop(0, '#f4f8fb');
      tineGrad.addColorStop(0.45, '#96acb9');
      tineGrad.addColorStop(1, '#31414b');
    } else {
      tineGrad.addColorStop(0, '#b5c6d1');
      tineGrad.addColorStop(0.55, '#596e7a');
      tineGrad.addColorStop(1, '#202d35');
    }
    ctx.fillStyle = tineGrad;
    ctx.fill();
    ctx.strokeStyle = '#11191f';
    ctx.lineWidth = 0.72;
    ctx.stroke();

    // Fine top-edge forged specular bevel following the outer sweep
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(111, dir * 11.4);
    ctx.quadraticCurveTo(96, dir * 16.4, 60, dir * 13.0);
    ctx.stroke();

    // Turned antique-gold neck cuff where the tine meets its forged barbed spearhead
    ctx.save();
    ctx.translate(60, dir * 12.5);
    ctx.rotate(dir * 0.10);
    drawGoldCollar(-2.5, 4.0, 2.55);
    ctx.restore();

    // Sculpted bronze wave-scroll collar thickening at the crossbar shoulder
    ctx.save();
    ctx.translate(107, dir * 11.8);
    ctx.rotate(dir * -0.58);
    drawGoldCollar(-2.0, 3.8, 3.1);
    ctx.restore();

    // Smaller razor-sharp barbed side spearhead (ends at x = 35 — 35px behind center tip!)
    drawForgedBlade(35, dir * 10.6, 25, 3.8, 1.85, 2.4, dir * 0.08);
  };

  drawSideTineShaft(-1);
  drawSideTineShaft(1);

  // =========================================================================
  // 3. LONG CENTRAL SHAFT & SPEARHEAD (tip strictly at x = 0.5!)
  // =========================================================================
  // Tapered central forged steel spine connecting crossbar (x=114) to main spear (x=34)
  ctx.beginPath();
  ctx.moveTo(33, -2.55);
  ctx.lineTo(114, -4.1);
  ctx.lineTo(114, 4.1);
  ctx.lineTo(33, 2.55);
  ctx.closePath();
  const spineGrad = ctx.createLinearGradient(0, -4.2, 0, 4.2);
  spineGrad.addColorStop(0, '#eef5f9');
  spineGrad.addColorStop(0.28, '#c0d1dc');
  spineGrad.addColorStop(0.55, '#6d8492');
  spineGrad.addColorStop(0.88, '#283842');
  spineGrad.addColorStop(1, '#121b22');
  ctx.fillStyle = spineGrad;
  ctx.fill();
  ctx.strokeStyle = '#10181e';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // Subtle etched ridge highlight along center spine
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(34, -0.7);
  ctx.lineTo(106, -0.7);
  ctx.stroke();

  // Turned gold ferrule right behind the main spearhead
  drawGoldCollar(32.5, 4.6, 3.05);

  // Main long forged steel barbed spearhead (tip at x = 0.5, length = 33px!)
  drawForgedBlade(0.5, 0, 33, 5.2, 2.45, 3.6, 0);

  // =========================================================================
  // 4. SCULPTED ANTIQUE-GOLD CROWN SOCKET & FACETED AQUAMARINE (104..136)
  // =========================================================================
  // Flared cast-bronze crown cradling all 3 tines onto the shaft
  const crownGrad = ctx.createLinearGradient(0, -9, 0, 9);
  crownGrad.addColorStop(0, '#4f3510');
  crownGrad.addColorStop(0.22, '#fce295');
  crownGrad.addColorStop(0.45, '#d49d35');
  crownGrad.addColorStop(0.75, '#865b17');
  crownGrad.addColorStop(1, '#2b1b06');
  ctx.beginPath();
  ctx.moveTo(104, -5.2);
  ctx.quadraticCurveTo(116, -9.2, 127, -5.6);
  ctx.lineTo(135, -4.4);
  ctx.lineTo(135, 4.4);
  ctx.lineTo(127, 5.6);
  ctx.quadraticCurveTo(116, 9.2, 104, 5.2);
  ctx.closePath();
  ctx.fillStyle = crownGrad;
  ctx.fill();
  ctx.strokeStyle = '#241706';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  // Fluted bronze decorative socket rings entering the main shaft
  drawGoldCollar(127, 3.4, 5.25);
  drawGoldCollar(131.5, 3.2, 4.55);

  // Recessed dark bezel holding a crisp faceted cabochon aquamarine gem
  ctx.beginPath();
  ctx.ellipse(116, 0, 5.4, 4.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1d1305';
  ctx.fill();
  ctx.strokeStyle = '#f5d882';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  const gemGrad = ctx.createRadialGradient(114.6, -1.3, 0.4, 116, 0, 4.6);
  gemGrad.addColorStop(0, '#d8ffff');
  gemGrad.addColorStop(0.35, '#29d8eb');
  gemGrad.addColorStop(0.78, '#086788');
  gemGrad.addColorStop(1, '#042736');
  ctx.beginPath();
  ctx.ellipse(116, 0, 4.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = gemGrad;
  ctx.fill();

  // Clean gem facet cut lines & pinpoint reflection
  ctx.strokeStyle = 'rgba(220, 255, 255, 0.42)';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(113.2, 0);
  ctx.lineTo(116, -2.0);
  ctx.lineTo(118.8, 0);
  ctx.lineTo(116, 2.0);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(114.4, -1.1, 0.9, 0, Math.PI * 2);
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
