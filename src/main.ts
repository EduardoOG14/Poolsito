import './styles.css';
import {
  BALL_COLORS,
  BALL_SKINS,
  CUE_SKINS,
  FELT_THEMES,
  LEAGUES,
  SHOP_SETS,
  SPECIAL_SETS,
  TOURNAMENT_ROUND_LABELS,
  TOURNAMENT_WINS_REQUIRED,
} from './core/constants.ts';
import type {
  AIDifficulty,
  AimGuideMode,
  BallSkin,
  BallSkinId,
  CueSkinId,
  FeltThemeId,
  GameMode,
  League,
  ShopSetId,
  SpecialSetId,
} from './core/types.ts';
import { PoolGameEngine, type GameSnapshot } from './game/engine.ts';
import { getCuePreviewDataUrl } from './render/cueTextures.ts';
import { ProgressStore } from './services/progress.ts';
import { AppUpdater, type UpdaterState } from './services/updater.ts';

type MenuView = 'home' | 'play' | 'leagues' | 'locker' | 'shop' | 'settings';
type GearTab = 'tables' | 'cues' | 'balls';
type ShopTab = GearTab | 'sets' | 'specials';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Contenedor #app no encontrado.');
}

app.innerHTML = `
  <div class="app-shell">
    <header class="top-bar">
      <div class="player-chip" id="p0-chip">
        <div>
          <div class="player-name" id="p0-name">Jugador 1</div>
          <div class="player-group" id="p0-group">Mesa abierta</div>
        </div>
        <div class="ball-dots" id="p0-dots"></div>
      </div>

      <div class="multi-chips hidden" id="multi-chips"></div>

      <div class="center-status">
        <div class="status-msg" id="status-msg">Poolsito</div>
      </div>

      <div class="player-chip right" id="p1-chip">
        <div>
          <div class="player-name" id="p1-name">IA Media</div>
          <div class="player-group" id="p1-group">Mesa abierta</div>
        </div>
        <div class="ball-dots" id="p1-dots"></div>
      </div>

      <div class="top-actions">
        <button class="icon-btn" id="btn-rerack" title="Nuevo Rack" style="display:none;">↻</button>
        <button class="icon-btn" id="btn-mute" title="Sonido">🔊</button>
        <button class="icon-btn" id="btn-menu" title="Menú">Menú</button>
      </div>
    </header>

    <main class="stage">
      <div class="canvas-wrap">
        <canvas id="pool-canvas"></canvas>
        <div class="turn-banner" id="turn-banner" aria-live="polite">
          <div class="turn-banner-title" id="turn-banner-title"></div>
          <div class="turn-banner-sub" id="turn-banner-sub"></div>
        </div>
      </div>

      <aside class="control-rail hidden" id="control-rail">
        <div style="text-align:center;">
          <div class="control-label">Efecto</div>
          <div class="spin-pad" id="spin-pad" title="Arrastra para aplicar efecto (follow/draw/english)">
            <div class="spin-cross-h"></div>
            <div class="spin-cross-v"></div>
            <div class="spin-dot" id="spin-dot" style="left:50%;top:50%;"></div>
          </div>
        </div>

        <div class="power-wrap">
          <div class="control-label">Fuerza</div>
          <div class="power-track" id="power-track" title="Arrastra hacia arriba y suelta para disparar">
            <div class="power-fill" id="power-fill"></div>
          </div>
          <div class="power-pct" id="power-pct">0%</div>
        </div>

        <div class="nudge-row" title="Ajuste fino de ángulo">
          <button class="nudge-btn" id="btn-nudge-left">−</button>
          <button class="nudge-btn" id="btn-nudge-right">+</button>
        </div>
      </aside>
    </main>

    <!-- Main Menu Overlay (Home / Play / Shop / Settings) -->
    <section class="overlay" id="menu-overlay">
      <div class="card">
        <div class="card-header">
          <div class="brand-lockup">
            <svg class="logo-poolsito" viewBox="-10 -4 84 72" aria-label="Logo Poolsito Bola 14">
              <defs>
                <clipPath id="ball14-clip">
                  <circle cx="32" cy="32" r="22" />
                </clipPath>
                <radialGradient id="ball14-shade" cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22" />
                  <stop offset="55%" stop-color="#000000" stop-opacity="0" />
                  <stop offset="100%" stop-color="#000000" stop-opacity="0.52" />
                </radialGradient>
                <linearGradient id="stripe14-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stop-color="#19c37d" />
                  <stop offset="50%" stop-color="#009e60" />
                  <stop offset="100%" stop-color="#056b43" />
                </linearGradient>
                <linearGradient id="cue-shaft-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#38bdf8" />
                  <stop offset="10%" stop-color="#f8fafc" />
                  <stop offset="16%" stop-color="#f3d29c" />
                  <stop offset="55%" stop-color="#e5b869" />
                  <stop offset="60%" stop-color="#d9b15c" />
                  <stop offset="64%" stop-color="#3b2217" />
                  <stop offset="100%" stop-color="#1e110c" />
                </linearGradient>
                <linearGradient id="tourney-star-gold" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stop-color="#ffd84d" />
                  <stop offset="58%" stop-color="#f5b800" />
                  <stop offset="100%" stop-color="#d99b00" />
                </linearGradient>
                <filter id="cue-x-shadow" x="-25%" y="-25%" width="150%" height="150%">
                  <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" flood-color="#000000" flood-opacity="0.55" />
                </filter>
              </defs>

              <!-- Outer soft brass ring shadow -->
              <circle cx="32" cy="33.5" r="24.5" fill="rgba(0,0,0,0.45)" />
              <!-- Subtle brass emblem frame -->
              <circle cx="32" cy="32" r="24" fill="#18120c" stroke="#e2b55a" stroke-width="2" />

              <!-- Ball 14 base (clipped sphere) -->
              <g clip-path="url(#ball14-clip)">
                <circle cx="32" cy="32" r="22" fill="#f8fafc" />
                <rect x="8" y="19" width="48" height="26" fill="url(#stripe14-grad)" />
                <!-- Number 14 badge positioned cleanly above the crossed X -->
                <circle cx="32" cy="24" r="9.2" fill="#f8fafc" stroke="rgba(0,0,0,0.12)" stroke-width="0.6" />
                <text
                  x="32"
                  y="24.8"
                  text-anchor="middle"
                  dominant-baseline="central"
                  fill="#0f172a"
                  font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"
                  font-size="10.8"
                  font-weight="900"
                  letter-spacing="-0.4"
                >14</text>
                <!-- 2.5D spherical shading + crisp highlight -->
                <circle cx="32" cy="32" r="22" fill="url(#ball14-shade)" />
                <ellipse cx="22" cy="18" rx="5.5" ry="2.8" transform="rotate(-32 22 18)" fill="#ffffff" opacity="0.62" />
              </g>
              <circle cx="32" cy="32" r="22" fill="none" stroke="rgba(0,0,0,0.48)" stroke-width="1" />

              <!-- 2 Crossed cues forming a bold X protruding beyond Ball 14 -->
              <g filter="url(#cue-x-shadow)">
                <!-- Cue 1: top-left to bottom-right -->
                <g transform="translate(32 40) rotate(33)">
                  <rect x="-36" y="-2.6" width="72" height="5.2" rx="2" fill="url(#cue-shaft-grad)" stroke="#0f0a07" stroke-width="0.85" />
                </g>
                <!-- Cue 2: top-right to bottom-left -->
                <g transform="translate(32 40) rotate(147)">
                  <rect x="-36" y="-2.6" width="72" height="5.2" rx="2" fill="url(#cue-shaft-grad)" stroke="#0f0a07" stroke-width="0.85" />
                </g>
              </g>
            </svg>
            <div class="brand-title brand-wordmark">POOLSITO</div>
          </div>
          <div class="header-pills">
            <div class="coins-pill" id="menu-coins-badge">60</div>
            <div class="level-badge" id="menu-level-badge">Nivel 1</div>
          </div>
        </div>

        <!-- VIEW: HOME -->
        <div class="menu-view" id="view-home">
          <div class="home-menu-grid">
            <button class="primary-btn home-btn-resume hidden" id="nav-resume">
              <svg class="btn-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>
              <span>REANUDAR</span>
            </button>
            <button class="primary-btn home-btn-play" id="nav-play">
              <svg class="btn-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>
              <span id="nav-play-label">JUGAR</span>
            </button>
            <div class="home-secondary-row home-secondary-3">
              <button class="menu-tile-btn" id="nav-locker">
                <svg class="btn-svg tile-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".6" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".6" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".6" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".6" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.12a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/></svg>
                <strong>MI EQUIPO</strong>
                <span class="tile-sub">Mesas, palos y bolas</span>
              </button>
              <button class="menu-tile-btn" id="nav-shop">
                <svg class="btn-svg tile-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>
                <strong>TIENDA</strong>
                <span class="tile-sub">Comprar estilos</span>
              </button>
              <button class="menu-tile-btn" id="nav-settings">
                <svg class="btn-svg tile-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <strong>AJUSTES</strong>
                <span class="tile-sub">Sonido, mira y perfil</span>
              </button>
            </div>
          </div>

          <div class="stats-strip stats-3">
            <div class="stat-box">
              <div class="stat-val" id="stat-wins">0</div>
              <div class="stat-lbl">Victorias</div>
            </div>
            <div class="stat-box">
              <div class="stat-val" id="stat-streak">0</div>
              <div class="stat-lbl">Mejor Racha</div>
            </div>
            <div class="stat-box">
              <div class="stat-val" id="stat-balls">0</div>
              <div class="stat-lbl">Entroneradas</div>
            </div>
          </div>
        </div>

        <!-- VIEW: PLAY -->
        <div class="menu-view hidden" id="view-play">
          <div>
            <div class="section-title">Modo de juego</div>
            <div class="mode-grid" id="mode-grid">
              <button class="choice-btn" id="btn-mode-single" data-mode="vs-ai">
                <strong>UN JUGADOR</strong>
                <span>10 Ligas</span>
              </button>
              <button class="choice-btn" data-mode="local">
                <strong>LOCAL</strong>
                <span>2 a 4 jugadores</span>
              </button>
              <button class="choice-btn" data-mode="practice">
                <strong>PRÁCTICA</strong>
                <span>Sin faltas</span>
              </button>
            </div>
          </div>

          <div class="local-count-wrap hidden" id="local-count-wrap">
            <div class="section-title">Jugadores en local</div>
            <div class="mode-grid" id="local-count-grid">
              <button class="choice-btn selected" data-count="2">
                <strong>2 J</strong>
                <span>1 vs 1</span>
              </button>
              <button class="choice-btn" data-count="3">
                <strong>3 J</strong>
                <span>Todos contra todos</span>
              </button>
              <button class="choice-btn" data-count="4">
                <strong>4 J</strong>
                <span>Equipos 2 vs 2</span>
              </button>
            </div>
          </div>

          <div class="helper-note">
            <strong>PC:</strong> apunta, <strong>mantén clic y arrastra atrás</strong> para tirar (o <strong>Espacio</strong>). Clic derecho cancela.<br />
            <strong>Android:</strong> apunta en la mesa (o pivota desde el taco) y desliza la barra <strong>Fuerza</strong>.
          </div>

          <div class="btn-row">
            <button class="secondary-btn back-btn" data-back="home">← Volver</button>
            <button class="primary-btn" id="btn-play" style="flex:1.8;">Elegir Liga</button>
          </div>
        </div>

        <!-- VIEW: LEAGUES (10 Progressive Leagues Horizontal Bar Carousel) -->
        <div class="menu-view hidden" id="view-leagues">
          <div class="leagues-header-row">
            <div class="section-title" style="margin:0;">Ligas de Pool (1–10)</div>
            <span class="leagues-progress-pill" id="leagues-progress-pill">1/10 desbloqueadas</span>
          </div>
          <div class="leagues-carousel-shell">
            <button class="carousel-nav-btn" id="btn-leagues-prev" type="button" aria-label="Bar anterior">‹</button>
            <div class="leagues-scroll" id="leagues-list"></div>
            <button class="carousel-nav-btn" id="btn-leagues-next" type="button" aria-label="Siguiente bar">›</button>
          </div>
          <div class="btn-row">
            <button class="secondary-btn" id="btn-leagues-back" style="flex:1;">← Volver</button>
            <button class="primary-btn" id="btn-league-play" style="flex:1.8;">Jugar Liga</button>
          </div>
        </div>

        <!-- VIEW: LOCKER / CUSTOMIZATION (MI EQUIPO: only owned Mesas, Tacos, Bolas) -->
        <div class="menu-view hidden" id="view-locker">
          <div class="shop-tabs shop-tabs-3" role="tablist" aria-label="Categorías de mi equipo">
            <button class="shop-tab active" id="locker-tab-tables" data-tab="tables" role="tab" aria-selected="true">
              <span>Mesas</span>
              <span class="shop-tab-count" id="locker-count-tables">1</span>
            </button>
            <button class="shop-tab" id="locker-tab-cues" data-tab="cues" role="tab" aria-selected="false">
              <span>Palos</span>
              <span class="shop-tab-count" id="locker-count-cues">1</span>
            </button>
            <button class="shop-tab" id="locker-tab-balls" data-tab="balls" role="tab" aria-selected="false">
              <span>Bolas</span>
              <span class="shop-tab-count" id="locker-count-balls">1</span>
            </button>
          </div>

          <div class="shop-feedback hidden" id="locker-feedback"></div>

          <div class="shop-scroll">
            <div class="shop-panel" id="locker-panel-tables">
              <div class="theme-grid" id="locker-table-grid"></div>
            </div>
            <div class="shop-panel hidden" id="locker-panel-cues">
              <div class="theme-grid" id="locker-cue-grid"></div>
            </div>
            <div class="shop-panel hidden" id="locker-panel-balls">
              <div class="theme-grid" id="locker-ball-grid"></div>
            </div>
          </div>

          <div class="btn-row">
            <button class="secondary-btn back-btn" data-back="home">← Volver</button>
            <button class="primary-btn" id="btn-locker-to-shop" style="flex:1.2;">Ir a Tienda →</button>
          </div>
        </div>

        <!-- VIEW: SHOP (Only locked/buyable items: Mesas, Palos, Bolas, Sets, Especiales) -->
        <div class="menu-view hidden" id="view-shop">
          <div class="shop-tabs shop-tabs-5" role="tablist" aria-label="Categorías de tienda">
            <button class="shop-tab active" id="shop-tab-tables" data-tab="tables" role="tab" aria-selected="true">
              <span>Mesas</span>
              <span class="shop-tab-count" id="shop-count-tables">0</span>
            </button>
            <button class="shop-tab" id="shop-tab-cues" data-tab="cues" role="tab" aria-selected="false">
              <span>Palos</span>
              <span class="shop-tab-count" id="shop-count-cues">0</span>
            </button>
            <button class="shop-tab" id="shop-tab-balls" data-tab="balls" role="tab" aria-selected="false">
              <span>Bolas</span>
              <span class="shop-tab-count" id="shop-count-balls">0</span>
            </button>
            <button class="shop-tab" id="shop-tab-sets" data-tab="sets" role="tab" aria-selected="false">
              <span>Sets</span>
              <span class="shop-tab-count" id="shop-count-sets">0</span>
            </button>
            <button class="shop-tab shop-tab-special" id="shop-tab-specials" data-tab="specials" role="tab" aria-selected="false">
              <span>Especiales</span>
              <span class="shop-tab-count" id="shop-count-specials">0</span>
            </button>
          </div>

          <div class="shop-feedback hidden" id="shop-feedback"></div>

          <div class="shop-scroll">
            <div class="shop-panel" id="shop-panel-tables">
              <div class="theme-grid" id="theme-grid"></div>
            </div>
            <div class="shop-panel hidden" id="shop-panel-cues">
              <div class="theme-grid" id="cue-grid"></div>
            </div>
            <div class="shop-panel hidden" id="shop-panel-balls">
              <div class="theme-grid" id="ball-grid"></div>
            </div>
            <div class="shop-panel hidden" id="shop-panel-sets">
              <div class="theme-grid sets-grid" id="set-grid"></div>
            </div>
            <div class="shop-panel hidden" id="shop-panel-specials">
              <div class="specials-list" id="special-grid"></div>
            </div>
          </div>

          <div class="btn-row">
            <button class="secondary-btn back-btn" data-back="home">← Volver</button>
            <button class="primary-btn" id="btn-shop-to-locker" style="flex:1.2;">Mi Equipo →</button>
          </div>
        </div>

        <!-- VIEW: SETTINGS -->
        <div class="menu-view hidden" id="view-settings">
          <div class="settings-list">
            <div class="setting-row">
              <div>
                <strong>Nombre del jugador</strong>
                <span>Se muestra en el marcador y riel</span>
              </div>
              <input class="setting-input" id="setting-name" type="text" maxlength="18" placeholder="Jugador 1" />
            </div>

            <div class="setting-row">
              <div>
                <strong>Sonido (SFX)</strong>
                <span>Golpes de taco, bolas y troneras</span>
              </div>
              <button class="toggle-btn" id="setting-sound">Activado</button>
            </div>

            <div class="setting-row">
              <div>
                <strong>Vibración háptica</strong>
                <span>Respuesta táctil en Android</span>
              </div>
              <button class="toggle-btn" id="setting-haptics">Activado</button>
            </div>

            <div class="setting-row setting-row-stack">
              <div>
                <strong>Guía de apuntado</strong>
                <span>Elige cuánta ayuda visual mostrar</span>
              </div>
              <div class="mode-grid" id="guide-grid" style="width:100%;">
                <button class="choice-btn" data-guide="full"><strong>Completa</strong></button>
                <button class="choice-btn" data-guide="short"><strong>Corta</strong></button>
                <button class="choice-btn" data-guide="off"><strong>Ninguna</strong></button>
              </div>
            </div>

            <div class="setting-row setting-row-stack">
              <div class="setting-update-head">
                <div>
                  <strong>Actualizaciones</strong>
                  <span id="update-status-text">Versión actual v${__APP_VERSION__}</span>
                </div>
                <button class="toggle-btn update-btn" id="btn-check-updates">Buscar</button>
              </div>
              <div class="update-progress hidden" id="update-progress-wrap">
                <div class="update-progress-fill" id="update-progress-fill"></div>
              </div>
            </div>

            <div class="setting-row">
              <div>
                <strong>Progreso local</strong>
                <span>Borra monedas, nivel y desbloqueos</span>
              </div>
              <button class="danger-btn" id="setting-reset">Reiniciar</button>
            </div>
          </div>

          <div class="btn-row">
            <button class="secondary-btn back-btn" data-back="home">← Volver</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Game Over Overlay -->
    <section class="overlay hidden" id="gameover-overlay">
      <div class="card" style="max-width:420px;text-align:center;">
        <div class="brand-title" id="go-title">¡Fin de la partida!</div>
        <div class="brand-sub" id="go-reason" style="font-size:14px;"></div>
        <div class="reward-banner" id="go-rewards" style="display:none;"></div>
        <div class="btn-row">
          <button class="secondary-btn" id="btn-go-menu">Menú</button>
          <button class="primary-btn" id="btn-go-rematch">Revancha</button>
        </div>
      </div>
    </section>
    <!-- Non-blocking in-app update toast (appears only when updating / new tag found) -->
    <div class="update-toast hidden" id="update-toast" aria-live="polite">
      <div class="update-toast-text">
        <strong id="update-toast-title">Actualización disponible</strong>
        <span id="update-toast-sub"></span>
      </div>
      <div class="update-toast-progress hidden" id="update-toast-progress">
        <div class="update-progress-fill" id="update-toast-fill"></div>
      </div>
      <div class="update-toast-actions" id="update-toast-actions">
        <button class="update-toast-btn" id="update-toast-action">Actualizar</button>
        <button class="update-toast-close" id="update-toast-close" title="Ocultar">×</button>
      </div>
    </div>
  </div>
`;

// DOM references
const canvas = document.getElementById('pool-canvas') as HTMLCanvasElement;
const menuOverlay = document.getElementById('menu-overlay') as HTMLElement;
const gameOverOverlay = document.getElementById('gameover-overlay') as HTMLElement;
const controlRail = document.getElementById('control-rail') as HTMLElement;
const statusMsg = document.getElementById('status-msg') as HTMLElement;
const p0Chip = document.getElementById('p0-chip') as HTMLElement;
const p1Chip = document.getElementById('p1-chip') as HTMLElement;
const multiChips = document.getElementById('multi-chips') as HTMLElement;
const localCountWrap = document.getElementById('local-count-wrap') as HTMLElement;
const p0Name = document.getElementById('p0-name') as HTMLElement;
const p1Name = document.getElementById('p1-name') as HTMLElement;
const p0Group = document.getElementById('p0-group') as HTMLElement;
const p1Group = document.getElementById('p1-group') as HTMLElement;
const p0Dots = document.getElementById('p0-dots') as HTMLElement;
const p1Dots = document.getElementById('p1-dots') as HTMLElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;
const btnRerack = document.getElementById('btn-rerack') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnGoMenu = document.getElementById('btn-go-menu') as HTMLButtonElement;
const btnGoRematch = document.getElementById('btn-go-rematch') as HTMLButtonElement;
const navResumeBtn = document.getElementById('nav-resume') as HTMLButtonElement;
const navPlayBtn = document.getElementById('nav-play') as HTMLButtonElement;
const navPlayLabel = document.getElementById('nav-play-label') as HTMLElement;
const menuCard = menuOverlay.querySelector('.card') as HTMLElement;
const leaguesList = document.getElementById('leagues-list') as HTMLElement;
const leaguesProgressPill = document.getElementById('leagues-progress-pill') as HTMLElement;
const btnLeaguesPrev = document.getElementById('btn-leagues-prev') as HTMLButtonElement;
const btnLeaguesNext = document.getElementById('btn-leagues-next') as HTMLButtonElement;
const btnLeaguesBack = document.getElementById('btn-leagues-back') as HTMLButtonElement;
const btnLeaguePlay = document.getElementById('btn-league-play') as HTMLButtonElement;
const themeGrid = document.getElementById('theme-grid') as HTMLElement;
const cueGrid = document.getElementById('cue-grid') as HTMLElement;
const ballGrid = document.getElementById('ball-grid') as HTMLElement;
const setGrid = document.getElementById('set-grid') as HTMLElement;
const specialGrid = document.getElementById('special-grid') as HTMLElement;
const shopFeedback = document.getElementById('shop-feedback') as HTMLElement;
const shopTabTables = document.getElementById('shop-tab-tables') as HTMLButtonElement;
const shopTabCues = document.getElementById('shop-tab-cues') as HTMLButtonElement;
const shopTabBalls = document.getElementById('shop-tab-balls') as HTMLButtonElement;
const shopTabSets = document.getElementById('shop-tab-sets') as HTMLButtonElement;
const shopTabSpecials = document.getElementById('shop-tab-specials') as HTMLButtonElement;
const shopPanelTables = document.getElementById('shop-panel-tables') as HTMLElement;
const shopPanelCues = document.getElementById('shop-panel-cues') as HTMLElement;
const shopPanelBalls = document.getElementById('shop-panel-balls') as HTMLElement;
const shopPanelSets = document.getElementById('shop-panel-sets') as HTMLElement;
const shopPanelSpecials = document.getElementById('shop-panel-specials') as HTMLElement;
const shopCountTables = document.getElementById('shop-count-tables') as HTMLElement;
const shopCountCues = document.getElementById('shop-count-cues') as HTMLElement;
const shopCountBalls = document.getElementById('shop-count-balls') as HTMLElement;
const shopCountSets = document.getElementById('shop-count-sets') as HTMLElement;
const shopCountSpecials = document.getElementById('shop-count-specials') as HTMLElement;

const lockerTableGrid = document.getElementById('locker-table-grid') as HTMLElement;
const lockerCueGrid = document.getElementById('locker-cue-grid') as HTMLElement;
const lockerBallGrid = document.getElementById('locker-ball-grid') as HTMLElement;
const lockerFeedback = document.getElementById('locker-feedback') as HTMLElement;
const lockerTabTables = document.getElementById('locker-tab-tables') as HTMLButtonElement;
const lockerTabCues = document.getElementById('locker-tab-cues') as HTMLButtonElement;
const lockerTabBalls = document.getElementById('locker-tab-balls') as HTMLButtonElement;
const lockerPanelTables = document.getElementById('locker-panel-tables') as HTMLElement;
const lockerPanelCues = document.getElementById('locker-panel-cues') as HTMLElement;
const lockerPanelBalls = document.getElementById('locker-panel-balls') as HTMLElement;
const lockerCountTables = document.getElementById('locker-count-tables') as HTMLElement;
const lockerCountCues = document.getElementById('locker-count-cues') as HTMLElement;
const lockerCountBalls = document.getElementById('locker-count-balls') as HTMLElement;
const spinPad = document.getElementById('spin-pad') as HTMLElement;
const spinDot = document.getElementById('spin-dot') as HTMLElement;
const powerTrack = document.getElementById('power-track') as HTMLElement;
const powerFill = document.getElementById('power-fill') as HTMLElement;
const powerPct = document.getElementById('power-pct') as HTMLElement;
const btnNudgeLeft = document.getElementById('btn-nudge-left') as HTMLButtonElement;
const btnNudgeRight = document.getElementById('btn-nudge-right') as HTMLButtonElement;
const turnBannerEl = document.getElementById('turn-banner') as HTMLElement;
const turnBannerTitle = document.getElementById('turn-banner-title') as HTMLElement;
const turnBannerSub = document.getElementById('turn-banner-sub') as HTMLElement;
const settingNameInput = document.getElementById('setting-name') as HTMLInputElement;
const settingSoundBtn = document.getElementById('setting-sound') as HTMLButtonElement;
const settingHapticsBtn = document.getElementById('setting-haptics') as HTMLButtonElement;
const settingResetBtn = document.getElementById('setting-reset') as HTMLButtonElement;
const btnCheckUpdates = document.getElementById('btn-check-updates') as HTMLButtonElement;
const updateStatusText = document.getElementById('update-status-text') as HTMLElement;
const updateProgressWrap = document.getElementById('update-progress-wrap') as HTMLElement;
const updateProgressFill = document.getElementById('update-progress-fill') as HTMLElement;
const updateToast = document.getElementById('update-toast') as HTMLElement;
const updateToastTitle = document.getElementById('update-toast-title') as HTMLElement;
const updateToastSub = document.getElementById('update-toast-sub') as HTMLElement;
const updateToastProgress = document.getElementById('update-toast-progress') as HTMLElement;
const updateToastFill = document.getElementById('update-toast-fill') as HTMLElement;
const updateToastAction = document.getElementById('update-toast-action') as HTMLButtonElement;
const updateToastClose = document.getElementById('update-toast-close') as HTMLButtonElement;
const updateToastActions = document.getElementById('update-toast-actions') as HTMLElement;
let updateToastDismissed = false;

const viewEls: Record<MenuView, HTMLElement> = {
  home: document.getElementById('view-home') as HTMLElement,
  play: document.getElementById('view-play') as HTMLElement,
  leagues: document.getElementById('view-leagues') as HTMLElement,
  locker: document.getElementById('view-locker') as HTMLElement,
  shop: document.getElementById('view-shop') as HTMLElement,
  settings: document.getElementById('view-settings') as HTMLElement,
};

let lastBannerSeq = 0;
let currentMenuView: MenuView = 'home';
let currentShopTab: ShopTab = 'tables';
let currentLockerTab: GearTab = 'tables';
let resetArmed = false;
let resetTimer: number | null = null;
let shopFeedbackTimer: number | null = null;
let lockerFeedbackTimer: number | null = null;

const progress = new ProgressStore();
let selectedMode: GameMode = 'vs-ai';
let selectedLocalCount: 2 | 3 | 4 = 2;
let selectedDifficulty: AIDifficulty = 'medium';
let selectedLeague: League = LEAGUES[0];

const updater = new AppUpdater(renderUpdaterState);

function renderUpdaterState(u: UpdaterState): void {
  updateStatusText.textContent = u.message;

  const isDownloading = u.status === 'downloading';
  updateProgressWrap.classList.toggle('hidden', !isDownloading);
  updateProgressFill.style.width = `${u.progress}%`;

  if (u.status === 'checking') {
    btnCheckUpdates.textContent = 'Buscando…';
    btnCheckUpdates.disabled = true;
    btnCheckUpdates.classList.remove('off', 'accent');
  } else if (u.status === 'downloading') {
    btnCheckUpdates.textContent = `${u.progress}%`;
    btnCheckUpdates.disabled = true;
    btnCheckUpdates.classList.remove('off');
    btnCheckUpdates.classList.add('accent');
  } else if (u.status === 'available' || u.status === 'installing') {
    btnCheckUpdates.textContent = 'Actualizar';
    btnCheckUpdates.disabled = false;
    btnCheckUpdates.classList.remove('off');
    btnCheckUpdates.classList.add('accent');
  } else if (u.status === 'permission-needed') {
    btnCheckUpdates.textContent = 'Permitir';
    btnCheckUpdates.disabled = false;
    btnCheckUpdates.classList.remove('off');
    btnCheckUpdates.classList.add('accent');
  } else {
    btnCheckUpdates.textContent = 'Buscar';
    btnCheckUpdates.disabled = false;
    btnCheckUpdates.classList.remove('accent');
    btnCheckUpdates.classList.add('off');
  }

  // Non-blocking floating toast when a newer version is found/downloading
  const showToast =
    !updateToastDismissed &&
    (u.status === 'available' ||
      u.status === 'downloading' ||
      u.status === 'installing' ||
      u.status === 'permission-needed');
  updateToast.classList.toggle('hidden', !showToast);
  if (showToast) {
    const tag = u.latest?.tag ?? '';
    updateToastTitle.textContent =
      u.status === 'downloading'
        ? `Actualizando a ${tag}`
        : u.status === 'installing'
          ? `Instalando ${tag}`
          : u.status === 'permission-needed'
            ? 'Permiso requerido'
            : `Nueva versión ${tag}`;
    updateToastSub.textContent =
      u.status === 'downloading'
        ? `Descargando dentro de la app… ${u.progress}%`
        : u.status === 'permission-needed'
          ? 'Permite instalar para completar sin salir'
          : u.status === 'installing'
            ? 'Confirma para terminar de actualizar'
            : 'Pulsa para actualizar sin salir';
    updateToastProgress.classList.toggle('hidden', !isDownloading);
    updateToastFill.style.width = `${u.progress}%`;
    updateToastActions.classList.toggle('hidden', isDownloading);
    updateToastAction.textContent =
      u.status === 'permission-needed' ? 'Permitir' : 'Actualizar';
  }
}

async function handleUpdatePrimaryAction(): Promise<void> {
  const st = updater.getState().status;
  updateToastDismissed = false;
  if (st === 'available' || st === 'installing') {
    await updater.installUpdate();
  } else if (st === 'permission-needed') {
    await updater.openInstallPermission();
  } else {
    await updater.checkForUpdates(false);
  }
}

btnCheckUpdates.addEventListener('click', () => {
  void handleUpdatePrimaryAction();
});

updateToastAction.addEventListener('click', () => {
  void handleUpdatePrimaryAction();
});

updateToastClose.addEventListener('click', () => {
  updateToastDismissed = true;
  updateToast.classList.add('hidden');
});

const engine = new PoolGameEngine(canvas, progress, renderHUD, (p) => {
  powerFill.style.height = `${Math.round(p * 100)}%`;
  powerPct.textContent = `${Math.round(p * 100)}%`;
});

function showMenuView(view: MenuView): void {
  currentMenuView = view;
  menuCard.classList.toggle('leagues-mode', view === 'leagues');
  (Object.keys(viewEls) as MenuView[]).forEach((k) => {
    viewEls[k].classList.toggle('hidden', k !== view);
  });

  if (view !== 'settings' && resetArmed) {
    disarmReset();
  }
  renderMenuData();
  if (view === 'leagues') {
    requestAnimationFrame(() => scrollSelectedLeagueIntoView(false));
  }
}

function scrollSelectedLeagueIntoView(smooth: boolean): void {
  const active = leaguesList.querySelector('.league-card.selected') as HTMLElement | null;
  if (active) {
    active.scrollIntoView({
      behavior: smooth ? 'smooth' : 'auto',
      inline: 'center',
      block: 'nearest',
    });
  }
  updateLeagueNavButtons();
}

function updateLeagueNavButtons(): void {
  const maxScroll = Math.max(0, leaguesList.scrollWidth - leaguesList.clientWidth - 2);
  btnLeaguesPrev.disabled = leaguesList.scrollLeft <= 2;
  btnLeaguesNext.disabled = leaguesList.scrollLeft >= maxScroll;
}

btnLeaguesPrev.addEventListener('click', () => {
  leaguesList.scrollBy({ left: -280, behavior: 'smooth' });
});
btnLeaguesNext.addEventListener('click', () => {
  leaguesList.scrollBy({ left: 280, behavior: 'smooth' });
});
leaguesList.addEventListener('scroll', updateLeagueNavButtons, { passive: true });
leaguesList.addEventListener(
  'wheel',
  (ev) => {
    if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && leaguesList.scrollWidth > leaguesList.clientWidth) {
      ev.preventDefault();
      leaguesList.scrollLeft += ev.deltaY;
    }
  },
  { passive: false },
);

function showShopFeedback(text: string, isError: boolean): void {
  shopFeedback.textContent = text;
  shopFeedback.classList.remove('hidden', 'ok', 'err');
  shopFeedback.classList.add(isError ? 'err' : 'ok');
  if (shopFeedbackTimer !== null) clearTimeout(shopFeedbackTimer);
  shopFeedbackTimer = window.setTimeout(() => {
    shopFeedback.classList.add('hidden');
  }, 2400);
}

function disarmReset(): void {
  resetArmed = false;
  settingResetBtn.textContent = 'Reiniciar';
  settingResetBtn.classList.remove('armed');
  if (resetTimer !== null) {
    clearTimeout(resetTimer);
    resetTimer = null;
  }
}

function showLockerFeedback(text: string): void {
  lockerFeedback.textContent = text;
  lockerFeedback.classList.remove('hidden', 'err');
  lockerFeedback.classList.add('ok');
  if (lockerFeedbackTimer !== null) clearTimeout(lockerFeedbackTimer);
  lockerFeedbackTimer = window.setTimeout(() => {
    lockerFeedback.classList.add('hidden');
  }, 1900);
}

function buildBallSwatchHtml(skin: BallSkin): string {
  if (skin.style === 'wood') {
    const samples: Array<{ id: number; stripe?: boolean }> = [
      { id: 0 },
      { id: 1 },
      { id: 3 },
      { id: 9, stripe: true },
      { id: 8 },
    ];
    const dots = samples
      .map(({ id, stripe }) => {
        if (id === 0) {
          return `<span class="mini-ball-swatch wood" style="background:${skin.baseColor};"><i class="mini-cue-dot" style="background:${skin.cueDotColor};"></i></span>`;
        }
        return `<span class="mini-ball-swatch wood${stripe ? ' wood-stripe' : ''}" style="background:${skin.colors[id]};"><i class="mini-sticker-dot">${id}</i></span>`;
      })
      .join('');
    return `<div class="ball-set-preview">${dots}</div>`;
  }

  if (skin.style === 'holed') {
    const sampleIds = [0, 1, 2, 3, 8];
    const dots = sampleIds
      .map((id) => {
        if (id === 0) {
          return `<span class="mini-ball-swatch holed" style="background:${skin.baseColor};"><i class="mini-hole-a"></i><i class="mini-hole-b"></i><i class="mini-hole-c"></i></span>`;
        }
        return `<span class="mini-ball-swatch holed" style="background:${skin.colors[id]};"><i class="mini-hole-a"></i><i class="mini-hole-b"></i><i class="mini-hole-c"></i></span>`;
      })
      .join('');
    return `<div class="ball-set-preview">${dots}</div>`;
  }

  if (skin.style === 'plastic') {
    const sampleIds = [0, 1, 2, 3, 8];
    const dots = sampleIds
      .map((id) => {
        if (id === 0) {
          return `<span class="mini-ball-swatch plastic" style="background:${skin.baseColor};"><i class="mini-cue-dot" style="background:${skin.cueDotColor};"></i></span>`;
        }
        return `<span class="mini-ball-swatch plastic" style="background:${skin.colors[id]};"></span>`;
      })
      .join('');
    return `<div class="ball-set-preview">${dots}</div>`;
  }

  if (skin.style === 'water-crystal') {
    const sampleIds = [0, 1, 2, 3, 8];
    const dots = sampleIds
      .map((id) => {
        if (id === 0) {
          return `<span class="mini-ball-swatch crystal crystal-cue"><i class="mini-cue-dot" style="background:${skin.cueDotColor};"></i></span>`;
        }
        return `<span class="mini-ball-swatch crystal" style="--liq:${skin.colors[id]};"></span>`;
      })
      .join('');
    return `<div class="ball-set-preview">${dots}</div>`;
  }

  const sampleIds = [0, 1, 2, 3, 8];
  const dots = sampleIds
    .map((id) => {
      if (id === 0) {
        return `<span class="mini-ball-swatch" style="background:${skin.baseColor};"><i class="mini-cue-dot" style="background:${skin.cueDotColor};"></i></span>`;
      }
      return `<span class="mini-ball-swatch" style="background:${skin.colors[id]};"></span>`;
    })
    .join('');
  return `<div class="ball-set-preview">${dots}</div>`;
}

function setShopTab(tab: ShopTab): void {
  currentShopTab = tab;
  const map: Array<[ShopTab, HTMLButtonElement, HTMLElement]> = [
    ['tables', shopTabTables, shopPanelTables],
    ['cues', shopTabCues, shopPanelCues],
    ['balls', shopTabBalls, shopPanelBalls],
    ['sets', shopTabSets, shopPanelSets],
    ['specials', shopTabSpecials, shopPanelSpecials],
  ];
  for (const [k, btn, panel] of map) {
    const active = k === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.classList.toggle('hidden', !active);
  }
}

function setLockerTab(tab: GearTab): void {
  currentLockerTab = tab;
  const map: Array<[GearTab, HTMLButtonElement, HTMLElement]> = [
    ['tables', lockerTabTables, lockerPanelTables],
    ['cues', lockerTabCues, lockerPanelCues],
    ['balls', lockerTabBalls, lockerPanelBalls],
  ];
  for (const [k, btn, panel] of map) {
    const active = k === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.classList.toggle('hidden', !active);
  }
}

// Navigation wiring
navResumeBtn.addEventListener('click', () => engine.resumeMatch());
navPlayBtn.addEventListener('click', () => showMenuView('play'));
document.getElementById('nav-locker')?.addEventListener('click', () => {
  setLockerTab(currentLockerTab);
  showMenuView('locker');
});
document.getElementById('nav-shop')?.addEventListener('click', () => {
  setShopTab(currentShopTab);
  showMenuView('shop');
});
document.getElementById('btn-locker-to-shop')?.addEventListener('click', () => {
  setShopTab(currentLockerTab);
  showMenuView('shop');
});
document.getElementById('btn-shop-to-locker')?.addEventListener('click', () => {
  setLockerTab(currentShopTab === 'sets' || currentShopTab === 'specials' ? 'tables' : currentShopTab);
  showMenuView('locker');
});
document.getElementById('nav-settings')?.addEventListener('click', () => showMenuView('settings'));
shopTabTables.addEventListener('click', () => setShopTab('tables'));
shopTabCues.addEventListener('click', () => setShopTab('cues'));
shopTabBalls.addEventListener('click', () => setShopTab('balls'));
shopTabSets.addEventListener('click', () => setShopTab('sets'));
shopTabSpecials.addEventListener('click', () => setShopTab('specials'));
lockerTabTables.addEventListener('click', () => setLockerTab('tables'));
lockerTabCues.addEventListener('click', () => setLockerTab('cues'));
lockerTabBalls.addEventListener('click', () => setLockerTab('balls'));
document.querySelectorAll('.back-btn').forEach((btn) => {
  btn.addEventListener('click', () => showMenuView('home'));
});

// Play mode selectors (UN JUGADOR opens the 10-league menu directly!)
document.querySelectorAll('#mode-grid .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-mode') as GameMode;
    selectedMode = mode;
    document
      .querySelectorAll('#mode-grid .choice-btn')
      .forEach((b) => b.classList.toggle('selected', b === btn));
    localCountWrap.classList.toggle('hidden', mode !== 'local');

    if (mode === 'vs-ai') {
      btnPlay.textContent = 'Elegir Liga';
      showMenuView('leagues');
      return;
    }
    btnPlay.textContent =
      mode === 'local' ? `Iniciar Local (${selectedLocalCount}J)` : 'Iniciar Partida';
  });
});

document.querySelectorAll('#local-count-grid .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const count = Number(btn.getAttribute('data-count')) as 2 | 3 | 4;
    selectedLocalCount = count;
    document
      .querySelectorAll('#local-count-grid .choice-btn')
      .forEach((b) => b.classList.toggle('selected', b === btn));
    if (selectedMode === 'local') {
      btnPlay.textContent = `Iniciar Local (${selectedLocalCount}J)`;
    }
  });
});

btnLeaguesBack.addEventListener('click', () => showMenuView('play'));

btnLeaguePlay.addEventListener('click', () => {
  const maxUnlocked = progress.getData().highestUnlockedLeague;
  if (selectedLeague.tier > maxUnlocked) return;
  selectedMode = 'vs-ai';
  selectedDifficulty = selectedLeague.difficulty;
  engine.startMatch('vs-ai', selectedLeague.difficulty, selectedLeague);
});

// Settings wiring
settingNameInput.addEventListener('change', () => {
  progress.setPlayerName(settingNameInput.value);
  settingNameInput.value = progress.getData().playerName;
});

settingSoundBtn.addEventListener('click', () => {
  const next = !progress.getSettings().muted;
  progress.updateSettings({ muted: next });
  engine.syncSettings();
  renderMenuData();
});

settingHapticsBtn.addEventListener('click', () => {
  const next = !progress.getSettings().haptics;
  progress.updateSettings({ haptics: next });
  renderMenuData();
});

document.querySelectorAll('#guide-grid .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-guide') as AimGuideMode;
    progress.updateSettings({ aimGuideMode: mode });
    renderMenuData();
  });
});

settingResetBtn.addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    settingResetBtn.textContent = '¿Seguro? Pulsa otra vez';
    settingResetBtn.classList.add('armed');
    resetTimer = window.setTimeout(disarmReset, 3500);
    return;
  }
  progress.reset();
  engine.syncSettings();
  disarmReset();
  renderMenuData();
});

function renderMenuData(): void {
  const data = progress.getData();
  (document.getElementById('stat-wins') as HTMLElement).textContent = String(
    data.wins,
  );
  (document.getElementById('stat-streak') as HTMLElement).textContent = String(
    data.bestStreak,
  );
  (document.getElementById('stat-balls') as HTMLElement).textContent = String(
    data.ballsPocketed,
  );
  (document.getElementById('menu-level-badge') as HTMLElement).textContent =
    `Nivel ${data.level}`;
  (document.getElementById('menu-coins-badge') as HTMLElement).innerHTML =
    `<span class="coin-dot"></span>${data.coins}`;

  // Leagues list (1..10 progressive career ladder)
  const maxUnlocked = data.highestUnlockedLeague;
  if (selectedLeague.tier > maxUnlocked) {
    selectedLeague =
      LEAGUES.find((l) => l.tier === maxUnlocked) ?? LEAGUES[0];
  }
  leaguesProgressPill.textContent = `${maxUnlocked}/${LEAGUES.length} desbloqueadas`;
  leaguesList.innerHTML = '';

  for (const league of LEAGUES) {
    const locked = league.tier > maxUnlocked;
    const winsCount = data.leagueWins[league.id] ?? 0;
    const curRound = progress.getLeagueRound(league.id);
    const curRival = league.rivals[curRound] ?? league.rivals[0];
    const roundLabel = TOURNAMENT_ROUND_LABELS[curRound] ?? 'Ronda';
    const isSelected = selectedLeague.id === league.id;

    const starsEarned = Math.min(TOURNAMENT_WINS_REQUIRED, winsCount);
    const pipsHtml = Array.from({ length: TOURNAMENT_WINS_REQUIRED }, (_, i) => {
      const done = i < starsEarned;
      return `<span class="tourney-star${done ? ' done' : ''}" aria-hidden="true">
        <svg viewBox="0 0 24 24" class="tourney-star-svg">
          <path d="M12 2.4l2.92 5.92 6.53.95-4.73 4.6 1.12 6.51L12 17.3l-5.84 3.08 1.12-6.51-4.73-4.6 6.53-.95L12 2.4z" />
        </svg>
      </span>`;
    }).join('');

    const card = document.createElement('button');
    card.className = `league-card${isSelected ? ' selected' : ''}${locked ? ' locked' : ''}`;
    card.disabled = locked;
    card.innerHTML = `
      <div class="league-art-wrap">
        <img class="league-art-img" src="${league.imageUrl}" alt="${league.name}" loading="lazy" draggable="false" />
        <div class="league-art-scrim"></div>
        <div class="league-tier-badge" style="background:${locked ? '#1e293b' : league.accentColor};">
          ${league.tier}
        </div>
        <div class="league-art-top-right">
          ${winsCount > 0 ? `<span class="league-won-badge" aria-label="Veces que has ganado el torneo: ${winsCount}"><span class="league-won-count">🏆 ${winsCount}</span><span class="league-won-text">Veces que has ganado el torneo</span></span>` : ''}
        </div>
        ${locked ? '<div class="league-lock-overlay"><span class="league-lock-chip">🔒 Bloqueada</span></div>' : ''}
      </div>
      <div class="league-body">
        <div class="league-name-row">
          <strong>${league.name}</strong>
        </div>
        <div class="league-desc">${league.description}</div>
        <div class="league-footer">
          <div class="league-meta">
            <span>${roundLabel}: <b>${curRival}</b></span>
            ${locked ? '' : `<span class="tourney-pips" title="Torneos ganados en esta liga (${starsEarned}/${TOURNAMENT_WINS_REQUIRED})">${pipsHtml}</span>`}
          </div>
          <div class="league-reward">
            <span class="league-coins">+${league.rewardCoins}</span>
            <span class="league-xp">${league.rewardXp} XP</span>
          </div>
        </div>
      </div>
    `;
    if (!locked) {
      card.addEventListener('click', () => {
        selectedLeague = league;
        renderMenuData();
        requestAnimationFrame(() => scrollSelectedLeagueIntoView(true));
      });
    }
    leaguesList.appendChild(card);
  }
  requestAnimationFrame(updateLeagueNavButtons);
  const activeRoundIdx = progress.getLeagueRound(selectedLeague.id);
  const activeRoundLabel = TOURNAMENT_ROUND_LABELS[activeRoundIdx] ?? 'Ronda';
  const activeRival = selectedLeague.rivals[activeRoundIdx] ?? selectedLeague.rivals[0];
  btnLeaguePlay.textContent = `${activeRoundLabel} · ${activeRival}`;

  // Counters for MI EQUIPO (owned) and TIENDA (purchasable items only — no tournament or special rewards)
  const ownedTables = FELT_THEMES.filter((t) => data.unlockedFelts.includes(t.id));
  const lockedTables = FELT_THEMES.filter(
    (t) =>
      !data.unlockedFelts.includes(t.id) &&
      t.unlockLeagueTier === undefined &&
      !t.specialOnly,
  );
  const ownedCues = CUE_SKINS.filter((c) => data.unlockedCues.includes(c.id));
  const lockedCues = CUE_SKINS.filter(
    (c) => !data.unlockedCues.includes(c.id) && !c.specialOnly,
  );
  const ownedBalls = BALL_SKINS.filter((b) => data.unlockedBallSets.includes(b.id));
  const lockedBalls = BALL_SKINS.filter(
    (b) => !data.unlockedBallSets.includes(b.id) && !b.specialOnly,
  );
  const availableSets = SHOP_SETS.filter((s) => progress.getShopSetPrice(s.id).missingCount > 0);
  const availableSpecials = SPECIAL_SETS.filter((s) => !progress.isSpecialSetOwned(s.id));

  lockerCountTables.textContent = String(ownedTables.length);
  lockerCountCues.textContent = String(ownedCues.length);
  lockerCountBalls.textContent = String(ownedBalls.length);
  shopCountTables.textContent = String(lockedTables.length);
  shopCountCues.textContent = String(lockedCues.length);
  shopCountBalls.textContent = String(lockedBalls.length);
  shopCountSets.textContent = String(availableSets.length);
  shopCountSpecials.textContent = String(availableSpecials.length);

  // === MI EQUIPO: Owned items only (instant equip) ===
  lockerTableGrid.innerHTML = '';
  for (const theme of ownedTables) {
    const active = data.selectedFelt === theme.id;
    const btn = document.createElement('button');
    btn.className = `choice-btn${active ? ' selected' : ''}`;
    btn.innerHTML = `
      <div class="theme-swatch" style="background:${theme.feltMain};border-color:${theme.railWood};"></div>
      <strong>${theme.name}</strong>
      <span>${active ? '✓ Equipado' : 'Usar mesa'}</span>
    `;
    btn.addEventListener('click', () => {
      progress.selectOrUnlockFelt(theme.id as FeltThemeId);
      showLockerFeedback(`Mesa ${theme.name} equipada`);
      renderMenuData();
    });
    lockerTableGrid.appendChild(btn);
  }

  lockerCueGrid.innerHTML = '';
  for (const cue of ownedCues) {
    const active = data.selectedCue === cue.id;
    const btn = document.createElement('button');
    btn.className = `choice-btn${active ? ' selected' : ''}`;
    const previewUrl = getCuePreviewDataUrl(cue);
    btn.innerHTML = `
      <div class="cue-preview-wrap">
        <img class="cue-preview-img" src="${previewUrl}" alt="${cue.name}" draggable="false" />
      </div>
      <strong>${cue.name}</strong>
      <span>${active ? '✓ Equipado' : 'Usar palo'}</span>
    `;
    btn.addEventListener('click', () => {
      progress.selectOrUnlockCue(cue.id as CueSkinId);
      showLockerFeedback(`Palo ${cue.name} equipado`);
      renderMenuData();
    });
    lockerCueGrid.appendChild(btn);
  }

  lockerBallGrid.innerHTML = '';
  for (const skin of ownedBalls) {
    const active = data.selectedBallSet === skin.id;
    const btn = document.createElement('button');
    btn.className = `choice-btn${active ? ' selected' : ''}`;
    btn.innerHTML = `
      ${buildBallSwatchHtml(skin)}
      <strong>${skin.name}</strong>
      <span>${active ? '✓ Equipado' : 'Usar bolas'}</span>
    `;
    btn.addEventListener('click', () => {
      progress.selectOrUnlockBallSkin(skin.id as BallSkinId);
      showLockerFeedback(`Bolas ${skin.name} equipadas`);
      renderMenuData();
    });
    lockerBallGrid.appendChild(btn);
  }

  // === TIENDA: Unowned items only (buy with coins or win via league) ===
  const renderShopEmpty = (grid: HTMLElement, label: string): void => {
    grid.innerHTML = `<div class="shop-empty">¡Ya tienes todos los ${label}! Equípalos en <strong>Mi Equipo</strong>.</div>`;
  };

  if (lockedTables.length === 0) {
    renderShopEmpty(themeGrid, 'estilos de mesa');
  } else {
    themeGrid.innerHTML = '';
    for (const theme of lockedTables) {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      const unlockLabel = theme.unlockLeagueTier !== undefined
        ? `🏆 Liga ${theme.unlockLeagueTier}`
        : `🪙 ${theme.cost}`;
      btn.innerHTML = `
        <div class="theme-swatch" style="background:${theme.feltMain};border-color:${theme.railWood};"></div>
        <strong>${theme.name}</strong>
        <span>${unlockLabel}</span>
      `;
      btn.addEventListener('click', () => {
        const res = progress.selectOrUnlockFelt(theme.id as FeltThemeId);
        if (!res.ok && res.reason) {
          showShopFeedback(res.reason, true);
        } else {
          showShopFeedback(`¡${theme.name} comprado y equipado!`, false);
        }
        renderMenuData();
      });
      themeGrid.appendChild(btn);
    }
  }

  if (lockedCues.length === 0) {
    renderShopEmpty(cueGrid, 'palos');
  } else {
    cueGrid.innerHTML = '';
    for (const cue of lockedCues) {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      const previewUrl = getCuePreviewDataUrl(cue);
      btn.innerHTML = `
        <div class="cue-preview-wrap">
          <img class="cue-preview-img" src="${previewUrl}" alt="${cue.name}" draggable="false" />
        </div>
        <strong>${cue.name}</strong>
        <span>🪙 ${cue.cost}</span>
      `;
      btn.addEventListener('click', () => {
        const res = progress.selectOrUnlockCue(cue.id as CueSkinId);
        if (!res.ok && res.reason) {
          showShopFeedback(res.reason, true);
        } else {
          showShopFeedback(`¡Palo ${cue.name} comprado y equipado!`, false);
        }
        renderMenuData();
      });
      cueGrid.appendChild(btn);
    }
  }

  if (lockedBalls.length === 0) {
    renderShopEmpty(ballGrid, 'juegos de bolas');
  } else {
    ballGrid.innerHTML = '';
    for (const skin of lockedBalls) {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `
        ${buildBallSwatchHtml(skin)}
        <strong>${skin.name}</strong>
        <span>🪙 ${skin.cost}</span>
      `;
      btn.addEventListener('click', () => {
        const res = progress.selectOrUnlockBallSkin(skin.id as BallSkinId);
        if (!res.ok && res.reason) {
          showShopFeedback(res.reason, true);
        } else {
          showShopFeedback(`¡Bolas ${skin.name} compradas y equipadas!`, false);
        }
        renderMenuData();
      });
      ballGrid.appendChild(btn);
    }
  }

  if (availableSets.length === 0) {
    renderShopEmpty(setGrid, 'sets');
  } else {
    setGrid.innerHTML = '';
    for (const set of availableSets) {
      const felt = FELT_THEMES.find((t) => t.id === set.feltId);
      const cue = CUE_SKINS.find((c) => c.id === set.cueId);
      const ballSkin = BALL_SKINS.find((b) => b.id === set.ballSetId);
      if (!felt || !cue || !ballSkin) continue;

      const { price, original, missingCount } = progress.getShopSetPrice(set.id);
      const cueUrl = getCuePreviewDataUrl(cue);
      const btn = document.createElement('button');
      btn.className = 'choice-btn set-card-btn';
      btn.innerHTML = `
        <span class="set-discount-badge">-20%</span>
        <div class="set-preview-stack">
          <div class="theme-swatch" style="background:${felt.feltMain};border-color:${felt.railWood};margin-bottom:0;"></div>
          <div class="cue-preview-wrap" style="margin-bottom:0;">
            <img class="cue-preview-img" src="${cueUrl}" alt="${cue.name}" draggable="false" />
          </div>
          ${buildBallSwatchHtml(ballSkin)}
        </div>
        <strong>${set.name}</strong>
        <span class="set-items-label">${set.description}</span>
        <span class="set-price-row">
          <s class="set-old-price">${original}</s>
          <b>🪙 ${price}</b>
          ${missingCount < 3 ? `<em class="set-partial">(${missingCount}/3 faltan)</em>` : ''}
        </span>
      `;
      btn.addEventListener('click', () => {
        const res = progress.buyShopSet(set.id as ShopSetId);
        if (!res.ok && res.reason) {
          showShopFeedback(res.reason, true);
        } else {
          showShopFeedback(`¡${set.name} desbloqueado y equipado!`, false);
        }
        renderMenuData();
      });
      setGrid.appendChild(btn);
    }
  }

  // === TIENDA -> ESPECIALES: Mythic animated themed bundles ===
  if (availableSpecials.length === 0) {
    renderShopEmpty(specialGrid, 'sets especiales');
  } else {
    specialGrid.innerHTML = '';
    for (const sp of availableSpecials) {
      const felt = FELT_THEMES.find((t) => t.id === sp.feltId);
      const cue = CUE_SKINS.find((c) => c.id === sp.cueId);
      const ballSkin = BALL_SKINS.find((b) => b.id === sp.ballSetId);
      if (!felt || !cue || !ballSkin) continue;

      const cueUrl = getCuePreviewDataUrl(cue);
      const card = document.createElement('button');
      card.className = 'special-card';
      card.innerHTML = `
        <div class="special-shimmer"></div>
        <div class="special-head">
          <span class="special-tag">✦ ${sp.tagline}</span>
          <span class="special-price">🪙 ${sp.cost.toLocaleString('es-ES')}</span>
        </div>
        <div class="special-title">${sp.name}</div>
        <div class="special-desc">${sp.description}</div>
        <div class="special-preview-row">
          <div class="special-felt-swatch" style="background:linear-gradient(135deg,${felt.feltLight},${felt.feltMain},${felt.feltDark});border-color:${felt.pocketMetal};box-shadow:0 0 12px ${sp.accentColor}44;">
            <span>Tapete Atlántida</span>
          </div>
          <div class="special-balls-box">
            ${buildBallSwatchHtml(ballSkin)}
          </div>
        </div>
        <div class="special-cue-box">
          <img class="special-cue-img" src="${cueUrl}" alt="${cue.name}" draggable="false" />
        </div>
        <div class="special-cta">Adquirir y equipar · VFX de agua y destellos</div>
      `;
      card.addEventListener('click', () => {
        const res = progress.buySpecialSet(sp.id as SpecialSetId);
        if (!res.ok && res.reason) {
          showShopFeedback(res.reason, true);
        } else {
          showShopFeedback(`¡${sp.name} desbloqueado y equipado!`, false);
        }
        renderMenuData();
      });
      specialGrid.appendChild(card);
    }
  }

  // Settings values
  if (document.activeElement !== settingNameInput) {
    settingNameInput.value = data.playerName;
  }
  settingSoundBtn.textContent = data.settings.muted ? 'Silenciado' : 'Activado';
  settingSoundBtn.classList.toggle('off', data.settings.muted);
  settingHapticsBtn.textContent = data.settings.haptics ? 'Activado' : 'Desactivado';
  settingHapticsBtn.classList.toggle('off', !data.settings.haptics);

  document.querySelectorAll('#guide-grid .choice-btn').forEach((btn) => {
    btn.classList.toggle(
      'selected',
      btn.getAttribute('data-guide') === data.settings.aimGuideMode,
    );
  });
}

btnPlay.addEventListener('click', () => {
  if (selectedMode === 'vs-ai') {
    showMenuView('leagues');
    return;
  }
  engine.startMatch(
    selectedMode,
    selectedDifficulty,
    null,
    selectedMode === 'local' ? selectedLocalCount : 2,
  );
});

btnMenu.addEventListener('click', () => {
  showMenuView('home');
  engine.returnToMenu();
});

btnGoMenu.addEventListener('click', () => {
  showMenuView('home');
  engine.returnToMenu();
});

btnGoRematch.addEventListener('click', () => {
  engine.startMatch(
    selectedMode,
    selectedDifficulty,
    selectedMode === 'vs-ai' ? selectedLeague : null,
    selectedMode === 'local' ? selectedLocalCount : 2,
  );
});

btnMute.addEventListener('click', () => {
  engine.toggleMute();
});

btnRerack.addEventListener('click', () => {
  engine.rerackPractice();
});

btnNudgeLeft.addEventListener('click', () => engine.nudgeAim(-0.015));
btnNudgeRight.addEventListener('click', () => engine.nudgeAim(0.015));

// Spin pad interaction
let draggingSpin = false;
function updateSpinFromEvent(ev: PointerEvent): void {
  const rect = spinPad.getBoundingClientRect();
  const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
  engine.setSpin({ x: nx, y: -ny });
}
spinPad.addEventListener('pointerdown', (ev) => {
  draggingSpin = true;
  spinPad.setPointerCapture(ev.pointerId);
  updateSpinFromEvent(ev);
});
spinPad.addEventListener('pointermove', (ev) => {
  if (!draggingSpin) return;
  updateSpinFromEvent(ev);
});
spinPad.addEventListener('pointerup', () => {
  draggingSpin = false;
});
spinPad.addEventListener('dblclick', () => {
  engine.setSpin({ x: 0, y: 0 });
});

// Power bar drag-to-shoot interaction
let draggingPower = false;
let currentPowerRatio = 0;

function updatePowerFromEvent(ev: PointerEvent): void {
  const rect = powerTrack.getBoundingClientRect();
  const ratio = 1 - (ev.clientY - rect.top) / rect.height;
  currentPowerRatio = Math.max(0, Math.min(1, ratio));
  powerFill.style.height = `${Math.round(currentPowerRatio * 100)}%`;
  powerPct.textContent = `${Math.round(currentPowerRatio * 100)}%`;
  engine.setPowerPreview(currentPowerRatio);
}

powerTrack.addEventListener('pointerdown', (ev) => {
  draggingPower = true;
  engine.setUiPowerLock(true);
  powerTrack.setPointerCapture(ev.pointerId);
  updatePowerFromEvent(ev);
});
powerTrack.addEventListener('pointermove', (ev) => {
  if (!draggingPower) return;
  updatePowerFromEvent(ev);
});
powerTrack.addEventListener('pointerup', () => {
  if (!draggingPower) return;
  draggingPower = false;
  engine.setUiPowerLock(false);
  const shootPower = currentPowerRatio;
  currentPowerRatio = 0;
  powerFill.style.height = '0%';
  powerPct.textContent = '0%';
  engine.fireShot(shootPower);
});
powerTrack.addEventListener('pointercancel', () => {
  draggingPower = false;
  engine.setUiPowerLock(false);
  currentPowerRatio = 0;
  powerFill.style.height = '0%';
  powerPct.textContent = '0%';
  engine.setPowerPreview(0);
});

function renderBallDots(container: HTMLElement, snap: GameSnapshot, idx: 0 | 1): void {
  container.innerHTML = '';
  const group = snap.players[idx].group;
  if (!group) return;
  const ids = group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  for (const id of ids) {
    const ball = snap.balls.find((b) => b.id === id);
    const dot = document.createElement('span');
    dot.className = `ball-dot${group === 'stripe' ? ' stripe' : ''}${ball?.pocketed ? ' pocketed' : ''}`;
    dot.style.backgroundColor = BALL_COLORS[id];
    container.appendChild(dot);
  }
}

function renderHUD(snap: GameSnapshot): void {
  menuOverlay.classList.toggle('hidden', snap.phase !== 'menu');
  gameOverOverlay.classList.toggle('hidden', snap.phase !== 'game-over');
  controlRail.classList.toggle(
    'hidden',
    snap.phase === 'menu' || snap.phase === 'game-over',
  );
  btnRerack.style.display =
    snap.mode === 'practice' && snap.phase !== 'menu' ? 'inline-block' : 'none';
  btnMute.textContent = snap.muted ? '🔇' : '🔊';

  const isThreeLocal = snap.mode === 'local' && snap.players.length === 3;
  const isFourLocal = snap.mode === 'local' && snap.players.length === 4;

  p0Chip.classList.toggle('hidden', isThreeLocal);
  p1Chip.classList.toggle('hidden', isThreeLocal);
  multiChips.classList.toggle('hidden', !isThreeLocal);

  const groupLabel = (g: 'solid' | 'stripe' | null, isPractice: boolean): string => {
    if (isPractice) return 'Libre';
    if (g === 'solid') return 'Lisas (1–7)';
    if (g === 'stripe') return 'Rayadas (9–15)';
    return 'Mesa abierta';
  };

  if (isThreeLocal) {
    multiChips.innerHTML = '';
    snap.players.forEach((pl, idx) => {
      const chip = document.createElement('div');
      chip.className = `multi-chip${snap.phase !== 'menu' && snap.currentTurn === idx ? ' active' : ''}`;
      chip.innerHTML = `<strong>${pl.name}</strong><span>${pl.score ?? 0} pts</span>`;
      multiChips.appendChild(chip);
    });
  } else if (isFourLocal) {
    const activeTeam = snap.players[snap.currentTurn]?.team ?? ((snap.currentTurn % 2) as 0 | 1);
    const activeName = snap.players[snap.currentTurn]?.name ?? '';
    p0Name.textContent = `Eq. 1 · ${snap.players[0].name.split(' ')[0]} & J3`;
    p1Name.textContent = `Eq. 2 · J2 & J4`;
    p0Group.textContent = `${activeTeam === 0 ? `▸ ${activeName} · ` : ''}${groupLabel(snap.players[0].group, false)}`;
    p1Group.textContent = `${activeTeam === 1 ? `▸ ${activeName} · ` : ''}${groupLabel(snap.players[1].group, false)}`;
    p0Chip.classList.toggle('active', snap.phase !== 'menu' && activeTeam === 0);
    p1Chip.classList.toggle('active', snap.phase !== 'menu' && activeTeam === 1);
    renderBallDots(p0Dots, snap, 0);
    renderBallDots(p1Dots, snap, 1);
  } else {
    p0Name.textContent = snap.players[0].name;
    p1Name.textContent = snap.players[1].name;
    p0Group.textContent = groupLabel(snap.players[0].group, snap.mode === 'practice');
    p1Group.textContent = groupLabel(snap.players[1].group, snap.mode === 'practice');
    p0Chip.classList.toggle('active', snap.phase !== 'menu' && snap.currentTurn === 0);
    p1Chip.classList.toggle('active', snap.phase !== 'menu' && snap.currentTurn === 1);
    renderBallDots(p0Dots, snap, 0);
    renderBallDots(p1Dots, snap, 1);
  }

  statusMsg.textContent = snap.message;
  statusMsg.classList.toggle('foul', snap.foul);

  spinDot.style.left = `${(snap.spin.x * 0.5 + 0.5) * 100}%`;
  spinDot.style.top = `${(-snap.spin.y * 0.5 + 0.5) * 100}%`;

  if (snap.phase === 'menu' || snap.phase === 'game-over') {
    turnBannerEl.classList.remove('show', 'p0', 'p1', 'ai');
  } else if (snap.turnBanner && snap.turnBanner.seq !== lastBannerSeq) {
    lastBannerSeq = snap.turnBanner.seq;
    turnBannerTitle.textContent = snap.turnBanner.title;
    turnBannerSub.textContent = snap.turnBanner.subtitle;
    turnBannerEl.classList.remove('show', 'p0', 'p1', 'ai');
    void turnBannerEl.offsetWidth;
    turnBannerEl.classList.add('show', snap.turnBanner.variant);
  }

  if (snap.phase === 'menu') {
    navResumeBtn.classList.toggle('hidden', !snap.canResume);
    navPlayBtn.classList.toggle('secondary-mode', snap.canResume);
    navPlayLabel.textContent = snap.canResume ? 'NUEVA PARTIDA' : 'JUGAR';
    renderMenuData();
  }

  if (snap.phase === 'game-over') {
    const winnerName =
      snap.winner !== null ? snap.players[snap.winner].name : 'Jugador';
    const r = snap.rewards;
    const titleEl = document.getElementById('go-title') as HTMLElement;
    const reasonEl = document.getElementById('go-reason') as HTMLElement;

    if (r?.tournamentWon && snap.activeLeague) {
      titleEl.textContent = `🏆 ¡Campeón!`;
      reasonEl.textContent = `Conquistaste ${snap.activeLeague.name} (3/3 seguidas)`;
      btnGoRematch.textContent = 'Jugar otra vez';
    } else if (r?.nextRound !== undefined && snap.activeLeague) {
      const nextLbl = TOURNAMENT_ROUND_LABELS[r.nextRound] ?? 'Siguiente Ronda';
      const nextRival = snap.activeLeague.rivals[r.nextRound] ?? '';
      titleEl.textContent = `¡Ronda ganada! (${r.nextRound}/3)`;
      reasonEl.textContent = `Siguiente: ${nextLbl} vs ${nextRival}`;
      btnGoRematch.textContent = nextLbl === 'Final' ? 'Jugar Final' : 'Siguiente Ronda';
    } else if (r?.tournamentEliminated && snap.activeLeague) {
      titleEl.textContent = 'Eliminado (0/3)';
      reasonEl.textContent = `${winnerName} te sacó de ${snap.activeLeague.name}`;
      btnGoRematch.textContent = 'Reintentar Torneo';
    } else if (snap.mode === 'local' && snap.players.length === 4 && snap.winner !== null) {
      const winTeam = snap.players[snap.winner].team ?? ((snap.winner % 2) as 0 | 1);
      const teamMembers = snap.players
        .filter((p) => p.team === winTeam)
        .map((p) => p.name)
        .join(' & ');
      titleEl.textContent = `¡Equipo ${winTeam + 1} gana!`;
      reasonEl.textContent = `${teamMembers} · ${snap.winReason ?? ''}`;
      btnGoRematch.textContent = 'Revancha';
    } else if (snap.mode === 'local' && snap.players.length === 3) {
      const ranking = [...snap.players]
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .map((p, i) => `${i + 1}.º ${p.name} (${p.score ?? 0} pts)`)
        .join(' · ');
      titleEl.textContent = `¡${winnerName} gana!`;
      reasonEl.textContent = ranking;
      btnGoRematch.textContent = 'Revancha';
    } else {
      titleEl.textContent = `¡${winnerName} gana!`;
      reasonEl.textContent = snap.winReason ?? '';
      btnGoRematch.textContent = 'Revancha';
    }

    const rewardsEl = document.getElementById('go-rewards') as HTMLElement;
    if (r) {
      rewardsEl.style.display = 'block';
      const extras: string[] = [];
      if (r.leveledUp) extras.push('¡Subiste de nivel!');
      if (r.unlockedLeagueName) extras.push(`¡Liga: ${r.unlockedLeagueName}!`);
      if (r.unlockedTableName) extras.push(`¡Mesa desbloqueada: ${r.unlockedTableName}!`);
      rewardsEl.textContent = `+${r.coinsEarned} monedas · +${r.xpEarned} XP${extras.length ? ` · ${extras.join(' · ')}` : ''}`;
    } else {
      rewardsEl.style.display = 'none';
    }
  }
}

showMenuView(currentMenuView);
// Automatically check GitHub Releases for newer tags on every launch
void updater.initAndAutoCheck();
