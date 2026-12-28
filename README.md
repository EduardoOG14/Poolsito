# Poolsito (Web + Android)

Juego de billar **Bola 8** con estética **2.5D cenital** y logo de **Bola 14**, construido con **TypeScript + Vite + PixiJS v8** y preparado para empaquetarse en **Android** mediante **Capacitor**.

## Características incluidas
- **Física 2D propia con sub-stepping (8×)**: malla exacta de 6 bandas biseladas con quijadas anguladas (1:1 visual ↔ física), colisiones elásticas, fricción balanceada, rotación 3D real por cuaterniones y efecto (*follow*, *draw* y *english*).
- **Visuales 2.5D en PixiJS v8**: texturas procedurales cacheadas (paño tejido, madera veteada, faldón frontal extruido, troneras cilíndricas profundas con máscara de caída y rieles superiores/inferiores de retorno de bolas ordenadas por llegada).
- **Game Feel & VFX**: *Object Pooling* para partículas de tiza/chispas y ondas de impacto, *follow-through* del taco y cartel flotante no bloqueante de cambio de turno.
- **Menú principal (`JUGAR`, `TIENDA`, `AJUSTES`)**:
  - Modos: **vs IA** (Fácil, Media, Difícil), **Local 2J** y **Práctica**.
  - Tienda con pestañas **`TACOS`** y **`MESAS`** desbloqueables en vivo.
  - Ajustes de nombre, sonido, vibración háptica, guía de apuntado (`Completa` / `Corta` / `Ninguna`) y reinicio de progreso local.

## Estructura del proyecto
- `src/core/` — Lógica pura sin DOM (`physics.ts`, `rules.ts`, `ai.ts`, `geometry.ts`, `constants.ts`, `types.ts`).
- `src/render/renderer.ts` — Renderizador 2D clásico en Canvas.
- `src/audio/sound.ts` — Efectos de sonido procedurales.
- `src/services/progress.ts` — Persistencia local y frontera de futura sincronización en la nube.
- `src/game/engine.ts` — Bucle principal, controles (mouse y táctil), turnos y coordinación de la IA.
- `src/main.ts` — HUD, menú, controles de efecto/fuerza y pantalla de fin de partida.

## Cómo ejecutar en Web
```bash
npm install
npm run dev
```
Para compilar producción:
```bash
npm run build
npm run preview
```

## Próximo paso: empaquetar en Android (Capacitor)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npm run build
npx cap sync android
npx cap open android
```
