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
    if (theme.wearStyle === 'ruined') {
      collarGrad.addColorStop(0, '#8d6c4d');
      collarGrad.addColorStop(0.35, theme.pocketMetal);
      collarGrad.addColorStop(0.75, '#3b2416');
      collarGrad.addColorStop(1, '#140c08');
    } else if (theme.wearStyle === 'atlantis') {
      collarGrad.addColorStop(0, '#fff7cc');
      collarGrad.addColorStop(0.35, '#f5c856');
      collarGrad.addColorStop(0.68, '#1fa8c4');
      collarGrad.addColorStop(1, '#082c42');
    } else {
      collarGrad.addColorStop(0, '#fff3c4');
      collarGrad.addColorStop(0.35, theme.pocketMetal);
      collarGrad.addColorStop(0.75, '#4a3518');
      collarGrad.addColorStop(1, '#1c140d');
    }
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

    // Dark crisp jaw/rail seam border clipped strictly inside cushion body
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Bright rubber bevel highlight tucked strictly INSIDE the cushion edge
    // so the playing-surface boundary matches physics walls (0, w, 0, h) 1:1.
    ctx.strokeStyle = theme.cushionBevel;
    ctx.globalAlpha = isBottomRail ? 0.88 : 0.68;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(poly.facingStart.x, poly.facingStart.y);
    ctx.lineTo(poly.facingEnd.x, poly.facingEnd.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();

    // Subtle specular dot on jaw rubber facing (nudged slightly onto cushion body)
    const fx = poly.facingEnd.x - poly.facingStart.x;
    const fy = poly.facingEnd.y - poly.facingStart.y;
    const fLen = Math.hypot(fx, fy) || 1;
    const intoX = isTopRail ? 0 : isBottomRail ? 0 : poly.facingStart.x === 0 ? -1.2 : 1.2;
    const intoY = isTopRail ? -1.2 : isBottomRail ? 1.2 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(poly.facingStart.x + intoX, poly.facingStart.y + intoY, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(
      poly.facingEnd.x + intoX + (fx / fLen) * 0,
      poly.facingEnd.y + intoY + (fy / fLen) * 0,
      1.5,
      0,
      Math.PI * 2,
    );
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
    if (theme.wearStyle === 'ruined') {
      collarGrad.addColorStop(0, '#8f6b49');
      collarGrad.addColorStop(0.32, theme.pocketMetal);
      collarGrad.addColorStop(0.72, '#3d2515');
      collarGrad.addColorStop(1, '#150d08');
    } else {
      collarGrad.addColorStop(0, '#fff3c4');
      collarGrad.addColorStop(0.35, theme.pocketMetal);
      collarGrad.addColorStop(0.75, '#4a3518');
      collarGrad.addColorStop(1, '#1c140d');
    }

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
    ctx.strokeStyle =
      theme.wearStyle === 'ruined'
        ? 'rgba(196, 148, 102, 0.22)'
        : 'rgba(255, 244, 214, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 4.8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Subtle specular glint on lower-right outer bevel
    ctx.strokeStyle =
      theme.wearStyle === 'ruined'
        ? 'rgba(160, 106, 62, 0.14)'
        : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, p.visualRadius + 4.4, Math.PI * 0.14, Math.PI * 0.56);
    ctx.stroke();

    // Corroded rust spots on ruined pocket metal rims
    if (theme.wearStyle === 'ruined') {
      ctx.fillStyle = 'rgba(112, 46, 18, 0.52)';
      ctx.beginPath();
      ctx.arc(-p.visualRadius * 0.65, -p.visualRadius * 0.85, 3.8, 0, Math.PI * 2);
      ctx.arc(p.visualRadius * 0.82, p.visualRadius * 0.58, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.wearStyle === 'atlantis') {
      // Glowing bioluminescent cyan vortex ring inside Atlantis pocket lips
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.arc(0, 0, p.visualRadius + 1.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
  return Texture.from(canvas);
}

/**
 * Reusable realistic 2.5D phenolic sphere lighting overlay (128x128):
 * - Soft overhead billiard-lamp shade reflection (never a harsh white dot)
 * - Subtle warm felt bounce light on the lower hemisphere
 * - Deep grounded sphere rim darkening for solid physical weight
 */
export function createBallOverlayTexture(diameter = 128): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = diameter;
  canvas.height = diameter;
  const ctx = canvas.getContext('2d')!;
  const r = diameter * 0.5;

  // Physical directional sphere lighting (zenith warm lamp slightly top-left)
  const shade = ctx.createRadialGradient(
    r * 0.78,
    r * 0.68,
    r * 0.08,
    r,
    r,
    r,
  );
  shade.addColorStop(0, 'rgba(255, 247, 228, 0.08)');
  shade.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.78, 'rgba(10, 8, 6, 0.22)');
  shade.addColorStop(0.93, 'rgba(6, 5, 4, 0.44)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.64)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  // Soft overhead rectangular-lamp softbox reflection curved subtly along top hemisphere
  ctx.save();
  ctx.translate(r * 0.72, r * 0.54);
  ctx.rotate(-Math.PI * 0.16);
  const lampRefl = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.28);
  lampRefl.addColorStop(0, 'rgba(255, 248, 232, 0.24)');
  lampRefl.addColorStop(0.48, 'rgba(255, 242, 214, 0.10)');
  lampRefl.addColorStop(1, 'rgba(255, 242, 214, 0)');
  ctx.fillStyle = lampRefl;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.26, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Faint warm cloth bounce kissing the bottom curve (grounds balls directly onto table)
  const bounce = ctx.createRadialGradient(r * 1.15, r * 1.48, r * 0.05, r * 1.05, r * 1.25, r * 0.62);
  bounce.addColorStop(0, 'rgba(195, 215, 190, 0.12)');
  bounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bounce;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();

  // Inner subtle curvature occlusion ring
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.lineWidth = diameter * 0.02;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.98, 0, Math.PI * 2);
  ctx.stroke();

  return Texture.from(canvas);
}

export function createShadowTexture(diameter = 128): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = diameter;
  canvas.height = diameter;
  const ctx = canvas.getContext('2d')!;
  const r = diameter * 0.5;

  // Tight dark ambient occlusion core directly beneath the heavy sphere + soft outer penumbra
  const grad = ctx.createRadialGradient(r, r, r * 0.06, r, r, r);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.46)');
  grad.addColorStop(0.72, 'rgba(0, 0, 0, 0.18)');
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

  if (style === 'atlantis') {
    // === ATLANTIS OCEAN FLOOR: Sunbeams, Caustics, Sacred Medallion & Trident Crest ===
    ctx.save();
    for (const [rx, rw] of [[120, 95], [310, 120], [560, 110], [740, 80]]) {
      const ray = ctx.createLinearGradient(rx, 0, rx + 95, h);
      ray.addColorStop(0, 'rgba(124, 247, 255, 0.14)');
      ray.addColorStop(0.55, 'rgba(56, 224, 248, 0.05)');
      ray.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(rx - rw * 0.5, 0);
      ctx.lineTo(rx + rw * 0.5, 0);
      ctx.lineTo(rx + rw * 0.85 + 90, h);
      ctx.lineTo(rx - rw * 0.2 + 90, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Organic shimmering ocean caustic cells across the seabed felt
    ctx.save();
    ctx.strokeStyle = 'rgba(124, 247, 255, 0.14)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 36; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const rx = 26 + rand() * 52;
      const ry = 18 + rand() * 34;
      const rot = rand() * Math.PI;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.20)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 24; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + rand() * 26, rand() * Math.PI, rand() * Math.PI + 2.4);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle sunken Atlantis marble border
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 200, 86, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.restore();

    // Ornate glowing Atlantis compass medallion + etched trident silhouette at center
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.strokeStyle = 'rgba(245, 200, 86, 0.30)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();

    // 8 compass star points
    ctx.strokeStyle = 'rgba(245, 200, 86, 0.28)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.lineTo(Math.cos(a) * (k % 2 === 0 ? 84 : 68), Math.sin(a) * (k % 2 === 0 ? 84 : 68));
      ctx.stroke();
    }

    // Center etched Poseidon trident emblem
    ctx.strokeStyle = 'rgba(124, 247, 255, 0.34)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(0, -34);
    ctx.moveTo(-6, -24);
    ctx.lineTo(0, -36);
    ctx.lineTo(6, -24);
    ctx.moveTo(-18, -10);
    ctx.quadraticCurveTo(-18, 4, 0, 4);
    ctx.quadraticCurveTo(18, 4, 18, -10);
    ctx.moveTo(-18, -10);
    ctx.lineTo(-18, -24);
    ctx.moveTo(18, -10);
    ctx.lineTo(18, -24);
    ctx.stroke();
    ctx.restore();

    // Floating bioluminescent sparkles across the ocean floor
    ctx.save();
    for (let i = 0; i < 44; i++) {
      const sx = 24 + rand() * (w - 48);
      const sy = 20 + rand() * (h - 40);
      const sr = 1.0 + rand() * 2.1;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(245, 200, 86, 0.42)' : 'rgba(124, 247, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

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
    // Faded worn chalk smudges, scuff patches & damp shadows
    for (let i = 0; i < (style === 'ruined' ? 18 : 7); i++) {
      const cx = 60 + rand() * (w - 120);
      const cy = 40 + rand() * (h - 80);
      const rad = 20 + rand() * (style === 'ruined' ? 46 : 26);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      g.addColorStop(
        0,
        i % 3 === 0 ? 'rgba(98, 130, 138, 0.11)' : 'rgba(26, 20, 12, 0.20)',
      );
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Organic dried beer-glass ring stains (feathered amber rings, never flat circles)
    const stains =
      style === 'ruined'
        ? [
            { x: 162, y: 112, r: 22, seed: 1.3 },
            { x: 585, y: 368, r: 25, seed: 2.7 },
            { x: 342, y: 304, r: 19, seed: 4.1 },
            { x: 540, y: 88, r: 21, seed: 5.2 },
          ]
        : [{ x: 190, y: 350, r: 20, seed: 1.9 }];

    for (const s of stains) {
      ctx.save();
      ctx.translate(s.x, s.y);

      // Soft damp halo around the mug footprint
      const puddle = ctx.createRadialGradient(0, 0, s.r * 0.25, 0, 0, s.r * 1.28);
      puddle.addColorStop(0, 'rgba(66, 40, 14, 0.08)');
      puddle.addColorStop(0.68, 'rgba(54, 30, 10, 0.17)');
      puddle.addColorStop(0.86, 'rgba(34, 18, 6, 0.22)');
      puddle.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = puddle;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 1.28, 0, Math.PI * 2);
      ctx.fill();

      // Irregular double-edged dried meniscus ring
      for (const pass of [
        { alpha: 0.22, width: 3.6, offset: 0, color: '58, 32, 10' },
        { alpha: 0.28, width: 1.6, offset: 0.6, color: '34, 18, 6' },
      ]) {
        ctx.strokeStyle = `rgba(${pass.color}, ${pass.alpha})`;
        ctx.lineWidth = pass.width;
        ctx.beginPath();
        const segs = 28;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const wob =
            Math.sin(a * 3 + s.seed) * 1.1 +
            Math.cos(a * 7 - s.seed * 1.7) * 0.7;
          const rr = s.r + pass.offset + wob;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Tiny dried beer splatter droplets nearby
      ctx.fillStyle = 'rgba(42, 24, 8, 0.24)';
      for (let d = 0; d < 3; d++) {
        const da = s.seed + d * 2.1;
        const dr = s.r + 4 + (d % 2) * 5;
        ctx.beginPath();
        ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, 1.3 + (d % 2) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  if (style !== 'ruined') return;

  // === RUINED DIVE BAR: Organic Torn Felt Rips, Frayed Fibers, Twine Stitches & Duct Tape ===
  const drawTear = (
    tx: number,
    ty: number,
    angle: number,
    len: number,
    width: number,
    seed: number,
  ) => {
    const outerPts: Array<[number, number]> = [];
    const innerPts: Array<[number, number]> = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = (t - 0.5) * len;
      const env = Math.sin(t * Math.PI);
      const jitter =
        Math.sin(t * 17 + seed) * 0.26 + Math.cos(t * 29 - seed) * 0.14;
      const topY = -env * width * (0.9 + jitter);
      outerPts.push([x, topY - (1.8 + env * 1.4)]);
      innerPts.push([x * 0.96, topY * 0.82]);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const x = (t - 0.5) * len;
      const env = Math.sin(t * Math.PI);
      const jitter =
        Math.cos(t * 19 + seed * 1.3) * 0.26 + Math.sin(t * 31 + seed) * 0.12;
      const botY = env * width * (0.85 + jitter);
      outerPts.push([x, botY + (1.8 + env * 1.2)]);
      innerPts.push([x * 0.96, botY * 0.8]);
    }

    const trace = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
    };

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);

    // Subtle darkened worn halo where cloth stretches and curls around the rip
    ctx.save();
    trace(outerPts);
    ctx.fillStyle = 'rgba(18, 20, 14, 0.34)';
    ctx.fill();
    ctx.restore();

    // Frayed pale olive-grey cloth fibers radiating gently around the edges
    ctx.strokeStyle = 'rgba(138, 146, 112, 0.42)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < outerPts.length; i++) {
      const [px, py] = outerPts[i];
      const outLen = 2 + (Math.sin(i * 4.3 + seed) * 0.5 + 0.5) * 3.2;
      const dir = py < 0 ? -1 : 1;
      const dx = Math.sin(i * 2.7 + seed) * 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py * 0.85);
      ctx.lineTo(px + dx, py + dir * outLen);
      ctx.stroke();
    }

    // Recessed rough dark slate backing underneath the torn cloth
    trace(innerPts);
    const slateGrad = ctx.createLinearGradient(0, -width, 0, width);
    slateGrad.addColorStop(0, '#0f1012'); // deep shadow under upper cloth lip
    slateGrad.addColorStop(0.45, '#252629');
    slateGrad.addColorStop(1, '#303235');
    ctx.fillStyle = slateGrad;
    ctx.fill();

    // Inner beveled cloth rim shadow
    ctx.strokeStyle = 'rgba(10, 11, 9, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Fine chalky crack across the exposed slate inside the tear
    ctx.save();
    trace(innerPts);
    ctx.clip();
    ctx.strokeStyle = 'rgba(104, 108, 110, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-len * 0.35, -width * 0.15);
    ctx.lineTo(-len * 0.08, width * 0.18);
    ctx.lineTo(len * 0.16, -width * 0.08);
    ctx.lineTo(len * 0.38, width * 0.1);
    ctx.stroke();
    ctx.restore();

    // Crooked weathered twine repair stitches with tiny cloth puncture dimples
    for (let sx = -len * 0.28; sx <= len * 0.26; sx += 11.5) {
      const tilt = Math.sin(sx * 0.23 + seed) * 2.6;
      const yTop = -width * 0.86;
      const yBot = width * 0.84;

      ctx.fillStyle = 'rgba(8, 10, 8, 0.52)';
      ctx.beginPath();
      ctx.arc(sx, yTop, 1.3, 0, Math.PI * 2);
      ctx.arc(sx + tilt, yBot, 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(176, 158, 124, 0.62)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(sx, yTop);
      ctx.lineTo(sx + tilt, yBot);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawTear(388, 128, -0.26, 72, 11.5, 1.1);
  drawTear(548, 298, 0.42, 60, 10, 3.4);

  // Subtle smaller hairline rip near bottom-left (kept away from cue ball path)
  ctx.save();
  ctx.strokeStyle = 'rgba(14, 15, 12, 0.85)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(96, 368);
  ctx.lineTo(118, 376);
  ctx.lineTo(132, 369);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(142, 150, 116, 0.44)';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();

  // Ragged woven silver-grey duct tape patches stuck flat over corner tears
  const drawTape = (tx: number, ty: number, angle: number, len: number, seed: number) => {
    const hw = len * 0.5;
    const hh = 6.2;
    const traceTape = () => {
      ctx.beginPath();
      ctx.moveTo(-hw, -hh);
      ctx.lineTo(hw, -hh);
      // Jagged torn right end
      for (let i = 1; i <= 5; i++) {
        const y = -hh + (i / 5) * hh * 2;
        const dx = (i % 2 === 0 ? -1.8 : 1.6) + Math.sin(i + seed) * 0.8;
        ctx.lineTo(hw + dx, y);
      }
      ctx.lineTo(-hw, hh);
      // Jagged torn left end
      for (let i = 4; i >= 1; i--) {
        const y = -hh + (i / 5) * hh * 2;
        const dx = (i % 2 === 0 ? 1.8 : -1.6) + Math.cos(i + seed) * 0.8;
        ctx.lineTo(-hw + dx, y);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);

    // Subtle dark adhesive edge shadow
    ctx.save();
    ctx.translate(1.2, 1.4);
    traceTape();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();
    ctx.restore();

    traceTape();
    const tg = ctx.createLinearGradient(0, -hh, 0, hh);
    tg.addColorStop(0, '#8d9498');
    tg.addColorStop(0.32, '#7c8285');
    tg.addColorStop(0.58, '#696f73');
    tg.addColorStop(1, '#50565a');
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = tg;
    ctx.fill();

    // Subtle cloth-mesh cross-hatch lines inside duct tape
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 0.7;
    for (let x = -hw; x <= hw; x += 4.5) {
      ctx.beginPath();
      ctx.moveTo(x, -hh);
      ctx.lineTo(x, hh);
      ctx.stroke();
    }
    for (let y = -hh + 2; y <= hh; y += 3.5) {
      ctx.beginPath();
      ctx.moveTo(-hw, y);
      ctx.lineTo(hw, y);
      ctx.stroke();
    }
    // Slight crease highlight along center
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh * 0.22);
    ctx.lineTo(hw - 4, hh * 0.12);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  };

  drawTape(742, 92, -0.35, 56, 0.9);
  drawTape(742, 92, 0.52, 46, 2.3);
  drawTape(116, 372, -0.22, 44, 4.1);
}

function drawRailAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: FeltTheme,
  w: number,
  h: number,
  rw: number,
): void {
  const style = theme.wearStyle ?? 'clean';

  if (style === 'atlantis') {
    // Glowing bioluminescent cyan + orichalcum gold dual rail trim
    ctx.save();
    ctx.strokeStyle = '#38f2ff';
    ctx.globalAlpha = 0.68;
    ctx.lineWidth = 2.0;
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 11;
    roundRect(ctx, -rw + 10, -rw + 10, w + (rw - 10) * 2, h + (rw - 10) * 2, 18);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#f5c856';
    ctx.globalAlpha = 0.74;
    ctx.lineWidth = 1.4;
    roundRect(ctx, -rw + 5.5, -rw + 5.5, w + (rw - 5.5) * 2, h + (rw - 5.5) * 2, 21);
    ctx.stroke();

    // Subtle carved Atlantean marble vein streaks across rails
    ctx.strokeStyle = 'rgba(124, 247, 255, 0.16)';
    ctx.lineWidth = 1.2;
    for (const [x1, y1, x2, y2, x3, y3] of [
      [110, -rw + 6, 148, -rw + 24, 178, -rw + 38],
      [640, -rw + 8, 610, -rw + 28, 646, -rw + 42],
      [250, h + rw - 8, 290, h + rw - 28, 260, h + rw - 42],
      [710, h + rw - 6, 680, h + rw - 26, 725, h + rw - 38],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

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
    // Irregular jagged chipped-wood notches along top, bottom & left rail edges
    const chips: Array<Array<[number, number]>> = [
      [[192, -rw + 2], [202, -rw + 9], [212, -rw + 6], [222, -rw + 11], [228, -rw + 2]],
      [[508, h + rw - 2], [516, h + rw - 9], [528, h + rw - 6], [538, h + rw - 11], [546, h + rw - 2]],
      [[804, h + rw - 2], [812, h + rw - 8], [824, h + rw - 6], [830, h + rw - 2]],
      [[-rw + 2, 266], [-rw + 9, 274], [-rw + 6, 286], [-rw + 11, 294], [-rw + 2, 300]],
    ];
    for (const pts of chips) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = '#170e08';
      ctx.fill();
      ctx.strokeStyle = 'rgba(176, 138, 96, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Subtle cigarette burn oval on the lower rail from years of dive-bar nights
    ctx.save();
    ctx.translate(384, h + rw - 21);
    ctx.rotate(-0.18);
    const burn = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
    burn.addColorStop(0, 'rgba(10, 6, 3, 0.78)');
    burn.addColorStop(0.55, 'rgba(38, 20, 8, 0.48)');
    burn.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = burn;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Scuff scratches running along the worn wooden rails
    ctx.strokeStyle = 'rgba(205, 170, 126, 0.16)';
    ctx.lineWidth = 1;
    for (const [x1, y1, x2, y2] of [
      [258, -rw + 16, 314, -rw + 19],
      [642, -rw + 12, 688, -rw + 15],
      [148, h + rw - 16, 208, h + rw - 13],
      [612, h + rw - 18, 668, h + rw - 15],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Rust smudges bleeding near the corroded pocket castings
    for (const px of [12, w * 0.5, w - 12]) {
      for (const py of [-rw + 24, h + rw - 24]) {
        const rg = ctx.createRadialGradient(px, py, 2, px, py, 26);
        rg.addColorStop(0, 'rgba(128, 52, 18, 0.48)');
        rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, 26, 0, Math.PI * 2);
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
