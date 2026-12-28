import { Container, Sprite, Texture } from 'pixi.js';
import type { FeltTheme, TableConfig } from '../core/types.ts';
import {
  createAmbientLampTexture,
  createPocketRimOverlayTexture,
  createTableSurfaceTexture,
} from './textures.ts';

/**
 * Renders the static wooden frame, procedural felt, exact beveled cushions/jaws,
 * pocket wells, brass rim overlay (above falling balls!), and warm lamp illumination.
 */
export class TableRenderer {
  public readonly surfaceContainer = new Container();
  public readonly rimOverlayContainer = new Container();
  public readonly ambientContainer = new Container();

  private table: TableConfig;
  private surfaceSprite: Sprite | null = null;
  private rimSprite: Sprite | null = null;
  private ambientSprite: Sprite | null = null;
  private currentThemeId: string | null = null;
  private surfaceTex: Texture | null = null;
  private rimTex: Texture | null = null;
  private ambientTex: Texture | null = null;

  constructor(table: TableConfig) {
    this.table = table;
  }

  public setTheme(theme: FeltTheme): void {
    if (this.currentThemeId === theme.id) return;
    this.currentThemeId = theme.id;

    // Dispose old textures cleanly to prevent GPU memory leaks on mobile
    if (this.surfaceSprite) {
      this.surfaceContainer.removeChild(this.surfaceSprite);
      this.surfaceSprite.destroy();
    }
    if (this.surfaceTex) {
      this.surfaceTex.destroy(true);
    }
    if (this.rimSprite) {
      this.rimOverlayContainer.removeChild(this.rimSprite);
      this.rimSprite.destroy();
    }
    if (this.rimTex) {
      this.rimTex.destroy(true);
    }
    if (this.ambientSprite) {
      this.ambientContainer.removeChild(this.ambientSprite);
      this.ambientSprite.destroy();
    }
    if (this.ambientTex) {
      this.ambientTex.destroy(true);
    }

    const pad = 28;
    const rw = this.table.railWidth;

    this.surfaceTex = createTableSurfaceTexture(theme, this.table);
    this.surfaceSprite = new Sprite(this.surfaceTex);
    this.surfaceSprite.position.set(-(rw + pad), -(rw + pad));
    this.surfaceContainer.addChild(this.surfaceSprite);

    this.rimTex = createPocketRimOverlayTexture(theme, this.table);
    this.rimSprite = new Sprite(this.rimTex);
    this.rimSprite.position.set(-(rw + pad), -(rw + pad));
    this.rimOverlayContainer.addChild(this.rimSprite);

    this.ambientTex = createAmbientLampTexture(this.table, theme.lampTint);
    this.ambientSprite = new Sprite(this.ambientTex);
    this.ambientSprite.position.set(-rw, -rw);
    this.ambientSprite.blendMode = 'add';
    this.ambientSprite.alpha = 0.085;
    this.ambientContainer.addChild(this.ambientSprite);
  }

  public destroy(): void {
    this.surfaceSprite?.destroy();
    this.surfaceTex?.destroy(true);
    this.rimSprite?.destroy();
    this.rimTex?.destroy(true);
    this.ambientSprite?.destroy();
    this.ambientTex?.destroy(true);
    this.surfaceContainer.destroy({ children: true });
    this.rimOverlayContainer.destroy({ children: true });
    this.ambientContainer.destroy({ children: true });
  }
}
