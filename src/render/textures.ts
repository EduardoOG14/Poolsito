import { Texture } from 'pixi.js';
import type { FeltTheme, TableConfig } from '../core/types.ts';

/**
 * Generates crisp offscreen HTML5 Canvas procedural textures cached as PixiJS Textures.
 * Zero external image downloads, fast startup on mobile/Capacitor, minimal draw calls.
 */
export function createTableSurfaceTexture(
  theme: FeltTheme,
  table: TableConfig,
): Texture {
  const { playWidth: w, playHeight: h, railWidth: rw } = table;
  const pad = 28; // space for outer table drop shadow
  const cw = w + (rw + pad) * 2;
  const ch = h + (rw + pad) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cw);
  canvas.height = Math.ceil(ch);
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(pad + rw, pad + rw);

  // 1. Grounded floor shadow + 2.5D extruded front wooden apron/skirt
  const apronHeight = 11;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#090605';
  roundRect(ctx, -rw + 1, -rw + apronHeight, w + (rw - 1) * 2, h + (rw - 1) * 2, 26);
  ctx.fill();
  ctx.restore();

  // Front vertical skirt wall (gives the whole table solid 2.5D height)
  const skirtGrad = ctx.createLinearGradient(0, h + rw - 16, 0, h + rw + apronHeight);
  skirtGrad.addColorStop(0, theme.railBorder);
  skirtGrad.addColorStop(0.55, '#140c08');
  skirtGrad.addColorStop(1, '#090504');
  ctx.fillStyle = skirtGrad;
  roundRect(ctx, -rw, -rw + apronHeight, w + rw * 2, h + rw * 2, 26);
  ctx.fill();

  // Subtle brass corner accent strip along bottom front apron lip
  ctx.strokeStyle = theme.trimAccent;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1.5;
  roundRect(ctx, -rw + 4, -rw + apronHeight - 1, w + (rw - 4) * 2, h + (rw - 4) * 2, 23);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 2. Outer chamfered wood border (top surface raised above apron)
  const borderGrad = ctx.createLinearGradient(0, -rw, 0, h + rw);
  borderGrad.addColorStop(0, theme.railWoodHighlight);
  borderGrad.addColorStop(0.55, theme.railBorder);
  borderGrad.addColorStop(1, '#0d0907');
  ctx.fillStyle = borderGrad;
  roundRect(ctx, -rw, -rw, w + rw * 2, h + rw * 2, 26);
  ctx.fill();

  // Crisp top specular bevel edge catching overhead lamp (2.5D rim)
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.28)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -rw + 1.2, -rw + 1.2, w + (rw - 1.2) * 2, h + (rw - 1.2) * 2, 25);
  ctx.stroke();

  // 3. Main stylized wood rail with directional lighting + subtle procedural grain
  ctx.save();
  roundRect(ctx, -rw + 4, -rw + 4, w + (rw - 4) * 2, h + (rw - 4) * 2, 22);
  ctx.clip();

  const railGrad = ctx.createLinearGradient(-rw, -rw, w + rw, h + rw);
  railGrad.addColorStop(0, theme.railWoodHighlight);
  railGrad.addColorStop(0.45, theme.railWood);
  railGrad.addColorStop(1, theme.railBorder);
  ctx.fillStyle = railGrad;
  ctx.fillRect(-rw, -rw, w + rw * 2, h + rw * 2);

  // Subtle wood grain lines
  ctx.strokeStyle = 'rgba(255, 235, 210, 0.045)';
  ctx.lineWidth = 1.5;
  for (let i = -rw; i < h + rw; i += 7) {
    ctx.beginPath();
    ctx.moveTo(-rw, i);
    for (let x = -rw; x <= w + rw; x += 60) {
      ctx.lineTo(x, i + Math.sin(x * 0.015 + i * 0.12) * 2.6);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Crisp metallic inlay trim around rail perimeter
  ctx.strokeStyle = theme.trimAccent;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.8;
  roundRect(ctx, -rw + 10, -rw + 10, w + (rw - 10) * 2, h + (rw - 10) * 2, 18);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 4. Deep dark pocket drop-well base clipped cleanly inside the wooden frame
  ctx.save();
  roundRect(ctx, -rw + 2, -rw + 2, w + (rw - 2) * 2, h + (rw - 2) * 2, 24);
  ctx.clip();
  for (const p of table.pockets) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const collarR = p.visualRadius + 6.5;
    const collarGrad = ctx.createLinearGradient(-collarR, -collarR, collarR, collarR);
    collarGrad.addColorStop(0, '#fff3c4');
    collarGrad.addColorStop(0.35, theme.pocketMetal);
    collarGrad.addColorStop(0.75, '#4a3518');
    collarGrad.addColorStop(1, '#1c140d');
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.arc(0, 0, collarR, 0, Math.PI * 2);
    ctx.fill();

    // Inner leather lip
    ctx.fillStyle = '#18100d';
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D deep cylindrical pocket well (wall visible along upper/north interior)
    const wallShiftY = p.kind === 'side' ? (p.y < h * 0.5 ? 5.5 : 3.5) : p.y < h * 0.5 ? 5.5 : 3.0;
    const wellGrad = ctx.createLinearGradient(0, -p.visualRadius, 0, p.visualRadius);
    wellGrad.addColorStop(0, '#2a201b'); // upper inner leather wall catching faint overhead light
    wellGrad.addColorStop(0.32, '#100c0b');
    wellGrad.addColorStop(0.7, '#040508');
    wellGrad.addColorStop(1, '#010203');
    ctx.fillStyle = wellGrad;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle curved interior bucket ribs (suggests depth of leather pocket basket)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius - 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 228, 196, 0.08)';
    ctx.lineWidth = 1;
    for (let rib = 1; rib <= 3; rib++) {
      const rr = p.visualRadius * (0.9 - rib * 0.14);
      ctx.beginPath();
      ctx.arc(0, wallShiftY * rib * 0.42, rr, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    // Deep recessed bottom floor circle (offset downward for true cenital 2.5D illusion)
    ctx.fillStyle = '#010103';
    ctx.beginPath();
    ctx.arc(0, wallShiftY + 2, p.visualRadius * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  ctx.restore();

  // 5. Felt surface with procedural weave + radial warm lamp vignette
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    40,
    w * 0.5,
    h * 0.5,
    w * 0.62,
  );
  feltGrad.addColorStop(0, theme.feltLight);
  feltGrad.addColorStop(0.55, theme.feltMain);
  feltGrad.addColorStop(1, theme.feltDark);
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven felt micro-texture (fast deterministic pattern)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.032)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }
  // Fine tactile grain specks
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const px = rand() * w;
    const py = rand() * h;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(px, py, 2, 1.5);
  }

  // Soft inner cushion ambient occlusion shadow around all 4 edges
  const aoSize = 20;
  const topAO = ctx.createLinearGradient(0, 0, 0, aoSize);
  topAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  topAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, w, aoSize);

  const botAO = ctx.createLinearGradient(0, h, 0, h - aoSize);
  botAO.addColorStop(0, 'rgba(0,0,0,0.46)');
  botAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, h - aoSize, w, aoSize);

  const leftAO = ctx.createLinearGradient(0, 0, aoSize, 0);
  leftAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  leftAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, aoSize, h);

  const rightAO = ctx.createLinearGradient(w, 0, w - aoSize, 0);
  rightAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  rightAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(w - aoSize, 0, aoSize, h);

  // Subtle geometric court markings (head string, spots, center emblem ring)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(table.headStringX, 6);
  ctx.lineTo(table.headStringX, h - 6);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center subtle medallion circle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, 58, 0, Math.PI * 2);
  ctx.stroke();

  // Head spot & foot spot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(table.headSpot.x, table.headSpot.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(table.footSpot.x, table.footSpot.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Thematic felt wear / torn cloth / beer stains / luxury lines
  drawFeltAtmosphere(ctx, theme, w, h, rand);

  // Carve 2.5D slate drop edges & deep pocket wells right at the cloth lips
  for (const p of table.pockets) {
    const isTop = p.y < h * 0.5;
    const dropOffset = isTop ? 5.5 : 3.0;

    // Slight bright slate bevel lip where felt rolls off into the pocket drop
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.visualRadius + 1.2, 0, Math.PI * 2);
    ctx.stroke();

    // Inner vertical cylindrical leather/slate wall gradient
    const holeGrad = ctx.createLinearGradient(
      p.x,
      p.y - p.visualRadius,
      p.x,
      p.y + p.visualRadius,
    );
    holeGrad.addColorStop(0, '#2c211c');
    holeGrad.addColorStop(0.28, '#100c0b');
    holeGrad.addColorStop(0.65, '#030407');
    holeGrad.addColorStop(1, '#010203');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.visualRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle interior curved leather ribs inside the pocket wall
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.visualRadius - 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 232, 200, 0.09)';
    ctx.lineWidth = 1;
    for (let rib = 1; rib <= 3; rib++) {
      const rr = p.visualRadius * (0.9 - rib * 0.13);
      ctx.beginPath();
      ctx.arc(p.x, p.y + dropOffset * rib * 0.4, rr, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Deep recessed abyssal pocket floor offset for clear 2.5D vertical drop
    ctx.fillStyle = '#010103';
    ctx.beginPath();
    ctx.arc(p.x, p.y + dropOffset + 2, p.visualRadius * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // 6. Exact 6 beveled 2.5D cushion rails & angled pocket jaws matching physics 1:1
  for (const poly of table.railPolys) {
    const isTopRail = poly.facingStart.y === 0 && poly.facingEnd.y === 0;
    const isBottomRail = poly.facingStart.y === h && poly.facingEnd.y === h;

    ctx.save();
    // 2.5D vertical drop shadow cast onto felt directly below raised rail noses
    ctx.save();
    ctx.translate(0, isTopRail ? 5.5 : isBottomRail ? -1.5 : 3.2);
    ctx.beginPath();
    poly.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.fillStyle = isTopRail ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.28)';
    ctx.fill();
    ctx.restore();

    // Raised cushion body polygon with vertical 2.5D shading
    ctx.beginPath();
    poly.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();

    const cGrad = isTopRail
      ? ctx.createLinearGradient(0, -15, 0, 0)
      : isBottomRail
        ? ctx.createLinearGradient(0, h, 0, h + 15)
        : ctx.createLinearGradient(poly.facingStart.x - 14, 0, poly.facingStart.x + 14, 0);
    if (isTopRail) {
      cGrad.addColorStop(0, theme.cushionMain);
      cGrad.addColorStop(0.75, theme.cushionMain);
      cGrad.addColorStop(1, theme.feltDark); // vertical under-nose face
    } else if (isBottomRail) {
      cGrad.addColorStop(0, theme.cushionBevel); // crown catching overhead lamp
      cGrad.addColorStop(0.28, theme.cushionMain);
      cGrad.addColorStop(1, theme.feltDark);
    } else {
      cGrad.addColorStop(0, theme.cushionMain);
      cGrad.addColorStop(0.5, theme.cushionMain);
      cGrad.addColorStop(1, theme.feltDark);
    }
    ctx.fillStyle = cGrad;
    ctx.fill();

    // Dark crisp jaw/rail seam border
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Bright rubber bevel highlight along the playing edge facing the felt
    ctx.strokeStyle = theme.cushionBevel;
    ctx.globalAlpha = isBottomRail ? 0.85 : 0.62;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(poly.facingStart.x, poly.facingStart.y);
    ctx.lineTo(poly.facingEnd.x, poly.facingEnd.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Subtle specular dot on jaw rubber facing
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(poly.facingStart.x, poly.facingStart.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(poly.facingEnd.x, poly.facingEnd.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. Metallic/ivory diamond sights along rails
  const railCenterOffset = rw * 0.56;
  const drawSight = (x: number, y: number, idx: number) => {
    // Missing sight in the ruined dive bar for unmistakable worn charm!
    if (theme.wearStyle === 'ruined' && (idx === 2 || idx === 7)) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(12, 8, 5, 0.72)';
      diamondPath(ctx, 0, 0, 4.1);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (theme.wearStyle === 'ruined') ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    diamondPath(ctx, 0, 1.2, 4.8);
    ctx.fill();
    ctx.fillStyle = theme.trimAccent;
    diamondPath(ctx, 0, 0, 4.4);
    ctx.fill();
    ctx.fillStyle = theme.wearStyle === 'ruined' ? '#c8b69e' : '#fff9e6';
    diamondPath(ctx, -0.6, -0.6, 1.8);
    ctx.fill();
    ctx.restore();
  };
  let sightIdx = 0;
  for (const m of [1, 2, 3, 5, 6, 7]) {
    const x = (w / 8) * m;
    drawSight(x, -railCenterOffset, sightIdx++);
    drawSight(x, h + railCenterOffset, sightIdx++);
  }
  for (const m of [1, 2, 3]) {
    const y = (h / 4) * m;
    drawSight(-railCenterOffset, y, sightIdx++);
    drawSight(w + railCenterOffset, y, sightIdx++);
  }

  // 8. Splintered wood cracks, chipped notches, neon glow, or luxury trim on the outer wooden frame
  drawRailAtmosphere(ctx, theme, w, h, rw);

  ctx.restore();
  return Texture.from(canvas);
}

/**
 * Generates the upper pocket rim ring (leather lip + metallic brass collar + inner edge vignette)
 * rendered ABOVE the masked pocketDropLayer so falling balls visibly roll UNDER the lip!
 */
export function createPocketRimOverlayTexture(
  theme: FeltTheme,
  table: TableConfig,
): Texture {
  const { playWidth: w, playHeight: h, railWidth: rw } = table;
  const pad = 28;
  const cw = w + (rw + pad) * 2;
  const ch = h + (rw + pad) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cw);
  canvas.height = Math.ceil(ch);
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(pad + rw, pad + rw);

  // Clip upper pocket collars cleanly inside the outer wooden frame silhouette
  ctx.save();
  roundRect(ctx, -rw + 2, -rw + 2, w + (rw - 2) * 2, h + (rw - 2) * 2, 24);
  ctx.clip();

  for (const p of table.pockets) {
    ctx.save();
    ctx.translate(p.x, p.y);

    // Outer brass collar arc (ring carved with even-odd so the center stays open!)
    const collarR = p.visualRadius + 6.5;
    const collarGrad = ctx.createLinearGradient(-collarR, -collarR, collarR, collarR);
    collarGrad.addColorStop(0, '#fff3c4');
    collarGrad.addColorStop(0.35, theme.pocketMetal);
    collarGrad.addColorStop(0.75, '#4a3518');
    collarGrad.addColorStop(1, '#1c140d');

    ctx.beginPath();
    ctx.arc(0, 0, collarR, 0, Math.PI * 2);
    ctx.arc(0, 0, p.visualRadius, 0, Math.PI * 2, true);
    ctx.fillStyle = collarGrad;
    ctx.fill('evenodd');

    // Inner leather lip ring
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 3.2, 0, Math.PI * 2);
    ctx.arc(0, 0, p.visualRadius - 0.5, 0, Math.PI * 2, true);
    ctx.fillStyle = '#18100d';
    ctx.fill('evenodd');

    // Soft inner vertical wall shadow inside the hole edge (stronger on upper/north overhang)
    const overhangGrad = ctx.createLinearGradient(
      0,
      -p.visualRadius,
      0,
      p.visualRadius,
    );
    overhangGrad.addColorStop(0, 'rgba(0,0,0,0.82)');
    overhangGrad.addColorStop(0.28, 'rgba(0,0,0,0.32)');
    overhangGrad.addColorStop(0.72, 'rgba(0,0,0,0.12)');
    overhangGrad.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = overhangGrad;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Raised 2.5D top rim highlight (north lip catches overhead lamp)
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 4.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Subtle specular glint on lower-right outer bevel
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 4.4, Math.PI * 0.14, Math.PI * 0.56);
    ctx.stroke();

    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
  return Texture.from(canvas);
}

/**
 * Reusable glossy 2.5D shading + rim light + sharp specular highlight overlaid on every ball.
 * One shared GPU texture for all 16 balls = ultra-low draw calls and memory.
 */
export function createBallOverlayTexture(diameter = 64): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = diameter;
  canvas.height = diameter;
  const ctx = canvas.getContext('2d')!;
  const r = diameter * 0.5;

  // Spherical ambient shading (dark bottom-right edge, clear center)
  const shade = ctx.createRadialGradient(
    r * 0.72,
    r * 0.68,
    r * 0.12,
    r,
    r,
    r,
  );
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  shade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.86, 'rgba(0, 0, 0, 0.26)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  // Soft warm bottom rim bounce light
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = diameter * 0.03;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.89, Math.PI * 0.18, Math.PI * 0.58);
  ctx.stroke();

  // Crisp primary arcade specular highlight (top-left)
  ctx.save();
  ctx.translate(r * 0.64, r * 0.58);
  ctx.rotate(-Math.PI * 0.22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tiny secondary glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(r * 0.45, r * 0.82, r * 0.06, 0, Math.PI * 2);
  ctx.fill();

  return Texture.from(canvas);
}

export function createShadowTexture(diameter = 64): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = diameter;
  canvas.height = diameter;
  const ctx = canvas.getContext('2d')!;
  const r = diameter * 0.5;
  const grad = ctx.createRadialGradient(r, r, r * 0.14, r, r, r);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();
  return Texture.from(canvas);
}

export function createAmbientLampTexture(
  table: TableConfig,
  lampTint: string,
): Texture {
  const w = table.playWidth + table.railWidth * 2;
  const h = table.playHeight + table.railWidth * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d')!;

  // Twin overhead billiard lamp pools
  for (const cx of [w * 0.34, w * 0.66]) {
    const grad = ctx.createRadialGradient(cx, h * 0.48, 12, cx, h * 0.48, w * 0.34);
    grad.addColorStop(0, lampTint);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  return Texture.from(canvas);
}

export function createSparkTexture(size = 32): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size * 0.5;
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.75)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();
  return Texture.from(canvas);
}

export function createRingTexture(size = 96): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size * 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(r, r, r - 6, 0, Math.PI * 2);
  ctx.stroke();
  return Texture.from(canvas);
}

function drawFeltAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: FeltTheme,
  w: number,
  h: number,
  rand: () => number,
): void {
  const style = theme.wearStyle ?? 'clean';

  if (style === 'neon') {
    // Crisp glowing inner championship frame ring
    ctx.save();
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (style === 'luxury') {
    // Subtle gold/platinum inner tournament pinstripe & ornate double center ring
    ctx.save();
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (style === 'worn' || style === 'ruined') {
    // Faded worn chalk smudges & scuff patches
    for (let i = 0; i < (style === 'ruined' ? 14 : 6); i++) {
      const cx = 60 + rand() * (w - 120);
      const cy = 40 + rand() * (h - 80);
      const rad = 18 + rand() * (style === 'ruined' ? 42 : 24);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      g.addColorStop(
        0,
        i % 3 === 0 ? 'rgba(95, 130, 145, 0.14)' : 'rgba(28, 22, 14, 0.22)',
      );
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spilled beer ring stains (classic dive bar authenticity!)
    const stains =
      style === 'ruined'
        ? [
            { x: 165, y: 112, r: 22 },
            { x: 585, y: 365, r: 26 },
            { x: 342, y: 292, r: 19 },
          ]
        : [{ x: 190, y: 350, r: 20 }];
    for (const s of stains) {
      ctx.save();
      ctx.fillStyle = 'rgba(42, 26, 10, 0.22)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(32, 18, 6, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (style !== 'ruined') return;

  // === RUINED DIVE BAR: Jagged Torn Felt Rips, Stitched Patch & Duct Tape ===
  const drawTear = (
    tx: number,
    ty: number,
    angle: number,
    len: number,
    width: number,
  ) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);

    // Pale frayed torn cloth outer halo
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.lineTo(-len * 0.25, -width * 0.9);
    ctx.lineTo(0, -width * 0.65);
    ctx.lineTo(len * 0.28, -width * 1.05);
    ctx.lineTo(len * 0.5, 0);
    ctx.lineTo(len * 0.22, width * 0.95);
    ctx.lineTo(-len * 0.1, width * 0.72);
    ctx.lineTo(-len * 0.32, width * 0.85);
    ctx.closePath();
    ctx.fillStyle = 'rgba(155, 162, 128, 0.48)';
    ctx.fill();

    // Dark exposed slate stone underneath the tear
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, 0);
    ctx.lineTo(-len * 0.2, -width * 0.55);
    ctx.lineTo(len * 0.04, -width * 0.38);
    ctx.lineTo(len * 0.24, -width * 0.62);
    ctx.lineTo(len * 0.42, 0);
    ctx.lineTo(len * 0.2, width * 0.55);
    ctx.lineTo(-len * 0.06, width * 0.42);
    ctx.lineTo(-len * 0.28, width * 0.52);
    ctx.closePath();
    ctx.fillStyle = '#252629';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Tiny cracked slate vein inside the hole
    ctx.strokeStyle = 'rgba(90, 92, 98, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-len * 0.28, -width * 0.1);
    ctx.lineTo(len * 0.05, width * 0.15);
    ctx.lineTo(len * 0.3, -width * 0.12);
    ctx.stroke();

    // Rough zig-zag hand-sewn repair stitches attempting to hold the tear closed
    ctx.strokeStyle = 'rgba(218, 206, 178, 0.58)';
    ctx.lineWidth = 1.1;
    for (let sx = -len * 0.3; sx <= len * 0.28; sx += 11) {
      ctx.beginPath();
      ctx.moveTo(sx, -width * 0.85);
      ctx.lineTo(sx + 4, width * 0.82);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawTear(388, 128, -0.28, 74, 13);
  drawTear(548, 296, 0.42, 62, 11);

  // Subtle smaller hairline rip near bottom-left
  ctx.save();
  ctx.strokeStyle = '#1b1d1b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(96, 368);
  ctx.lineTo(118, 376);
  ctx.lineTo(132, 369);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(182, 190, 152, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Criss-crossed faded gray duct-tape patch holding a ripped patch near top-right corner
  const drawTape = (tx: number, ty: number, angle: number, len: number) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(-len * 0.5 + 1.5, -5.5, len, 12);
    const tg = ctx.createLinearGradient(0, -6, 0, 6);
    tg.addColorStop(0, '#9fa6ad');
    tg.addColorStop(0.5, '#7e868e');
    tg.addColorStop(1, '#5d646b');
    ctx.fillStyle = tg;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(-len * 0.5, -6, len, 12);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, -5.2);
    ctx.lineTo(len * 0.5, -5.2);
    ctx.stroke();
    ctx.restore();
  };
  drawTape(742, 92, -0.35, 58);
  drawTape(742, 92, 0.52, 48);
  drawTape(126, 224, 1.32, 46);
}

function drawRailAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: FeltTheme,
  w: number,
  h: number,
  rw: number,
): void {
  const style = theme.wearStyle ?? 'clean';

  if (style === 'neon') {
    ctx.save();
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.shadowColor = theme.trimAccent;
    ctx.shadowBlur = 10;
    roundRect(ctx, -rw + 10, -rw + 10, w + (rw - 10) * 2, h + (rw - 10) * 2, 18);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (style === 'luxury') {
    ctx.save();
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.6;
    roundRect(ctx, -rw + 7, -rw + 7, w + (rw - 7) * 2, h + (rw - 7) * 2, 20);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    roundRect(ctx, -rw + 14, -rw + 14, w + (rw - 14) * 2, h + (rw - 14) * 2, 16);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (style !== 'ruined' && style !== 'worn') return;

  // Wood cracks, splinters & chipped dents along the outer wooden frame
  const cracks: Array<Array<[number, number]>> =
    style === 'ruined'
      ? [
          [[142, -rw + 3], [156, -rw + 19], [148, -rw + 32], [164, -rw + 46]],
          [[612, -rw + 2], [600, -rw + 18], [616, -rw + 30]],
          [[275, h + rw - 2], [292, h + rw - 20], [284, h + rw - 38]],
          [[738, h + rw - 3], [718, h + rw - 17], [728, h + rw - 32], [710, h + rw - 44]],
          [[-rw + 3, 188], [-rw + 20, 202], [-rw + 34, 194]],
          [[w + rw - 3, 305], [w + rw - 19, 290], [w + rw - 36, 304]],
        ]
      : [
          [[210, -rw + 4], [222, -rw + 18], [216, -rw + 28]],
          [[660, h + rw - 4], [648, h + rw - 19]],
        ];

  ctx.save();
  for (const pts of cracks) {
    // Pale splintered raw-wood lip beside crack
    ctx.strokeStyle = 'rgba(182, 146, 104, 0.36)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x + 1, y + 1) : ctx.lineTo(x + 1, y + 1)));
    ctx.stroke();

    // Deep dark fracture line
    ctx.strokeStyle = 'rgba(12, 7, 4, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  if (style === 'ruined') {
    // Chipped missing wood splinters along top & bottom edges
    const chips: Array<[number, number, number, number]> = [
      [196, -rw + 2, 26, 8],
      [512, h + rw - 9, 34, 7],
      [810, h + rw - 8, 22, 6],
      [-rw + 2, 272, 8, 28],
    ];
    for (const [cx, cy, cw, ch] of chips) {
      ctx.fillStyle = '#1b110b';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = 'rgba(176, 138, 96, 0.42)';
      ctx.fillRect(cx + 2, cy + 1, Math.max(2, cw - 6), 2);
    }

    // Rust smudges bleeding near the corroded pocket castings
    for (const px of [12, w * 0.5, w - 12]) {
      for (const py of [-rw + 24, h + rw - 24]) {
        const rg = ctx.createRadialGradient(px, py, 2, px, py, 22);
        rg.addColorStop(0, 'rgba(130, 56, 22, 0.42)');
        rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function diamondPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s, y);
  ctx.closePath();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
