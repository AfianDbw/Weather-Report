var isMoving = true;
let isMainMenu = true;
let isStartingFromMenu = false;
let isJumping = false;
let isFallingIntoGap = false;
let isGameOver = false;
let isGameOverBgmFadingOut = false;
let groundOffset = 0;
let spawnTimer = 0;
let nextSpawnInterval = 360;
const minGapDistance = 900;

let playTimeMs = 0;
let distanceTraveledPx = 0;
const distanceMetersPerPixel = 0.05;
const shopWidth = 340;
const minShopDistance = 1350;
const shopSafeMarginLeft = 360;  // jarak aman di sisi kiri toko
const shopSafeMarginRight = 360; // jarak aman di sisi kanan toko
const shops = [];

// Posisi toko tepat beberapa piksel/meter di samping pintu masuk gua
const caveShopOffsetX = -390; // di samping kiri pintu masuk gua (caveLeftX)
const caveShopTriggerTimeMs = 117000; // muncul pada detik ke-117 tiap area
const areaSpawnCutoffTimeMs = 115000; // mulai detik ke-115 ke atas tidak ada spawn baru
const caveCalmLeftMargin = 520;
const caveCalmRightMargin = 220;
let hasSpawnedShopForCurrentArea = false;

const foodWidth = 52;
const foodOffsetX = 145;

const areaOrder = ['sunset', 'snow', 'cyber'];
const areaDurationMs = 120000; // 2 menit (120 detik) per area sebelum gua muncul
const caveLengthMultiplier = 2;
let currentAreaIndex = 0;
let currentArea = areaOrder[0];
let areaTimerMs = 0;
let cavePhase = 'idle';
let caveLeftX = window.innerWidth;
let caveTargetArea = 'snow';
let hasSwitchedAreaMidCave = false;

// State transisi cahaya putih & teleportasi area di tengah gua
const caveFlashFadeInMs = 260;
const caveFlashHoldMs = 90;
const caveFlashFadeOutMs = 340;
let caveFlashActive = false;
let caveFlashStage = 'none'; // 'fade-in' | 'hold' | 'fade-out' | 'none'
let caveFlashTimerMs = 0;
let caveFlashOpacity = 0;
let hasTeleportedDuringFlash = false;

// Identitas judul & ikon web
const WEB_TITLE = 'Deadly Adventure';
const WEB_ICON_PATH = 'asset/icon/icon.png';

function syncDocumentBranding() {
    document.title = WEB_TITLE;

    const headEl = document.head || document.getElementsByTagName('head')[0];
    if (!headEl) return;

    let iconLink = headEl.querySelector('link[rel="icon"]');
    if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        headEl.appendChild(iconLink);
    }
    iconLink.type = 'image/png';
    iconLink.href = WEB_ICON_PATH;
}

// Pengaturan volume BGM & SFX (tersimpan di localStorage)
const AUDIO_SETTINGS_KEY = 'dinoRunAudioSettingsV1';
function loadAudioSettings() {
    try {
        const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                bgm: typeof parsed.bgm === 'number' ? Math.max(0, Math.min(1, parsed.bgm)) : 0.65,
                sfx: typeof parsed.sfx === 'number' ? Math.max(0, Math.min(1, parsed.sfx)) : 0.8
            };
        }
    } catch (_) {}
    return { bgm: 0.65, sfx: 0.8 };
}

const audioSettings = loadAudioSettings();
let bgmMaxVolume = audioSettings.bgm;
let sfxVolume = audioSettings.sfx;
let hasPressedAnyOnMenu = false;
let isSettingsOpen = false;

function saveAudioSettings() {
    try {
        localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({
            bgm: bgmMaxVolume,
            sfx: sfxVolume
        }));
    } catch (_) {}
}

// Pengaturan BGM main menu, area & game over
const mainMenuBgmPath = 'asset/bgm/mainmenu.mp3';
const gameOverBgmPath = 'asset/bgm/gameover.ogx';
const bgmTrackPaths = {
    sunset: 'asset/bgm/sunset.mp3',
    snow: 'asset/bgm/snowy.mp3',
    cyber: 'asset/bgm/cyber.mp3'
};
const bgmFadeOutDurationMs = 1000; // 1 detik sebelum transisi
const gameOverBgmFadeOutDurationMs = 1400; // durasi fade out BGM area saat kalah
const bgmFadeInDurationMs = 600;
let currentBgmArea = null;
let currentBgmVolume = 0;
let pendingBgmUnlockArea = null;
let pendingMainMenuBgmUnlock = false;
let pendingGameOverBgmUnlock = false;
let gameOverBgmRafId = null;
let gameOverBgmLastTime = 0;
const bgmAudioMap = {};

const mainMenuBgmAudio = new Audio(mainMenuBgmPath);
mainMenuBgmAudio.loop = true;
mainMenuBgmAudio.preload = 'auto';
mainMenuBgmAudio.volume = bgmMaxVolume;

const gameOverBgmAudio = new Audio(gameOverBgmPath);
gameOverBgmAudio.loop = true;
gameOverBgmAudio.preload = 'auto';
gameOverBgmAudio.volume = bgmMaxVolume;

for (const [areaKey, trackSrc] of Object.entries(bgmTrackPaths)) {
    const audio = new Audio(trackSrc);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    bgmAudioMap[areaKey] = audio;
}

function applyAudioVolumeSettings() {
    if (isMainMenu && !isGameOver) {
        mainMenuBgmAudio.volume = bgmMaxVolume;
    }
    if (isGameOver) {
        gameOverBgmAudio.volume = bgmMaxVolume;
    }
    const activeAudio = bgmAudioMap[currentBgmArea || currentArea];
    if (activeAudio && !activeAudio.paused && !isGameOverBgmFadingOut && !isMainMenu) {
        activeAudio.volume = Math.min(bgmMaxVolume, currentBgmVolume || bgmMaxVolume);
        currentBgmVolume = activeAudio.volume;
    }
}

// Pengaturan SFX (asset/sfx/hurt.ogx & asset/sfx/death.ogx)
const sfxTrackPaths = {
    hurt: 'asset/sfx/hurt.ogx',
    death: 'asset/sfx/death.ogx'
};

const sfxAudioMap = {};
for (const [sfxKey, sfxSrc] of Object.entries(sfxTrackPaths)) {
    const audio = new Audio(sfxSrc);
    audio.preload = 'auto';
    audio.volume = sfxVolume;
    sfxAudioMap[sfxKey] = audio;
}

function playSfx(sfxKey) {
    const baseAudio = sfxAudioMap[sfxKey];
    if (!baseAudio) return;

    const vol = Math.max(0, Math.min(1, sfxVolume));
    if (vol <= 0) return;

    try {
        const instance = baseAudio.cloneNode(true);
        instance.volume = vol;
        const playPromise = instance.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
        }
    } catch (_) {
        baseAudio.currentTime = 0;
        baseAudio.volume = vol;
        const playPromise = baseAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
        }
    }
}

const tortoiseWidth = 112;
const tortoiseWalkSpeed = 1.6;
const whiteTortoiseWalkSpeed = 5.8;
const minTortoiseDistance = 650;
const minWhiteTortoiseDistance = 1100;
const tortoiseBridgeSafeBuffer = 280;
const tortoiseDamagePercent = 20;
const whiteTortoiseDamagePercent = 20;
const invulnerableDurationMs = 1500;
let tortoiseSpawnTimerMs = 0;
const tortoiseSpawnIntervalMs = 4200;
let whiteTortoiseSpawnTimerMs = 0;
const whiteTortoiseSpawnIntervalMs = 11500;
let isInvulnerable = false;
let invulnerableTimeoutId = null;
const tortoises = [];

const sharkronWidth = 112;
const sharkronHeight = 64;
const sharkronStartBottom = -64;
const sharkronHighPeakBottom = 265;
const sharkronLowPeakBottom = 118;
const sharkronAscendSpeed = 8.4;
const sharkronDescendSpeed = 5.6;
const sharkronHighTopPauseMs = 520;
const sharkronLowTopPauseMs = 820;
const sharkronTriggerDistancePx = 410;
const sharkronDamagePercent = 20;
let sharkronSpawnTimerMs = 0;
const sharkronSpawnIntervalMs = 120;
const sharkrons = [];

const krampusWidth = 132;
const krampusHeight = 130;
const krampusStartBottom = -130;
const krampusGroundBottom = 78;
const krampusJumpPeakBottom = 210;
const krampusJumpUpSpeed = 11;
const krampusFallSpeed = 9;
const krampusWalkSpeed = 4.6;
const krampusTriggerDistancePx = 1050;
const krampusDamagePercent = 20;
let krampusSpawnTimerMs = 0;
const krampusSpawnIntervalMs = 120;
const krampuses = [];

const everscreamWidth = 120;
const everscreamHeight = 120;
const everscreamSafeBuffer = 520;
const minEverscreamGapDistance = 560;
const minEverscreamDistance = 900;
const everscreamDamagePercent = 20;
let everscreamSpawnTimerMs = 0;
const everscreamSpawnIntervalMs = 5200;
const everscreams = [];

const yetiWidth = 128;
const yetiHeight = 128;
const yetiGroundBottom = 78;
const yetiJumpPeakBottom = 275;
const yetiGapJumpPeakBottom = 310;
const yetiWalkSpeed = 3.2;
const yetiJumpPassSpeed = 5.4;
const yetiJumpUpSpeed = 13.5;
const yetiFallSpeed = 8.8;
const yetiTriggerDistancePx = 65;
const yetiGapJumpLeadPx = 95;
const yetiSafeBuffer = 240;
const minYetiDistance = 820;
const yetiDamagePercent = 20;
let yetiSpawnTimerMs = 0;
const yetiSpawnIntervalMs = 4600;
const yetis = [];

const santankWidth = 196;
const santankHeight = 158;
const santankGroundBottom = 78;
const santankFallSpeed = 9.5;
const santankWalkSpeed = 3.4;
const santankSafeBuffer = 240;
const minSantankDistance = 850;
const santankDamagePercent = 20;
const santankStompCooldownMs = 180;
const santanks = [];

const walkerWidth = 156;
const walkerHeight = 142;
const walkerGroundBottom = 78;
const walkerJumpPeakBottom = 305;
const walkerJumpUpSpeed = 13;
const walkerFallSpeed = 8.8;
const walkerGapJumpLeadPx = 90;
const walkerWalkSpeed = 3.0;
const walkerJumpPassSpeed = 5.2;
const walkerSafeBuffer = 240;
const minWalkerDistance = 820;
const walkerDamagePercent = 20;
const walkerStompCooldownMs = 180;
const walkers = [];

const droneWidth = 116;
const droneHeight = 76;
const droneBottom = 215;
const droneHoverAmplitude = 10;
const droneHoverSpeed = 0.006;
const droneMoveSpeed = 2.4;
const droneSafeBuffer = 160;
const minDroneDistance = 780;
const droneDamagePercent = 20;
const drones = [];

// Antrean giliran agar Santank, Drone, dan Walker tidak spawn bersamaan
const cyberEnemyCycle = ['santank', 'drone', 'walker'];
let cyberEnemyCycleIndex = 0;
let cyberEnemySpawnTimerMs = 0;
const cyberEnemySpawnIntervalMs = 4400;
const minSharedCyberEnemyDistance = 860;

const saucerWidth = 260;
const saucerHeight = 118;
const saucerTop = 24;
const saucerMoveSpeed = 2.2;
const minSaucerDistance = 950;
let saucerSpawnTimerMs = 0;
const saucerSpawnIntervalMs = 7500;
const saucers = [];

const snowTreeWidth = 280;
const snowTreeHeight = 360;
const snowTreeTrunkWidth = 72;
const snowTreeSafeBuffer = 140;
const snowTreeGapBufferPx = 70;
const snowTreeBridgeBufferPx = 70;
const snowTreeCaveGapBufferPx = 80;
const minSnowTreeDistance = 360;
let snowTreeSpawnTimerMs = 0;
const snowTreeSpawnIntervalMs = 950;
const snowTrees = [];

const maxHealth = 100;
let currentHealth = 100;
const maxEnergy = 100;
let currentEnergy = 100;
let lastFrameTime = performance.now();

let energyDrainTimerMs = 0;
const energyDrainIntervalMs = 1000;
const energyDrainAmount = 0.5;

let healthDrainTimerMs = 0;
const healthDrainIntervalMs = 1000;
const healthDrainAmount = 10;

const bridgePairs = [];

const board = document.getElementById('board');
const area = document.getElementById('area');
const dinoBlink = document.getElementById('dino-blink');
const dino = document.getElementById('dino');
const ground = document.getElementById('ground');

let statusBarsEl = document.getElementById('status-bars');
let healthFill = document.getElementById('health-fill');
let energyFill = document.getElementById('energy-fill');

function createEl(idOrClass, parent, styles = {}, isId = false) {
    const el = document.createElement('div');
    if (idOrClass) {
        if (isId) el.id = idOrClass;
        else el.className = idOrClass;
    }
    if (styles) Object.assign(el.style, styles);
    if (parent) parent.appendChild(el);
    return el;
}

function ensureVitalBarsDom() {
    const parentTarget = area || board || document.body;
    if (!parentTarget) return;

    if (!statusBarsEl) {
        statusBarsEl = document.getElementById('status-bars') || createEl('status-bars', parentTarget, {}, true);
    } else if (statusBarsEl.parentElement !== parentTarget) {
        parentTarget.appendChild(statusBarsEl);
    }

    let frameImg = statusBarsEl.querySelector('.bar-frame');
    if (!frameImg) {
        frameImg = document.createElement('img');
        frameImg.className = 'bar-frame';
        frameImg.src = 'asset/ui/bar.png';
        frameImg.alt = 'Status Nyawa dan Energi';
        statusBarsEl.prepend(frameImg);
    } else if (!frameImg.getAttribute('src')) {
        frameImg.src = 'asset/ui/bar.png';
    }

    let healthTrack = statusBarsEl.querySelector('.bar-track.health-track');
    if (!healthTrack) {
        healthTrack = createEl('bar-track health-track', statusBarsEl);
    }
    if (!healthFill) {
        healthFill = document.getElementById('health-fill') || createEl('health-fill', healthTrack, {}, true);
    }
    healthFill.classList.add('bar-fill');
    if (healthFill.parentElement !== healthTrack) {
        healthTrack.appendChild(healthFill);
    }

    let energyTrack = statusBarsEl.querySelector('.bar-track.energy-track');
    if (!energyTrack) {
        energyTrack = createEl('bar-track energy-track', statusBarsEl);
    }
    if (!energyFill) {
        energyFill = document.getElementById('energy-fill') || createEl('energy-fill', energyTrack, {}, true);
    }
    energyFill.classList.add('bar-fill');
    if (energyFill.parentElement !== energyTrack) {
        energyTrack.appendChild(energyFill);
    }
}

const styleTag = document.createElement('style');
styleTag.textContent = `
@keyframes mainMenuPromptPulse {
    0%, 100% { opacity: 1; transform: translateY(0px); }
    50% { opacity: 0.45; transform: translateY(3px); }
}

@keyframes dinoDeathAscend {
    0% {
        transform: translate3d(0px, 0px, 0px) scale(0.96);
        opacity: 0.95;
    }
    25% {
        transform: translate3d(6px, -75px, 0px) scale(1);
        opacity: 0.92;
    }
    65% {
        transform: translate3d(-6px, -210px, 0px) scale(1.03);
        opacity: 0.65;
    }
    100% {
        transform: translate3d(4px, -360px, 0px) scale(1.05);
        opacity: 0;
    }
}

.dino-death-ghost {
    position: fixed;
    width: 112px;
    height: 112px;
    background-image: url('asset/char/defeat/dinodeath.png');
    background-repeat: no-repeat;
    background-position: center center;
    background-size: contain;
    image-rendering: pixelated;
    pointer-events: none;
    user-select: none;
    z-index: 9700;
    will-change: transform, opacity;
    animation: dinoDeathAscend 1850ms cubic-bezier(0.22, 0.78, 0.32, 1) forwards;
}

#game-over-overlay {
    position: fixed;
    inset: 0px;
    width: 100vw;
    height: 100vh;
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
    padding: 20px;
    background: rgba(8, 10, 16, 0.52);
    z-index: 9800;
    user-select: none;
}

#game-over-banner {
    width: min(560px, 88vw);
    height: min(300px, 38vh);
    background-image: url('asset/ui/gameover.png');
    background-repeat: no-repeat;
    background-position: center center;
    background-size: contain;
    image-rendering: pixelated;
    filter: drop-shadow(0 6px 0 rgba(15, 8, 18, 0.85)) drop-shadow(0 14px 24px rgba(0, 0, 0, 0.65));
    pointer-events: none;
}

#game-over-actions {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 18px;
    flex-wrap: wrap;
}

.gameover-img-btn {
    width: min(240px, 42vw);
    height: 68px;
    padding: 0;
    border: none;
    background-color: transparent;
    background-repeat: no-repeat;
    background-position: center center;
    background-size: contain;
    image-rendering: pixelated;
    cursor: pointer;
    filter: drop-shadow(0 4px 0 rgba(15, 8, 18, 0.85)) drop-shadow(0 8px 14px rgba(0, 0, 0, 0.5));
    transition: transform 140ms ease, filter 140ms ease;
}

.gameover-img-btn:hover {
    transform: translateY(-2px) scale(1.03);
    filter: drop-shadow(0 6px 0 rgba(15, 8, 18, 0.9)) drop-shadow(0 12px 18px rgba(0, 0, 0, 0.65));
}

.gameover-img-btn:active {
    transform: translateY(1px) scale(0.98);
}

#btn-ulangi {
    background-image: url('asset/ui/ulangi.png');
}

#btn-mainmenu {
    background-image: url('asset/ui/mainmenu.png');
}
`;
(document.head || document.body).appendChild(styleTag);

ensureVitalBarsDom();

// Sembunyikan elemen #game-over lama jika ada di HTML agar tidak bentrok dengan overlay baru
const legacyGameOverEl = document.getElementById('game-over');
if (legacyGameOverEl) {
    legacyGameOverEl.style.display = 'none';
}

const gameOverOverlayEl = createEl('game-over-overlay', area || board || document.body, {}, true);
const gameOverBannerEl = createEl('game-over-banner', gameOverOverlayEl, {}, true);
const gameOverActionsEl = createEl('game-over-actions', gameOverOverlayEl, {}, true);

const btnUlangiEl = document.createElement('button');
btnUlangiEl.id = 'btn-ulangi';
btnUlangiEl.type = 'button';
btnUlangiEl.className = 'gameover-img-btn';
btnUlangiEl.setAttribute('aria-label', 'Ulangi');

const btnMainMenuEl = document.createElement('button');
btnMainMenuEl.id = 'btn-mainmenu';
btnMainMenuEl.type = 'button';
btnMainMenuEl.className = 'gameover-img-btn';
btnMainMenuEl.setAttribute('aria-label', 'Main Menu');

gameOverActionsEl.append(btnUlangiEl, btnMainMenuEl);

const hudContainer = createEl('top-right-hud', area || board || document.body, {
    position: 'fixed',
    top: '16px',
    right: '20px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '4px',
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex: '9500'
}, true);

const playTimeEl = createEl('play-time-display', hudContainer, {
    color: '#ffffff',
    textShadow: '0 1px 4px rgba(0, 0, 0, 0.8)',
    fontFamily: 'monospace, sans-serif',
    fontSize: '16px',
    fontWeight: '700',
    letterSpacing: '0.5px',
    fontVariantNumeric: 'tabular-nums'
}, true);

const distanceEl = createEl('distance-traveled-display', hudContainer, {
    color: '#ffffff',
    textShadow: '0 1px 4px rgba(0, 0, 0, 0.8)',
    fontFamily: 'monospace, sans-serif',
    fontSize: '15px',
    fontWeight: '700',
    letterSpacing: '0.5px',
    fontVariantNumeric: 'tabular-nums'
}, true);

// Bar meter menuju gua di bagian atas tengah (ukuran diperbesar)
const caveMeterTrackWidth = 540;
const caveMeterLogoSize = 58;
const caveMeterPortalSize = 54;
const cavePortalGroupWidth = 76;

const caveMeterHud = createEl('cave-progress-hud', area || board || document.body, {
    position: 'fixed',
    top: '12px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex: '9500'
}, true);

const caveMeterTrack = createEl('cave-meter-track', caveMeterHud, {
    position: 'relative',
    width: caveMeterTrackWidth + 'px',
    height: '68px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
}, true);

const caveMeterBarImg = createEl('cave-meter-bar-img', caveMeterTrack, {
    width: '100%',
    height: '48px',
    backgroundImage: "url('asset/ui/meter.png')",
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center center',
    backgroundSize: '100% 100%'
}, true);

const caveDinoLogoEl = createEl('cave-meter-dino-logo', caveMeterTrack, {
    position: 'absolute',
    left: '4px',
    top: '50%',
    transform: 'translateY(-50%)',
    width: caveMeterLogoSize + 'px',
    height: caveMeterLogoSize + 'px',
    backgroundImage: "url('asset/ui/dinologo.png')",
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center center',
    backgroundSize: 'contain',
    zIndex: '2'
}, true);

const cavePortalGroupEl = createEl('cave-meter-portal-group', caveMeterTrack, {
    position: 'absolute',
    left: (caveMeterTrackWidth - cavePortalGroupWidth - 2) + 'px',
    top: '50%',
    transform: 'translateY(-44%)',
    width: cavePortalGroupWidth + 'px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '1px',
    zIndex: '3'
}, true);

const cavePortalLogoEl = createEl('cave-meter-portal-logo', cavePortalGroupEl, {
    width: caveMeterPortalSize + 'px',
    height: caveMeterPortalSize + 'px',
    backgroundImage: "url('asset/ui/portal.png')",
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center center',
    backgroundSize: 'contain',
    imageRendering: 'pixelated'
}, true);

const caveDistanceLabelEl = createEl('cave-meter-distance-text', cavePortalGroupEl, {
    color: '#ffffff',
    textShadow: '0 1px 4px rgba(0, 0, 0, 0.9)',
    fontFamily: 'monospace, sans-serif',
    fontSize: '13px',
    fontWeight: '700',
    letterSpacing: '0.3px',
    whiteSpace: 'nowrap',
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums'
}, true);

// Overlay Main Menu dengan logogame.png, teks "Tekan Apapun", lalu opsi tombol gambar
const mainMenuOverlayEl = createEl('main-menu-overlay', area || board || document.body, {
    position: 'fixed',
    inset: '0px',
    width: '100vw',
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '22px',
    paddingBottom: '20px',
    cursor: 'pointer',
    userSelect: 'none',
    zIndex: '9600',
    background: 'transparent',
    transition: 'opacity 320ms ease'
}, true);

const mainMenuLogoEl = createEl('main-menu-logo', mainMenuOverlayEl, {
    width: 'min(880px, 94vw)',
    height: 'min(360px, 42vh)',
    backgroundImage: "url('asset/ui/logogame.png')",
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center center',
    backgroundSize: 'contain',
    imageRendering: 'pixelated',
    filter: 'drop-shadow(0 6px 0 rgba(18, 8, 22, 0.78)) drop-shadow(0 12px 18px rgba(0, 0, 0, 0.45))',
    pointerEvents: 'none'
}, true);

const mainMenuPromptEl = createEl('main-menu-start-text', mainMenuOverlayEl, {
    color: '#ffffff',
    textShadow: '0 2px 0 rgba(18, 8, 22, 0.85), 0 4px 10px rgba(0, 0, 0, 0.7)',
    fontFamily: 'monospace, sans-serif',
    fontSize: 'clamp(16px, 2.1vw, 23px)',
    fontWeight: '800',
    letterSpacing: '2px',
    textTransform: 'uppercase',
    animation: 'mainMenuPromptPulse 1.4s ease-in-out infinite',
    pointerEvents: 'auto',
    cursor: 'pointer',
    padding: '8px 18px'
}, true);
mainMenuPromptEl.textContent = 'Tekan Apapun';
mainMenuPromptEl.setAttribute('role', 'button');
mainMenuPromptEl.setAttribute('tabindex', '0');
mainMenuPromptEl.setAttribute('aria-label', 'Tekan Apapun');

const mainMenuActionsEl = createEl('main-menu-actions', mainMenuOverlayEl, {}, true);

const btnMulaiEl = document.createElement('button');
btnMulaiEl.id = 'btn-mulai';
btnMulaiEl.type = 'button';
btnMulaiEl.className = 'menu-img-btn';
btnMulaiEl.setAttribute('aria-label', 'Mulai');

const btnPengaturanEl = document.createElement('button');
btnPengaturanEl.id = 'btn-pengaturan';
btnPengaturanEl.type = 'button';
btnPengaturanEl.className = 'menu-img-btn';
btnPengaturanEl.setAttribute('aria-label', 'Pengaturan');

const btnKeluarEl = document.createElement('button');
btnKeluarEl.id = 'btn-keluar';
btnKeluarEl.type = 'button';
btnKeluarEl.className = 'menu-img-btn';
btnKeluarEl.setAttribute('aria-label', 'Keluar');

mainMenuActionsEl.append(btnMulaiEl, btnPengaturanEl, btnKeluarEl);

const settingsModalEl = createEl('settings-modal', document.body, {}, true);
settingsModalEl.innerHTML = `
    <div id="settings-panel" onclick="event.stopPropagation()">
        <h3>PENGATURAN</h3>
        <div class="setting-row">
            <div class="setting-row-header">
                <span>Volume BGM</span>
                <span id="bgm-vol-label">${Math.round(bgmMaxVolume * 100)}%</span>
            </div>
            <input id="bgm-vol-slider" type="range" min="0" max="100" value="${Math.round(bgmMaxVolume * 100)}">
        </div>
        <div class="setting-row">
            <div class="setting-row-header">
                <span>Volume SFX</span>
                <span id="sfx-vol-label">${Math.round(sfxVolume * 100)}%</span>
            </div>
            <input id="sfx-vol-slider" type="range" min="0" max="100" value="${Math.round(sfxVolume * 100)}">
        </div>
        <button id="btn-close-settings" type="button">SIMPAN & TUTUP</button>
    </div>
`;

const bgmSliderEl = document.getElementById('bgm-vol-slider');
const sfxSliderEl = document.getElementById('sfx-vol-slider');
const bgmLabelEl = document.getElementById('bgm-vol-label');
const sfxLabelEl = document.getElementById('sfx-vol-label');
const btnCloseSettingsEl = document.getElementById('btn-close-settings');

function revealMainMenuOptions() {
    if (!isMainMenu || hasPressedAnyOnMenu) return;
    hasPressedAnyOnMenu = true;
    unlockPendingBgmOnUserGesture();
    ensureMainMenuBgmPlayback();
    if (mainMenuPromptEl) mainMenuPromptEl.style.display = 'none';
    if (mainMenuActionsEl) mainMenuActionsEl.style.display = 'flex';
    if (mainMenuOverlayEl) mainMenuOverlayEl.style.cursor = 'default';
}

if (mainMenuPromptEl) {
    mainMenuPromptEl.addEventListener('pointerdown', (e) => {
        if (!isMainMenu || isSettingsOpen) return;
        e.stopPropagation();
        revealMainMenuOptions();
    });
    mainMenuPromptEl.addEventListener('click', (e) => {
        if (!isMainMenu || isSettingsOpen) return;
        e.stopPropagation();
        revealMainMenuOptions();
    });
}

if (mainMenuOverlayEl) {
    mainMenuOverlayEl.addEventListener('pointerdown', () => {
        if (!isMainMenu || isSettingsOpen || hasPressedAnyOnMenu) return;
        revealMainMenuOptions();
    });
}

if (mainMenuActionsEl) {
    mainMenuActionsEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
    });
}

function openSettingsModal() {
    isSettingsOpen = true;
    if (bgmSliderEl) bgmSliderEl.value = String(Math.round(bgmMaxVolume * 100));
    if (sfxSliderEl) sfxSliderEl.value = String(Math.round(sfxVolume * 100));
    if (bgmLabelEl) bgmLabelEl.textContent = `${Math.round(bgmMaxVolume * 100)}%`;
    if (sfxLabelEl) sfxLabelEl.textContent = `${Math.round(sfxVolume * 100)}%`;
    if (settingsModalEl) settingsModalEl.style.display = 'flex';
}

function closeSettingsModal() {
    isSettingsOpen = false;
    if (settingsModalEl) settingsModalEl.style.display = 'none';
}

if (bgmSliderEl) {
    bgmSliderEl.addEventListener('input', () => {
        bgmMaxVolume = Number(bgmSliderEl.value) / 100;
        if (bgmLabelEl) bgmLabelEl.textContent = `${bgmSliderEl.value}%`;
        applyAudioVolumeSettings();
        saveAudioSettings();
    });
}

if (sfxSliderEl) {
    sfxSliderEl.addEventListener('input', () => {
        sfxVolume = Number(sfxSliderEl.value) / 100;
        if (sfxLabelEl) sfxLabelEl.textContent = `${sfxSliderEl.value}%`;
        saveAudioSettings();
    });
}

if (btnCloseSettingsEl) {
    btnCloseSettingsEl.addEventListener('click', (e) => {
        e.stopPropagation();
        closeSettingsModal();
    });
}

if (settingsModalEl) {
    settingsModalEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
    });
    settingsModalEl.addEventListener('click', () => {
        closeSettingsModal();
    });
}

if (btnMulaiEl) {
    btnMulaiEl.addEventListener('click', (e) => {
        e.stopPropagation();
        closeSettingsModal();
        startGameFromMenu();
    });
}

if (btnPengaturanEl) {
    btnPengaturanEl.addEventListener('click', (e) => {
        e.stopPropagation();
        openSettingsModal();
    });
}

if (btnKeluarEl) {
    btnKeluarEl.addEventListener('click', (e) => {
        e.stopPropagation();
        closeSettingsModal();
        stopAllBgmImmediate();
        isMoving = false;
        window.close();
        document.body.innerHTML = `
            <div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#111318;color:#fff;font-family:monospace,sans-serif;gap:14px;text-align:center;padding:20px;">
                <h2>Terima Kasih Telah Bermain</h2>
                <p style="opacity:0.8;">Silakan tutup tab atau jendela browser ini.</p>
            </div>
        `;
    });
}

function setGameplayUiVisibility(visible) {
    ensureVitalBarsDom();

    if (hudContainer) hudContainer.style.display = visible ? 'flex' : 'none';
    if (caveMeterHud) caveMeterHud.style.display = visible ? 'flex' : 'none';

    if (statusBarsEl) {
        statusBarsEl.style.display = visible ? 'block' : 'none';
        statusBarsEl.style.visibility = visible ? 'visible' : 'hidden';
        statusBarsEl.style.opacity = visible ? '1' : '0';
        statusBarsEl.style.zIndex = '9400';
    }
}

function positionDinoOffscreenLeft() {
    if (!dino) return;
    dino.style.transition = 'none';
    dino.style.transform = 'translateX(-260px)';
    dino.style.marginBottom = '72px';
    void dino.offsetWidth;
}

function bringDinoIntoScreen() {
    if (!dino) return;
    dino.style.transition = 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)';
    dino.style.transform = 'translateX(0px)';
    setTimeout(() => {
        if (dino) dino.style.transition = '';
        isStartingFromMenu = false;
    }, 680);
}

function ensureMainMenuBgmPlayback() {
    if (!isMainMenu || isGameOver) return;
    mainMenuBgmAudio.volume = bgmMaxVolume;
    if (mainMenuBgmAudio.paused) {
        const playPromise = mainMenuBgmAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                pendingMainMenuBgmUnlock = true;
            });
        }
    }
}

function stopMainMenuBgmImmediate() {
    pendingMainMenuBgmUnlock = false;
    mainMenuBgmAudio.pause();
    mainMenuBgmAudio.currentTime = 0;
    mainMenuBgmAudio.volume = 0;
}

function ensureGameOverBgmPlayback() {
    if (!isGameOver) return;
    gameOverBgmAudio.volume = bgmMaxVolume;
    if (gameOverBgmAudio.paused) {
        const playPromise = gameOverBgmAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                pendingGameOverBgmUnlock = true;
            });
        }
    }
}

function stopGameOverBgmImmediate() {
    pendingGameOverBgmUnlock = false;
    gameOverBgmAudio.pause();
    gameOverBgmAudio.currentTime = 0;
    gameOverBgmAudio.volume = 0;
}

function cancelGameOverBgmFadeOut() {
    isGameOverBgmFadingOut = false;
    if (gameOverBgmRafId !== null) {
        cancelAnimationFrame(gameOverBgmRafId);
        gameOverBgmRafId = null;
    }
}

function stepGameOverBgmFadeOut(now = performance.now()) {
    if (!isGameOverBgmFadingOut) return;

    const deltaMs = Math.max(0, now - (gameOverBgmLastTime || now));
    gameOverBgmLastTime = now;

    const activeAudio = bgmAudioMap[currentBgmArea || currentArea];
    if (!activeAudio) {
        isGameOverBgmFadingOut = false;
        gameOverBgmRafId = null;
        return;
    }

    const step = (bgmMaxVolume / Math.max(1, gameOverBgmFadeOutDurationMs)) * deltaMs;
    currentBgmVolume = Math.max(0, currentBgmVolume - step);
    activeAudio.volume = Math.max(0, Math.min(1, currentBgmVolume));

    if (currentBgmVolume <= 0.001) {
        currentBgmVolume = 0;
        activeAudio.volume = 0;
        activeAudio.pause();
        activeAudio.currentTime = 0;
        isGameOverBgmFadingOut = false;
        gameOverBgmRafId = null;
        return;
    }

    gameOverBgmRafId = requestAnimationFrame(stepGameOverBgmFadeOut);
}

function startGameOverBgmFadeOut() {
    stopMainMenuBgmImmediate();
    ensureGameOverBgmPlayback();
    if (isGameOverBgmFadingOut) return;

    const activeAudio = bgmAudioMap[currentBgmArea || currentArea];
    if (!activeAudio || activeAudio.paused) {
        currentBgmVolume = 0;
        return;
    }

    isGameOverBgmFadingOut = true;
    currentBgmVolume = Math.max(0, Math.min(bgmMaxVolume, activeAudio.volume || currentBgmVolume || bgmMaxVolume));
    gameOverBgmLastTime = performance.now();
    gameOverBgmRafId = requestAnimationFrame(stepGameOverBgmFadeOut);
}

function resetWorldEntities() {
    clearAllEnemies();
    clearEntities(snowTrees);

    for (let i = bridgePairs.length - 1; i >= 0; i--) {
        const pair = bridgePairs[i];
        if (pair.bridgeEl) pair.bridgeEl.remove();
        if (pair.pillarLeftEl) pair.pillarLeftEl.remove();
        if (pair.pillarRightEl) pair.pillarRightEl.remove();
    }
    bridgePairs.length = 0;

    for (let i = shops.length - 1; i >= 0; i--) {
        const s = shops[i];
        if (s.el) s.el.remove();
        if (s.foodEl) s.foodEl.remove();
    }
    shops.length = 0;

    document.querySelectorAll('.dino-death-ghost').forEach(el => el.remove());
    updateGroundClipPath();
}

function resetGameplayState() {
    cancelGameOverBgmFadeOut();
    stopGameOverBgmImmediate();
    clearActiveJumpListener();
    clearInvulnerability();
    resetWorldEntities();

    isJumping = false;
    isFallingIntoGap = false;
    isGameOver = false;
    isStartingFromMenu = false;

    groundOffset = 0;
    if (ground) ground.style.backgroundPosition = '0px bottom';

    spawnTimer = 0;
    nextSpawnInterval = 360;
    playTimeMs = 0;
    distanceTraveledPx = 0;
    hasSpawnedShopForCurrentArea = false;

    currentAreaIndex = 0;
    currentArea = areaOrder[0];
    areaTimerMs = 0;
    cavePhase = 'idle';
    caveLeftX = window.innerWidth;
    caveTargetArea = 'snow';
    hasSwitchedAreaMidCave = false;

    caveFlashActive = false;
    caveFlashStage = 'none';
    caveFlashTimerMs = 0;
    caveFlashOpacity = 0;
    hasTeleportedDuringFlash = false;
    setCaveFlashVisual(0);
    setCaveDisplay(false);

    tortoiseSpawnTimerMs = 0;
    whiteTortoiseSpawnTimerMs = 0;
    sharkronSpawnTimerMs = 0;
    krampusSpawnTimerMs = 0;
    everscreamSpawnTimerMs = 0;
    yetiSpawnTimerMs = 0;
    santankSpawnTimerMs = 0;
    walkerSpawnTimerMs = 0;
    droneSpawnTimerMs = 0;
    cyberEnemyCycleIndex = 0;
    cyberEnemySpawnTimerMs = 0;
    saucerSpawnTimerMs = 0;
    snowTreeSpawnTimerMs = 0;

    currentHealth = maxHealth;
    currentEnergy = maxEnergy;
    energyDrainTimerMs = 0;
    healthDrainTimerMs = 0;

    if (dino) {
        dino.className = '';
        dino.style.visibility = 'visible';
        dino.style.transition = 'none';
        dino.style.transform = 'translateX(0px)';
        dino.style.marginBottom = '72px';
        void dino.offsetWidth;
        dino.style.transition = '';
    }

    if (gameOverOverlayEl) {
        gameOverOverlayEl.style.display = 'none';
    }
    if (legacyGameOverEl) {
        legacyGameOverEl.style.display = 'none';
    }

    applyAreaVisuals(currentArea);
    updateStatusBars();
    updateHudStatsUI();
}

function startGameFromMenu() {
    if (isStartingFromMenu) return;
    resetGameplayState();
    isMainMenu = false;
    isStartingFromMenu = true;
    isMoving = true;
    lastFrameTime = performance.now();

    stopMainMenuBgmImmediate();

    if (mainMenuOverlayEl) {
        mainMenuOverlayEl.style.opacity = '0';
        mainMenuOverlayEl.style.display = 'none';
    }

    setGameplayUiVisibility(true);
    positionDinoOffscreenLeft();
    updateStatusBars();
    bringDinoIntoScreen();
    unlockPendingBgmOnUserGesture();
    ensureBgmPlayback(currentArea);
    requestAnimationFrame(gameLoop);
}

function retryGame() {
    resetGameplayState();
    isMainMenu = false;
    isStartingFromMenu = false;
    isMoving = true;
    lastFrameTime = performance.now();

    if (mainMenuOverlayEl) {
        mainMenuOverlayEl.style.opacity = '0';
        mainMenuOverlayEl.style.display = 'none';
    }

    setGameplayUiVisibility(true);
    currentBgmVolume = bgmMaxVolume;
    ensureBgmPlayback(currentArea);
    applyAudioVolumeSettings();
    requestAnimationFrame(gameLoop);
}

function returnToMainMenu() {
    syncDocumentBranding();
    stopAllBgmImmediate();
    resetGameplayState();
    isMainMenu = true;
    isMoving = false;
    hasPressedAnyOnMenu = false;

    setGameplayUiVisibility(false);
    positionDinoOffscreenLeft();

    if (mainMenuPromptEl) mainMenuPromptEl.style.display = 'block';
    if (mainMenuActionsEl) mainMenuActionsEl.style.display = 'none';
    if (mainMenuOverlayEl) {
        mainMenuOverlayEl.style.display = 'flex';
        mainMenuOverlayEl.style.opacity = '1';
        mainMenuOverlayEl.style.cursor = 'pointer';
    }

    ensureMainMenuBgmPlayback();
}

if (btnUlangiEl) {
    btnUlangiEl.addEventListener('click', (e) => {
        e.stopPropagation();
        retryGame();
    });
}

if (btnMainMenuEl) {
    btnMainMenuEl.addEventListener('click', (e) => {
        e.stopPropagation();
        returnToMainMenu();
    });
}

function ensureBgmPlayback(areaName) {
    cancelGameOverBgmFadeOut();
    const audio = bgmAudioMap[areaName];
    if (!audio) return;

    if (currentBgmArea && currentBgmArea !== areaName) {
        const prevAudio = bgmAudioMap[currentBgmArea];
        if (prevAudio) {
            prevAudio.pause();
            prevAudio.currentTime = 0;
            prevAudio.volume = 0;
        }
        currentBgmVolume = 0;
    }

    currentBgmArea = areaName;
    if (isGameOver || isMainMenu) {
        audio.pause();
        return;
    }

    if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                pendingBgmUnlockArea = areaName;
            });
        }
    }
}

function stopAllBgmImmediate() {
    cancelGameOverBgmFadeOut();
    currentBgmVolume = 0;
    stopMainMenuBgmImmediate();
    stopGameOverBgmImmediate();
    for (const audio of Object.values(bgmAudioMap)) {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = 0;
    }
}

function getMsUntilCaveTransition() {
    const moveSpeed = 5.5;
    const msPerPx = 16.67 / moveSpeed;

    if (cavePhase === 'idle') {
        const msUntilCaveStart = Math.max(0, areaDurationMs - areaTimerMs);
        const pxToCrossBeforeFlash = window.innerWidth * (1 + caveLengthMultiplier * 0.25);
        return msUntilCaveStart + pxToCrossBeforeFlash * msPerPx;
    }

    if (hasTeleportedDuringFlash || caveFlashActive) {
        return Infinity;
    }

    const flashTriggerLeftX = -window.innerWidth * (caveLengthMultiplier * 0.25);
    const pxRemainingToFlash = Math.max(0, caveLeftX - flashTriggerLeftX);
    return pxRemainingToFlash * msPerPx;
}

function updateBgmSystem(deltaMs = 16.67) {
    if (isMainMenu) {
        ensureMainMenuBgmPlayback();
        return;
    }

    if (isGameOver) {
        ensureGameOverBgmPlayback();
        const activeAudio = bgmAudioMap[currentBgmArea];
        if (activeAudio && !isGameOverBgmFadingOut && !activeAudio.paused && activeAudio.volume > 0) {
            startGameOverBgmFadeOut();
        }
        return;
    }

    if (!currentBgmArea) {
        ensureBgmPlayback(currentArea);
    }

    const activeAudio = bgmAudioMap[currentBgmArea];
    if (!activeAudio) return;

    // Mulai fade out 1 detik (1000 ms) sebelum transisi teleportasi gua
    const msUntilTransition = getMsUntilCaveTransition();
    const shouldFadeOutForTransition =
        !hasTeleportedDuringFlash &&
        (caveFlashActive || msUntilTransition <= bgmFadeOutDurationMs);

    const targetVolume = shouldFadeOutForTransition ? 0 : bgmMaxVolume;
    const fadeDurationMs = targetVolume === 0 ? bgmFadeOutDurationMs : bgmFadeInDurationMs;
    const maxStep = (bgmMaxVolume / Math.max(1, fadeDurationMs)) * deltaMs;

    if (currentBgmVolume < targetVolume) {
        currentBgmVolume = Math.min(targetVolume, currentBgmVolume + maxStep);
    } else if (currentBgmVolume > targetVolume) {
        currentBgmVolume = Math.max(targetVolume, currentBgmVolume - maxStep);
    }

    if (!shouldFadeOutForTransition && activeAudio.paused) {
        const playPromise = activeAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                pendingBgmUnlockArea = currentBgmArea;
            });
        }
    }

    activeAudio.volume = Math.max(0, Math.min(1, currentBgmVolume));
}

function unlockPendingBgmOnUserGesture() {
    if (isGameOver) {
        gameOverBgmAudio.volume = bgmMaxVolume;
        if (gameOverBgmAudio.paused) {
            const goPlayPromise = gameOverBgmAudio.play();
            if (goPlayPromise && typeof goPlayPromise.catch === 'function') {
                goPlayPromise.then(() => {
                    pendingGameOverBgmUnlock = false;
                }).catch(() => {
                    pendingGameOverBgmUnlock = true;
                });
            } else {
                pendingGameOverBgmUnlock = false;
            }
        }
        return;
    }

    if (isMainMenu) {
        mainMenuBgmAudio.volume = bgmMaxVolume;
        if (mainMenuBgmAudio.paused) {
            const menuPlayPromise = mainMenuBgmAudio.play();
            if (menuPlayPromise && typeof menuPlayPromise.catch === 'function') {
                menuPlayPromise.then(() => {
                    pendingMainMenuBgmUnlock = false;
                }).catch(() => {
                    pendingMainMenuBgmUnlock = true;
                });
            } else {
                pendingMainMenuBgmUnlock = false;
            }
        }
        return;
    }

    const targetArea = pendingBgmUnlockArea || currentBgmArea || currentArea;
    const audio = bgmAudioMap[targetArea];
    if (!audio) return;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.then(() => {
            pendingBgmUnlockArea = null;
        }).catch(() => {});
    } else {
        pendingBgmUnlockArea = null;
    }
}

window.addEventListener('pointerdown', unlockPendingBgmOnUserGesture, { passive: true });
window.addEventListener('keydown', () => {
    if (isMainMenu && pendingMainMenuBgmUnlock) {
        unlockPendingBgmOnUserGesture();
    } else if (isGameOver && pendingGameOverBgmUnlock) {
        unlockPendingBgmOnUserGesture();
    }
}, { passive: true });

function getDinoScreenX() {
    if (dino) {
        const rect = dino.getBoundingClientRect();
        if (rect && rect.width > 0) {
            return rect.left + rect.width * 0.5;
        }
    }
    return 120;
}

function getCaveRemainingDistancePx() {
    if (cavePhase === 'entering' || cavePhase === 'exiting') {
        return Math.max(0, caveLeftX - getDinoScreenX());
    }
    const speed = 5.5;
    const remainingMs = Math.max(0, areaDurationMs - areaTimerMs);
    const remainingFrames = remainingMs / 16.67;
    return Math.max(0, remainingFrames * speed);
}

function updateCaveMeterUI() {
    if (!cavePortalGroupEl || !caveDistanceLabelEl) return;

    const dinoAnchorLeft = 4 + caveMeterLogoSize + 4;
    const maxPortalGroupLeft = Math.max(dinoAnchorLeft, caveMeterTrackWidth - cavePortalGroupWidth - 2);

    let progressRatio = 0;
    if (cavePhase === 'entering' || cavePhase === 'exiting') {
        const startDist = Math.max(1, window.innerWidth - getDinoScreenX());
        const curDist = Math.max(0, caveLeftX - getDinoScreenX());
        progressRatio = Math.max(0, Math.min(1, 1 - curDist / startDist));
    } else {
        progressRatio = Math.max(0, Math.min(1, areaTimerMs / areaDurationMs));
    }

    // Semakin dekat dengan gua, grup logo portal & angka sisa jarak bergerak mendekati logo dino di kiri
    const currentGroupLeft = maxPortalGroupLeft - (maxPortalGroupLeft - dinoAnchorLeft) * progressRatio;
    cavePortalGroupEl.style.left = currentGroupLeft + 'px';

    const remainingMeters = Math.max(0, Math.floor(getCaveRemainingDistancePx() * distanceMetersPerPixel));
    caveDistanceLabelEl.textContent = `${remainingMeters} m`;
}

function formatPlayTime(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getDistanceMeters() {
    return Math.max(0, Math.floor(distanceTraveledPx * distanceMetersPerPixel));
}

function updateHudStatsUI() {
    if (playTimeEl) {
        playTimeEl.textContent = `Waktu: ${formatPlayTime(playTimeMs)}`;
    }
    if (distanceEl) {
        distanceEl.textContent = `Jarak: ${getDistanceMeters()} m`;
    }
    updateCaveMeterUI();
}

function clearEntities(list) {
    for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].el) {
            list[i].el.remove();
            list[i].el = null;
        }
    }
    list.length = 0;
}

const caveFlashOverlay = createEl('cave-white-flash', area || board || document.body, {
    position: 'fixed',
    inset: '0px',
    width: '100vw',
    height: '100vh',
    backgroundColor: '#ffffff',
    opacity: '0',
    pointerEvents: 'none',
    zIndex: '9999',
    display: 'none'
}, true);

function setCaveFlashVisual(opacity) {
    caveFlashOpacity = Math.max(0, Math.min(1, opacity));
    if (!caveFlashOverlay) return;
    if (caveFlashOpacity <= 0 && !caveFlashActive) {
        caveFlashOverlay.style.opacity = '0';
        caveFlashOverlay.style.display = 'none';
    } else {
        caveFlashOverlay.style.display = 'block';
        caveFlashOverlay.style.opacity = String(caveFlashOpacity);
    }
}

function startCaveMidFlashTransition() {
    if (caveFlashActive || hasTeleportedDuringFlash) return;
    caveFlashActive = true;
    caveFlashStage = 'fade-in';
    caveFlashTimerMs = 0;
    setCaveFlashVisual(0);
}

const caveBg = createEl('cave-bg', null, null, true);
if (area && caveBg) area.insertBefore(caveBg, area.firstChild);

const caveGround = createEl('cave-ground', area, null, true);
const caveCeiling = createEl('cave-ceiling', area, null, true);
const caveCeilingLeft = createEl('cave-ceiling-left', caveCeiling, null, true);
const caveCeilingMain = createEl('cave-ceiling-main', caveCeiling, null, true);
const caveCeilingRight = createEl('cave-ceiling-right', caveCeiling, null, true);

function isCaveActive() {
    return cavePhase === 'entering' || cavePhase === 'exiting';
}

function hasFullScreenCave() {
    return cavePhase === 'exiting' || (cavePhase === 'entering' && caveLeftX <= 0);
}

function isAreaSpawnCutoffReached() {
    return cavePhase === 'idle' && areaTimerMs >= areaSpawnCutoffTimeMs;
}

// Wilayah bebas spawn di kiri & kanan toko (kecuali makanan di dalam/sekitar toko)
function isNearAnyShopZone(leftX, width = 0, extraBuffer = 0) {
    if (shops.length === 0) return false;
    const rightX = leftX + width;
    return shops.some(shop => {
        const zoneStart = shop.left - shopSafeMarginLeft - extraBuffer;
        const zoneEnd = shop.left + shop.width + shopSafeMarginRight + extraBuffer;
        return rightX > zoneStart && leftX < zoneEnd;
    });
}

// Wilayah tenang di samping pintu masuk gua: bebas musuh, pohon, lubang, dan jembatan
function isNearCaveEntranceCalmZone(leftX, width = 0, extraBuffer = 40) {
    if (cavePhase === 'idle') return false;
    const entranceX = caveLeftX;
    const calmStart = entranceX - caveCalmLeftMargin - extraBuffer;
    const calmEnd = entranceX + caveCalmRightMargin + extraBuffer;
    const rightX = leftX + width;
    return rightX > calmStart && leftX < calmEnd;
}

function isOverCaveGround(leftX, width = 0, buffer = 40) {
    if (isNearCaveEntranceCalmZone(leftX, width, buffer)) return true;
    if (!isCaveActive() && !hasFullScreenCave()) return false;
    const cavePlatformWidth = caveGround
        ? Math.max(window.innerWidth * caveLengthMultiplier, caveGround.offsetWidth || 0)
        : window.innerWidth * caveLengthMultiplier;
    const caveStart = caveLeftX - buffer;
    const caveEnd = caveLeftX + cavePlatformWidth + buffer;
    const rightX = leftX + width;
    return rightX > caveStart && leftX < caveEnd;
}

function isSunsetEnemyAllowed() {
    return currentArea === 'sunset' && !hasFullScreenCave() && cavePhase === 'idle' && !isAreaSpawnCutoffReached();
}

function isSnowEnemyAllowed() {
    return currentArea === 'snow' && !hasFullScreenCave() && cavePhase === 'idle' && !isAreaSpawnCutoffReached();
}

function isCyberEnemyAllowed() {
    return currentArea === 'cyber' && !hasFullScreenCave() && cavePhase === 'idle' && !isAreaSpawnCutoffReached();
}

function isActivePlay() {
    return !isMainMenu && isMoving && !isGameOver && !isFallingIntoGap;
}

function updateStatusBars() {
    ensureVitalBarsDom();
    if (healthFill) {
        healthFill.style.width = Math.max(0, Math.min(100, (currentHealth / maxHealth) * 100)) + '%';
    }
    if (energyFill) {
        energyFill.style.width = Math.max(0, Math.min(100, (currentEnergy / maxEnergy) * 100)) + '%';
    }
}

function setHealth(value) {
    currentHealth = Math.max(0, Math.min(maxHealth, value));
    updateStatusBars();
    if (currentHealth <= 0 && !isGameOver && !isMainMenu) {
        triggerGameOver();
    }
}

function setEnergy(value) {
    currentEnergy = Math.max(0, Math.min(maxEnergy, value));
    if (currentEnergy > 0) healthDrainTimerMs = 0;
    updateStatusBars();
}

function clearInvulnerability() {
    isInvulnerable = false;
    if (invulnerableTimeoutId) {
        clearTimeout(invulnerableTimeoutId);
        invulnerableTimeoutId = null;
    }
    if (dinoBlink) dinoBlink.classList.remove('invulnerable');
}

function startInvulnerability(durationMs = invulnerableDurationMs) {
    isInvulnerable = true;
    if (dinoBlink) dinoBlink.classList.add('invulnerable');
    clearTimeout(invulnerableTimeoutId);
    invulnerableTimeoutId = setTimeout(clearInvulnerability, durationMs);
}

function damageDinoByPercent(percent) {
    if (isInvulnerable || !isActivePlay()) return;
    playSfx('hurt');
    setHealth(currentHealth - (maxHealth * percent) / 100);
    if (!isGameOver && currentHealth > 0) {
        startInvulnerability();
    }
}

function canSpawnNextGap(startLeft) {
    if (bridgePairs.length === 0) return true;
    const lastPair = bridgePairs[bridgePairs.length - 1];
    return (startLeft - (lastPair.gapLeft + lastPair.gapWidth)) >= minGapDistance;
}

function getSnowTreeTrunkSpan(leftX, width = snowTreeWidth) {
    const centerX = leftX + width * 0.5;
    const halfTrunk = snowTreeTrunkWidth * 0.5;
    return {
        left: centerX - halfTrunk,
        right: centerX + halfTrunk
    };
}

function isNearAnySnowTreeZone(leftX, width = 0, extraBuffer = 90) {
    if (snowTrees.length === 0) return false;
    const rightX = leftX + width;
    return snowTrees.some(tree => {
        const span = getSnowTreeTrunkSpan(tree.left, tree.width || snowTreeWidth);
        return rightX > span.left - extraBuffer && leftX < span.right + extraBuffer;
    });
}

function spawnBridgeWithGap() {
    if (!isActivePlay() || isCaveActive() || cavePhase !== 'idle' || isAreaSpawnCutoffReached()) return;

    const hasBridge = Math.random() < 0.6;
    const gapWidth = 168;
    const pillarWidth = 24;
    const bridgeWidth = 216;
    const gapOffsetX = hasBridge ? 24 : 0;
    const startLeft = window.innerWidth + 40;
    const itemWidth = hasBridge ? bridgeWidth : gapWidth;

    if (!canSpawnNextGap(startLeft)) return;
    if (isNearAnyShopZone(startLeft, itemWidth)) return;
    if (isNearCaveEntranceCalmZone(startLeft, itemWidth, 120)) return;
    if (isOverCaveGround(startLeft, itemWidth, 80)) return;
    if (isNearAnySnowTreeZone(startLeft, itemWidth, 95)) return;

    const gapLeft = startLeft + gapOffsetX;
    let pillarLeftEl = null;
    let pillarRightEl = null;
    let bridgeEl = null;

    if (hasBridge) {
        pillarLeftEl = createEl('pillar', area, { width: pillarWidth + 'px', left: gapLeft + 'px' });
        pillarRightEl = createEl('pillar', area, { width: pillarWidth + 'px', left: (gapLeft + gapWidth - pillarWidth) + 'px' });
        bridgeEl = createEl('bridge', area, { width: bridgeWidth + 'px', left: startLeft + 'px' });
    }

    bridgePairs.push({
        bridgeEl,
        gapLeft,
        gapWidth,
        pillarLeftEl,
        pillarRightEl,
        gapOffsetX,
        pillarWidth,
        hasSpawnedKrampus: false
    });
    nextSpawnInterval = Math.floor(320 + Math.random() * 180);
}

function updateGroundClipPath() {
    if (!ground) return;
    if (bridgePairs.length === 0) {
        ground.style.clipPath = 'none';
        return;
    }

    const sortedGaps = bridgePairs
        .map(pair => ({
            left: Math.max(0, pair.gapLeft),
            right: Math.max(0, pair.gapLeft + pair.gapWidth)
        }))
        .sort((a, b) => a.left - b.left);

    const points = ['0% 0%'];
    for (const g of sortedGaps) {
        if (g.right <= 0 || g.left >= window.innerWidth + 100) continue;
        points.push(`${g.left}px 0%`, `${g.left}px 100%`, `${g.right}px 100%`, `${g.right}px 0%`);
    }
    points.push('100% 0%', '100% 100%', '0% 100%');
    ground.style.clipPath = `polygon(${points.join(', ')})`;
}

function updateBridgesAndGaps(speed) {
    if (!isActivePlay()) return;

    const dinoRect = dino.getBoundingClientRect();
    const currentMarginBottom = parseInt(window.getComputedStyle(dino).marginBottom, 10);
    const footLeft = dinoRect.left + 28;
    const footRight = dinoRect.right - 24;

    let isOnBridge = false;
    let allFeetInGap = false;

    for (let i = bridgePairs.length - 1; i >= 0; i--) {
        const pair = bridgePairs[i];
        const currentAnchorLeft = pair.bridgeEl
            ? parseFloat(pair.bridgeEl.style.left)
            : pair.gapLeft - pair.gapOffsetX;

        const nextAnchorLeft = currentAnchorLeft - speed;
        const nextGapLeft = nextAnchorLeft + pair.gapOffsetX;
        const nextGapRight = nextGapLeft + pair.gapWidth;
        pair.gapLeft = nextGapLeft;

        if (pair.bridgeEl) {
            pair.bridgeEl.style.left = nextAnchorLeft + 'px';
            const bRect = pair.bridgeEl.getBoundingClientRect();
            const horizontalOnBridge = dinoRect.right - 25 > bRect.left && dinoRect.left + 25 < bRect.right;
            const verticalOnBridge = currentMarginBottom >= 70 && currentMarginBottom <= 120;
            if (horizontalOnBridge && verticalOnBridge) isOnBridge = true;
        }

        if (pair.pillarLeftEl && pair.pillarRightEl) {
            pair.pillarLeftEl.style.left = nextGapLeft + 'px';
            pair.pillarRightEl.style.left = (nextGapLeft + pair.gapWidth - pair.pillarWidth) + 'px';
        }

        if (footLeft >= nextGapLeft && footRight <= nextGapRight) {
            allFeetInGap = true;
        }

        const itemWidth = pair.bridgeEl ? pair.bridgeEl.offsetWidth : pair.gapWidth;
        if (nextAnchorLeft + itemWidth < -60) {
            if (pair.bridgeEl) pair.bridgeEl.remove();
            if (pair.pillarLeftEl) pair.pillarLeftEl.remove();
            if (pair.pillarRightEl) pair.pillarRightEl.remove();
            bridgePairs.splice(i, 1);
        }
    }

    updateGroundClipPath();

    if (allFeetInGap && !isOnBridge && !isJumping && currentMarginBottom <= 78) {
        startFallingToBottom();
    }
}

function clearAllEnemies() {
    clearEntities(tortoises);
    clearEntities(sharkrons);
    clearEntities(krampuses);
    clearEntities(everscreams);
    clearEntities(yetis);
    clearEntities(santanks);
    clearEntities(walkers);
    clearEntities(drones);
    clearEntities(saucers);
}

function getBridgelessGapAt(leftX, width) {
    const centerX = leftX + width * 0.5;
    return bridgePairs.find(pair =>
        !pair.bridgeEl &&
        centerX >= pair.gapLeft + 6 &&
        centerX <= pair.gapLeft + pair.gapWidth - 6
    ) || null;
}

function hasUpcomingBridgelessGap(leftX, width, leadDistancePx) {
    const frontX = leftX + width * 0.5;
    return bridgePairs.some(pair => {
        if (pair.bridgeEl) return false;
        const distToGap = pair.gapLeft - frontX;
        return distToGap >= -10 && distToGap <= leadDistancePx;
    });
}

function hasBridgeAtOrBeforeScreenCenter() {
    const screenCenterX = window.innerWidth * 0.5;
    return bridgePairs.some(pair => {
        if (!pair.bridgeEl) return false;
        const bridgeLeft = parseFloat(pair.bridgeEl.style.left);
        return bridgeLeft + pair.bridgeEl.offsetWidth >= screenCenterX;
    });
}

function isOverAnyGap(leftX, width, buffer = tortoiseBridgeSafeBuffer) {
    const rightX = leftX + width;
    return bridgePairs.some(pair => {
        const pairStart = pair.bridgeEl ? parseFloat(pair.bridgeEl.style.left) : pair.gapLeft;
        const pairEnd = pair.bridgeEl ? pairStart + pair.bridgeEl.offsetWidth : pair.gapLeft + pair.gapWidth;
        return rightX > pairStart - buffer && leftX < pairEnd + buffer;
    });
}

function hasActiveGapOnRight(leftX, rightBuffer = 0) {
    return bridgePairs.some(pair => {
        const pairStart = pair.bridgeEl ? parseFloat(pair.bridgeEl.style.left) : pair.gapLeft;
        const pairEnd = pair.bridgeEl ? pairStart + pair.bridgeEl.offsetWidth : pair.gapLeft + pair.gapWidth;
        return pairEnd >= leftX - rightBuffer;
    });
}

function isFarFromAllGaps(leftX, width, minGapDist = minEverscreamGapDistance) {
    const rightX = leftX + width;
    return bridgePairs.every(pair => {
        const pairStart = pair.bridgeEl ? parseFloat(pair.bridgeEl.style.left) : pair.gapLeft;
        const pairEnd = pair.bridgeEl ? pairStart + pair.bridgeEl.offsetWidth : pair.gapLeft + pair.gapWidth;
        const horizontalGapDistance = Math.max(pairStart - rightX, leftX - pairEnd, 0);
        return horizontalGapDistance >= minGapDist;
    });
}

function isSnowTreeBlockedByBridgeOrGap(
    leftX,
    width = snowTreeWidth,
    gapBufferPx = snowTreeGapBufferPx,
    bridgeBufferPx = snowTreeBridgeBufferPx
) {
    const trunk = getSnowTreeTrunkSpan(leftX, width);

    return bridgePairs.some(pair => {
        const gapStart = pair.gapLeft - gapBufferPx;
        const gapEnd = pair.gapLeft + pair.gapWidth + gapBufferPx;
        const hitsGapWithBuffer = trunk.right > gapStart && trunk.left < gapEnd;
        if (hitsGapWithBuffer) return true;

        if (pair.bridgeEl) {
            const bridgeLeft = parseFloat(pair.bridgeEl.style.left);
            const bridgeWidth = pair.bridgeEl.offsetWidth || 216;
            const bridgeStart = bridgeLeft - bridgeBufferPx;
            const bridgeEnd = bridgeLeft + bridgeWidth + bridgeBufferPx;
            const hitsBridge = trunk.right > bridgeStart && trunk.left < bridgeEnd;
            if (hitsBridge) return true;
        }

        return false;
    });
}

function canSpawnTortoiseAt(leftX, minDistance = minTortoiseDistance) {
    if (isCaveActive() || isNearAnyShopZone(leftX, tortoiseWidth) || isNearCaveEntranceCalmZone(leftX, tortoiseWidth, 80) || isOverCaveGround(leftX, tortoiseWidth, 60)) return false;
    if (hasBridgeAtOrBeforeScreenCenter()) return false;
    if (hasActiveGapOnRight(leftX, tortoiseBridgeSafeBuffer)) return false;
    if (tortoises.some(item => Math.abs(leftX - item.left) < minDistance)) return false;
    return !isOverAnyGap(leftX, tortoiseWidth, tortoiseBridgeSafeBuffer);
}

function spawnTortoiseEntity(variant = 'normal') {
    if (!isActivePlay() || !isSunsetEnemyAllowed()) return;

    const isWhite = variant === 'white';
    const minDistance = isWhite ? minWhiteTortoiseDistance : minTortoiseDistance;
    const startLeft = window.innerWidth + 40;
    if (!canSpawnTortoiseAt(startLeft, minDistance)) return;

    const tortoiseEl = createEl(
        isWhite ? 'white-tortoise' : 'tortoise',
        area,
        { width: tortoiseWidth + 'px', left: startLeft + 'px' }
    );

    tortoises.push({
        el: tortoiseEl,
        left: startLeft,
        width: tortoiseWidth,
        walkSpeed: isWhite ? whiteTortoiseWalkSpeed : tortoiseWalkSpeed,
        damagePercent: isWhite ? whiteTortoiseDamagePercent : tortoiseDamagePercent,
        isFalling: false
    });
}

function startTortoiseFalling(item) {
    if (!item || item.isFalling || !item.el) return;
    item.isFalling = true;

    item.el.classList.add('falling');
    item.el.style.marginBottom = '78px';
    void item.el.offsetWidth;
    item.el.style.marginBottom = '-140px';

    let finished = false;
    const onDone = (e) => {
        if (e && e.target !== item.el) return;
        if (finished) return;
        finished = true;
        item.el.removeEventListener('transitionend', onDone);
        clearTimeout(fallbackTimer);
        if (item.el) {
            item.el.remove();
            item.el = null;
        }
    };

    item.el.addEventListener('transitionend', onDone);
    const fallbackTimer = setTimeout(onDone, 400);
}

function checkTortoiseCollision(item) {
    if (!item.el || item.isFalling || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'sunset') return;

    const d = dino.getBoundingClientRect();
    const t = item.el.getBoundingClientRect();
    if (d.right - 26 > t.left + 14 && d.left + 26 < t.right - 14 && d.bottom - 8 > t.top + 12 && d.top + 20 < t.bottom) {
        damageDinoByPercent(item.damagePercent);
    }
}

function updateTortoises(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'sunset') {
        clearEntities(tortoises);
        return;
    }

    for (let i = tortoises.length - 1; i >= 0; i--) {
        const item = tortoises[i];
        if (!item.el) {
            tortoises.splice(i, 1);
            continue;
        }

        item.left -= speed + item.walkSpeed;
        item.el.style.left = item.left + 'px';

        if (!item.isFalling && getBridgelessGapAt(item.left, item.width)) {
            startTortoiseFalling(item);
        }

        checkTortoiseCollision(item);

        if (item.left + item.width < -100) {
            item.el.remove();
            tortoises.splice(i, 1);
        }
    }
}

function trySpawnSharkron() {
    if (!isActivePlay() || !isSunsetEnemyAllowed() || isCaveActive() || !dino) return;

    const dinoFrontX = dino.getBoundingClientRect().right - 20;
    const targetPair = bridgePairs.find(pair => {
        if (!pair.bridgeEl || sharkrons.some(s => s.pairRef === pair)) return false;
        if (isNearAnyShopZone(pair.gapLeft, pair.gapWidth) || isNearCaveEntranceCalmZone(pair.gapLeft, pair.gapWidth, 80) || isOverCaveGround(pair.gapLeft, pair.gapWidth, 60)) return false;
        const dist = (pair.gapLeft + pair.gapWidth * 0.5) - dinoFrontX;
        return dist > 15 && dist <= sharkronTriggerDistancePx;
    });

    if (!targetPair) return;

    const centerLeft = targetPair.gapLeft + (targetPair.gapWidth - sharkronWidth) * 0.5;
    const isHighMode = Math.random() < 0.5;
    const sharkronEl = createEl('sharkron', area, {
        width: sharkronWidth + 'px',
        height: sharkronHeight + 'px',
        left: centerLeft + 'px',
        bottom: sharkronStartBottom + 'px'
    });
    const innerEl = createEl('sharkron-inner', sharkronEl);

    sharkrons.push({
        el: sharkronEl,
        innerEl,
        pairRef: targetPair,
        offsetFromGapLeft: centerLeft - targetPair.gapLeft,
        left: centerLeft,
        bottom: sharkronStartBottom,
        peakBottom: isHighMode ? sharkronHighPeakBottom : sharkronLowPeakBottom,
        topPauseMs: isHighMode ? sharkronHighTopPauseMs : sharkronLowTopPauseMs,
        phase: 'up',
        pauseTimerMs: 0
    });
}

function checkSharkronCollision(item) {
    if (!item.el || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'sunset') return;

    const d = dino.getBoundingClientRect();
    const s = item.el.getBoundingClientRect();
    if (d.right - 26 > s.left + 24 && d.left + 26 < s.right - 24 && d.bottom - 10 > s.top + 8 && d.top + 20 < s.bottom - 8) {
        damageDinoByPercent(sharkronDamagePercent);
    }
}

function updateSharkrons(speed, deltaMs = 16.67) {
    if (!isActivePlay()) return;
    if (currentArea !== 'sunset') {
        clearEntities(sharkrons);
        return;
    }

    for (let i = sharkrons.length - 1; i >= 0; i--) {
        const item = sharkrons[i];
        if (!item.el) {
            sharkrons.splice(i, 1);
            continue;
        }

        item.left = item.pairRef ? item.pairRef.gapLeft + item.offsetFromGapLeft : item.left - speed;
        item.el.style.left = item.left + 'px';

        if (item.phase === 'up') {
            item.bottom += sharkronAscendSpeed;
            if (item.bottom >= item.peakBottom) {
                item.bottom = item.peakBottom;
                item.phase = 'pause';
                item.pauseTimerMs = 0;
                if (item.innerEl) item.innerEl.classList.add('flip-down');
            }
        } else if (item.phase === 'pause') {
            item.bottom = item.peakBottom;
            item.pauseTimerMs += deltaMs;
            if (item.pauseTimerMs >= item.topPauseMs) item.phase = 'down';
        } else if (item.phase === 'down') {
            item.bottom -= sharkronDescendSpeed;
        }

        item.el.style.bottom = item.bottom + 'px';
        checkSharkronCollision(item);

        if ((item.phase === 'down' && item.bottom <= sharkronStartBottom) || item.left + sharkronWidth < -100) {
            item.el.remove();
            sharkrons.splice(i, 1);
        }
    }
}

function trySpawnKrampus() {
    if (!isActivePlay() || !isSnowEnemyAllowed() || isCaveActive() || !dino) return;

    const dinoFrontX = dino.getBoundingClientRect().right - 20;
    const targetPair = bridgePairs.find(pair => {
        if (pair.bridgeEl || pair.hasSpawnedKrampus) return false;
        if (isNearAnyShopZone(pair.gapLeft, pair.gapWidth) || isNearCaveEntranceCalmZone(pair.gapLeft, pair.gapWidth, 80) || isOverCaveGround(pair.gapLeft, pair.gapWidth, 60)) return false;
        const dist = (pair.gapLeft + pair.gapWidth * 0.5) - dinoFrontX;
        return dist > 20 && dist <= krampusTriggerDistancePx;
    });

    if (!targetPair) return;

    targetPair.hasSpawnedKrampus = true;
    const centerLeft = targetPair.gapLeft + (targetPair.gapWidth - krampusWidth) * 0.5;
    const krampusEl = createEl('krampus', area, {
        width: krampusWidth + 'px',
        height: krampusHeight + 'px',
        left: centerLeft + 'px',
        bottom: krampusStartBottom + 'px'
    });

    krampuses.push({
        el: krampusEl,
        left: centerLeft,
        bottom: krampusStartBottom,
        phase: 'jump-up'
    });
}

function checkKrampusCollision(item) {
    if (!item.el || item.phase === 'falling' || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'snow') return;

    const d = dino.getBoundingClientRect();
    const k = item.el.getBoundingClientRect();
    if (d.right - 26 > k.left + 20 && d.left + 26 < k.right - 20 && d.bottom - 8 > k.top + 16 && d.top + 20 < k.bottom) {
        damageDinoByPercent(krampusDamagePercent);
    }
}

function updateKrampuses(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'snow') {
        clearEntities(krampuses);
        return;
    }

    for (let i = krampuses.length - 1; i >= 0; i--) {
        const item = krampuses[i];
        if (!item.el) {
            krampuses.splice(i, 1);
            continue;
        }

        const horizontalSpeed = item.phase === 'walk' ? speed + krampusWalkSpeed : speed + 2.4;
        item.left -= horizontalSpeed;
        item.el.style.left = item.left + 'px';

        if (item.phase === 'jump-up') {
            item.bottom += krampusJumpUpSpeed;
            if (item.bottom >= krampusJumpPeakBottom) {
                item.bottom = krampusJumpPeakBottom;
                item.phase = 'jump-down';
            }
        } else if (item.phase === 'jump-down') {
            item.bottom -= krampusFallSpeed;
            if (item.bottom <= krampusGroundBottom && !getBridgelessGapAt(item.left, krampusWidth)) {
                item.bottom = krampusGroundBottom;
                item.phase = 'walk';
            } else if (item.bottom < -140) {
                item.el.remove();
                krampuses.splice(i, 1);
                continue;
            }
        } else if (item.phase === 'walk') {
            if (getBridgelessGapAt(item.left, krampusWidth)) {
                item.phase = 'falling';
                item.el.classList.add('falling');
            }
        } else if (item.phase === 'falling') {
            item.bottom -= krampusFallSpeed;
            if (item.bottom <= -140) {
                item.el.remove();
                krampuses.splice(i, 1);
                continue;
            }
        }

        item.el.style.bottom = item.bottom + 'px';
        checkKrampusCollision(item);

        if (item.left + krampusWidth < -100) {
            item.el.remove();
            krampuses.splice(i, 1);
        }
    }
}

function canSpawnEverscreamAt(leftX) {
    if (bridgePairs.length > 0) return false;
    if (isCaveActive() || isNearAnyShopZone(leftX, everscreamWidth) || isNearCaveEntranceCalmZone(leftX, everscreamWidth, 100) || isOverCaveGround(leftX, everscreamWidth, 80)) return false;
    if (hasActiveGapOnRight(leftX, everscreamSafeBuffer)) return false;
    if (everscreams.some(item => Math.abs(leftX - item.left) < minEverscreamDistance)) return false;
    if (!isFarFromAllGaps(leftX, everscreamWidth, minEverscreamGapDistance)) return false;
    return !isOverAnyGap(leftX, everscreamWidth, everscreamSafeBuffer);
}

function trySpawnEverscream() {
    if (!isActivePlay() || !isSnowEnemyAllowed()) return;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnEverscreamAt(startLeft)) return;

    const everscreamEl = createEl('everscream', area, {
        width: everscreamWidth + 'px',
        height: everscreamHeight + 'px',
        left: startLeft + 'px'
    });

    everscreams.push({
        el: everscreamEl,
        left: startLeft,
        width: everscreamWidth
    });
}

function checkEverscreamCollision(item) {
    if (!item.el || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'snow') return;

    const d = dino.getBoundingClientRect();
    const e = item.el.getBoundingClientRect();
    if (d.right - 26 > e.left + 20 && d.left + 26 < e.right - 20 && d.bottom - 8 > e.top + 16 && d.top + 20 < e.bottom) {
        damageDinoByPercent(everscreamDamagePercent);
    }
}

function updateEverscreams(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'snow') {
        clearEntities(everscreams);
        return;
    }

    for (let i = everscreams.length - 1; i >= 0; i--) {
        const item = everscreams[i];
        if (!item.el) {
            everscreams.splice(i, 1);
            continue;
        }

        item.left -= speed;
        item.el.style.left = item.left + 'px';

        checkEverscreamCollision(item);

        if (item.left + item.width < -120) {
            item.el.remove();
            everscreams.splice(i, 1);
        }
    }
}

function canSpawnYetiAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, yetiWidth) || isNearCaveEntranceCalmZone(leftX, yetiWidth, 80)) return false;
    if (isOverCaveGround(leftX, yetiWidth, 60)) return false;
    if (yetis.some(item => Math.abs(leftX - item.left) < minYetiDistance)) return false;
    return !isOverAnyGap(leftX, yetiWidth, yetiSafeBuffer);
}

function trySpawnYeti() {
    if (!isActivePlay() || !isSnowEnemyAllowed() || isCaveActive()) return;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnYetiAt(startLeft)) return;

    const yetiEl = createEl('yeti', area, {
        width: yetiWidth + 'px',
        height: yetiHeight + 'px',
        left: startLeft + 'px',
        bottom: yetiGroundBottom + 'px',
        marginBottom: '0px'
    });

    yetis.push({
        el: yetiEl,
        left: startLeft,
        width: yetiWidth,
        bottom: yetiGroundBottom,
        peakBottom: yetiJumpPeakBottom,
        phase: 'walk',
        hasJumpedNearDino: false
    });
}

function checkYetiCollision(item) {
    if (!item.el || item.phase === 'falling' || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'snow') return;

    const d = dino.getBoundingClientRect();
    const y = item.el.getBoundingClientRect();
    if (d.right - 26 > y.left + 20 && d.left + 26 < y.right - 20 && d.bottom - 8 > y.top + 16 && d.top + 20 < y.bottom) {
        damageDinoByPercent(yetiDamagePercent);
    }
}

function updateYetis(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'snow') {
        clearEntities(yetis);
        return;
    }

    const dinoFrontX = dino ? dino.getBoundingClientRect().right - 20 : 0;

    for (let i = yetis.length - 1; i >= 0; i--) {
        const item = yetis[i];
        if (!item.el) {
            yetis.splice(i, 1);
            continue;
        }

        const isJumpingOrPassing = item.phase === 'jump-up' || item.phase === 'jump-down';
        const horizontalSpeed = item.phase === 'walk' ? speed + yetiWalkSpeed : speed + yetiJumpPassSpeed;
        item.left -= horizontalSpeed;
        item.el.style.left = item.left + 'px';

        if (item.phase === 'walk') {
            if (hasUpcomingBridgelessGap(item.left, item.width, yetiGapJumpLeadPx)) {
                item.peakBottom = yetiGapJumpPeakBottom;
                item.phase = 'jump-up';
            } else if (!item.hasJumpedNearDino && dino) {
                const distToDino = item.left - dinoFrontX;
                if (distToDino > 0 && distToDino <= yetiTriggerDistancePx) {
                    item.hasJumpedNearDino = true;
                    item.peakBottom = yetiJumpPeakBottom;
                    item.phase = 'jump-up';
                }
            }
        }

        if (item.phase === 'jump-up') {
            item.bottom += yetiJumpUpSpeed;
            if (item.bottom >= (item.peakBottom || yetiJumpPeakBottom)) {
                item.bottom = item.peakBottom || yetiJumpPeakBottom;
                item.phase = 'jump-down';
            }
        } else if (item.phase === 'jump-down') {
            item.bottom -= yetiFallSpeed;
            if (item.bottom <= yetiGroundBottom && !getBridgelessGapAt(item.left, yetiWidth)) {
                item.bottom = yetiGroundBottom;
                item.peakBottom = yetiJumpPeakBottom;
                item.phase = 'walk';
            } else if (item.bottom < -140) {
                item.el.remove();
                yetis.splice(i, 1);
                continue;
            }
        } else if (item.phase === 'walk' && !isJumpingOrPassing) {
            if (getBridgelessGapAt(item.left, yetiWidth)) {
                item.peakBottom = yetiGapJumpPeakBottom;
                item.phase = 'jump-up';
            }
        } else if (item.phase === 'falling') {
            item.bottom -= yetiFallSpeed;
            if (item.bottom <= -140) {
                item.el.remove();
                yetis.splice(i, 1);
                continue;
            }
        }

        item.el.style.bottom = item.bottom + 'px';
        checkYetiCollision(item);

        if (item.left + item.width < -120) {
            item.el.remove();
            yetis.splice(i, 1);
        }
    }
}

function hasNearbyCyberEnemyAt(leftX, minDistance = minSharedCyberEnemyDistance) {
    const activeGroups = [santanks, walkers, drones];
    return activeGroups.some(group =>
        group.some(item => Math.abs(leftX - item.left) < minDistance)
    );
}

function canSpawnSantankAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, santankWidth) || isNearCaveEntranceCalmZone(leftX, santankWidth, 80)) return false;
    if (isOverCaveGround(leftX, santankWidth, 60)) return false;
    if (hasNearbyCyberEnemyAt(leftX, Math.max(minSantankDistance, minSharedCyberEnemyDistance))) return false;
    return !isOverAnyGap(leftX, santankWidth, santankSafeBuffer);
}

function trySpawnSantank() {
    if (!isActivePlay() || !isCyberEnemyAllowed() || isCaveActive()) return false;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnSantankAt(startLeft)) return false;

    const santankEl = createEl('santank', area, {
        width: santankWidth + 'px',
        height: santankHeight + 'px',
        left: startLeft + 'px',
        bottom: santankGroundBottom + 'px',
        marginBottom: '0px'
    });

    santanks.push({
        el: santankEl,
        left: startLeft,
        width: santankWidth,
        bottom: santankGroundBottom,
        phase: 'walk',
        lastStompAt: 0
    });
    return true;
}

function triggerSantankBounceJump() {
    performJump({ forceBounce: true, targetPeakBottom: 290 });
}

function checkSantankCollision(item, now = performance.now()) {
    if (!item.el || item.phase === 'falling' || !dino || !isActivePlay() || currentArea !== 'cyber') return;

    const d = dino.getBoundingClientRect();
    const s = item.el.getBoundingClientRect();

    const horizontalOverlap = d.right - 22 > s.left + 12 && d.left + 22 < s.right - 12;
    if (!horizontalOverlap) return;

    const santankTopSurfaceY = s.top + 10;
    const santankStompFloorY = s.top + Math.min(54, s.height * 0.36);

    const isSteppingOnTop = d.bottom >= santankTopSurfaceY && d.bottom <= santankStompFloorY && d.top < santankTopSurfaceY;
    if (isSteppingOnTop) {
        if (now - (item.lastStompAt || 0) >= santankStompCooldownMs) {
            item.lastStompAt = now;
            triggerSantankBounceJump();
        }
        return;
    }

    const bodyOverlap = d.bottom - 8 > santankStompFloorY && d.top + 20 < s.bottom;
    if (bodyOverlap && !isInvulnerable) {
        damageDinoByPercent(santankDamagePercent);
    }
}

function updateSantanks(speed, now = performance.now()) {
    if (!isActivePlay()) return;
    if (currentArea !== 'cyber') {
        clearEntities(santanks);
        return;
    }

    for (let i = santanks.length - 1; i >= 0; i--) {
        const item = santanks[i];
        if (!item.el) {
            santanks.splice(i, 1);
            continue;
        }

        item.left -= speed + santankWalkSpeed;
        item.el.style.left = item.left + 'px';

        if (item.phase === 'walk') {
            if (getBridgelessGapAt(item.left, item.width)) {
                item.phase = 'falling';
            }
        } else if (item.phase === 'falling') {
            item.bottom -= santankFallSpeed;
            item.el.style.bottom = item.bottom + 'px';
            if (item.bottom <= -180) {
                item.el.remove();
                santanks.splice(i, 1);
                continue;
            }
        }

        checkSantankCollision(item, now);

        if (item.left + item.width < -160) {
            item.el.remove();
            santanks.splice(i, 1);
        }
    }
}

function canSpawnWalkerAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, walkerWidth) || isNearCaveEntranceCalmZone(leftX, walkerWidth, 80)) return false;
    if (isOverCaveGround(leftX, walkerWidth, 60)) return false;
    if (hasNearbyCyberEnemyAt(leftX, Math.max(minWalkerDistance, minSharedCyberEnemyDistance))) return false;
    return !isOverAnyGap(leftX, walkerWidth, walkerSafeBuffer);
}

function trySpawnWalker() {
    if (!isActivePlay() || !isCyberEnemyAllowed() || isCaveActive()) return false;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnWalkerAt(startLeft)) return false;

    const walkerEl = createEl('walker', area, {
        width: walkerWidth + 'px',
        height: walkerHeight + 'px',
        left: startLeft + 'px',
        bottom: walkerGroundBottom + 'px',
        marginBottom: '0px'
    });

    walkers.push({
        el: walkerEl,
        left: startLeft,
        width: walkerWidth,
        bottom: walkerGroundBottom,
        phase: 'walk',
        lastStompAt: 0
    });
    return true;
}

function checkWalkerCollision(item, now = performance.now()) {
    if (!item.el || item.phase === 'falling' || !dino || !isActivePlay() || currentArea !== 'cyber') return;

    const d = dino.getBoundingClientRect();
    const w = item.el.getBoundingClientRect();

    const horizontalOverlap = d.right - 22 > w.left + 14 && d.left + 22 < w.right - 14;
    if (!horizontalOverlap) return;

    const walkerTopSurfaceY = w.top + 10;
    const walkerStompFloorY = w.top + Math.min(50, w.height * 0.35);

    const isSteppingOnTop = d.bottom >= walkerTopSurfaceY && d.bottom <= walkerStompFloorY && d.top < walkerTopSurfaceY;
    if (isSteppingOnTop) {
        if (now - (item.lastStompAt || 0) >= walkerStompCooldownMs) {
            item.lastStompAt = now;
            triggerSantankBounceJump();
        }
        return;
    }

    const bodyOverlap = d.bottom - 8 > walkerStompFloorY && d.top + 20 < w.bottom;
    if (bodyOverlap && !isInvulnerable) {
        damageDinoByPercent(walkerDamagePercent);
    }
}

function updateWalkers(speed, now = performance.now()) {
    if (!isActivePlay()) return;
    if (currentArea !== 'cyber') {
        clearEntities(walkers);
        return;
    }

    for (let i = walkers.length - 1; i >= 0; i--) {
        const item = walkers[i];
        if (!item.el) {
            walkers.splice(i, 1);
            continue;
        }

        const isJumping = item.phase === 'jump-up' || item.phase === 'jump-down';
        const horizontalSpeed = isJumping ? speed + walkerJumpPassSpeed : speed + walkerWalkSpeed;
        item.left -= horizontalSpeed;
        item.el.style.left = item.left + 'px';

        if (item.phase === 'walk' && hasUpcomingBridgelessGap(item.left, item.width, walkerGapJumpLeadPx)) {
            item.phase = 'jump-up';
        }

        if (item.phase === 'jump-up') {
            item.bottom += walkerJumpUpSpeed;
            if (item.bottom >= walkerJumpPeakBottom) {
                item.bottom = walkerJumpPeakBottom;
                item.phase = 'jump-down';
            }
        } else if (item.phase === 'jump-down') {
            item.bottom -= walkerFallSpeed;
            if (item.bottom <= walkerGroundBottom && !getBridgelessGapAt(item.left, walkerWidth)) {
                item.bottom = walkerGroundBottom;
                item.phase = 'walk';
            } else if (item.bottom < -160) {
                item.el.remove();
                walkers.splice(i, 1);
                continue;
            }
        } else if (item.phase === 'walk') {
            if (getBridgelessGapAt(item.left, walkerWidth)) {
                item.phase = 'jump-up';
            }
        }

        item.el.style.bottom = item.bottom + 'px';
        checkWalkerCollision(item, now);

        if (item.left + item.width < -160) {
            item.el.remove();
            walkers.splice(i, 1);
        }
    }
}

function canSpawnDroneAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, droneWidth) || isNearCaveEntranceCalmZone(leftX, droneWidth, 80)) return false;
    if (isOverCaveGround(leftX, droneWidth, 40)) return false;
    if (hasNearbyCyberEnemyAt(leftX, Math.max(minDroneDistance, minSharedCyberEnemyDistance))) return false;
    return !isOverAnyGap(leftX, droneWidth, droneSafeBuffer);
}

function trySpawnDrone() {
    if (!isActivePlay() || !isCyberEnemyAllowed() || isCaveActive()) return false;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnDroneAt(startLeft)) return false;

    const droneEl = createEl('drone', area, {
        width: droneWidth + 'px',
        height: droneHeight + 'px',
        left: startLeft + 'px',
        bottom: droneBottom + 'px'
    });

    drones.push({
        el: droneEl,
        left: startLeft,
        width: droneWidth,
        baseBottom: droneBottom,
        hoverPhase: Math.random() * Math.PI * 2
    });
    return true;
}

function trySpawnNextCyberEnemy() {
    if (!isActivePlay() || !isCyberEnemyAllowed() || isCaveActive()) return;

    for (let attempt = 0; attempt < cyberEnemyCycle.length; attempt++) {
        const type = cyberEnemyCycle[cyberEnemyCycleIndex];
        cyberEnemyCycleIndex = (cyberEnemyCycleIndex + 1) % cyberEnemyCycle.length;

        let spawned = false;
        if (type === 'santank') spawned = trySpawnSantank();
        else if (type === 'drone') spawned = trySpawnDrone();
        else if (type === 'walker') spawned = trySpawnWalker();

        if (spawned) {
            cyberEnemySpawnTimerMs = 0;
            return;
        }
    }

    cyberEnemySpawnTimerMs = cyberEnemySpawnIntervalMs - 400;
}

function checkDroneCollision(item) {
    if (!item.el || !dino || isInvulnerable || !isActivePlay() || currentArea !== 'cyber') return;

    const d = dino.getBoundingClientRect();
    const dr = item.el.getBoundingClientRect();

    const horizontalOverlap = d.right - 24 > dr.left + 14 && d.left + 24 < dr.right - 14;
    const verticalOverlap = d.top + 14 < dr.bottom - 8 && d.bottom - 8 > dr.top + 8;

    if (horizontalOverlap && verticalOverlap) {
        damageDinoByPercent(droneDamagePercent);
    }
}

function updateDrones(speed, deltaMs = 16.67) {
    if (!isActivePlay()) return;
    if (currentArea !== 'cyber') {
        clearEntities(drones);
        return;
    }

    for (let i = drones.length - 1; i >= 0; i--) {
        const item = drones[i];
        if (!item.el) {
            drones.splice(i, 1);
            continue;
        }

        item.left -= speed + droneMoveSpeed;
        item.hoverPhase += deltaMs * droneHoverSpeed;
        const currentBottom = item.baseBottom + Math.sin(item.hoverPhase) * droneHoverAmplitude;

        item.el.style.left = item.left + 'px';
        item.el.style.bottom = currentBottom + 'px';

        checkDroneCollision(item);

        if (item.left + item.width < -140) {
            item.el.remove();
            drones.splice(i, 1);
        }
    }
}

function canSpawnSaucerAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, saucerWidth) || isNearCaveEntranceCalmZone(leftX, saucerWidth, 80)) return false;
    return !saucers.some(item => Math.abs(leftX - item.left) < minSaucerDistance);
}

function trySpawnSaucer() {
    if (!isActivePlay() || !isCyberEnemyAllowed() || isCaveActive()) return;

    const startLeft = window.innerWidth + 60;
    if (!canSpawnSaucerAt(startLeft)) return;

    const saucerEl = createEl('saucer', area, {
        width: saucerWidth + 'px',
        height: saucerHeight + 'px',
        left: startLeft + 'px',
        top: saucerTop + 'px'
    });

    saucers.push({
        el: saucerEl,
        left: startLeft,
        width: saucerWidth
    });
}

function updateSaucers(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'cyber') {
        clearEntities(saucers);
        return;
    }

    for (let i = saucers.length - 1; i >= 0; i--) {
        const item = saucers[i];
        if (!item.el) {
            saucers.splice(i, 1);
            continue;
        }

        item.left -= speed + saucerMoveSpeed;
        item.el.style.left = item.left + 'px';

        if (item.left + item.width < -320) {
            item.el.remove();
            saucers.splice(i, 1);
        }
    }
}

function canSpawnSnowTreeAt(leftX) {
    if (isCaveActive() || hasFullScreenCave() || isNearAnyShopZone(leftX, snowTreeWidth) || isNearCaveEntranceCalmZone(leftX, snowTreeWidth, 120)) return false;
    const totalCaveBuffer = Math.max(snowTreeSafeBuffer, snowTreeCaveGapBufferPx);
    if (isOverCaveGround(leftX, snowTreeWidth, totalCaveBuffer)) return false;
    if (hasActiveGapOnRight(leftX, snowTreeGapBufferPx)) return false;

    if (snowTrees.some(item => Math.abs(leftX - item.left) < minSnowTreeDistance)) return false;

    return !isSnowTreeBlockedByBridgeOrGap(leftX, snowTreeWidth, snowTreeGapBufferPx, snowTreeBridgeBufferPx);
}

function trySpawnSnowTree() {
    if (!isActivePlay() || !isSnowEnemyAllowed() || isCaveActive()) return;

    const startLeft = window.innerWidth + 40;
    if (!canSpawnSnowTreeAt(startLeft)) return;

    const parentContainer = board || area;
    const treeEl = createEl('snow-tree', parentContainer, {
        width: snowTreeWidth + 'px',
        height: snowTreeHeight + 'px',
        left: startLeft + 'px'
    });

    snowTrees.push({
        el: treeEl,
        left: startLeft,
        width: snowTreeWidth
    });
}

function updateSnowTrees(speed) {
    if (!isActivePlay()) return;
    if (currentArea !== 'snow') {
        clearEntities(snowTrees);
        return;
    }

    for (let i = snowTrees.length - 1; i >= 0; i--) {
        const item = snowTrees[i];
        if (!item.el) {
            snowTrees.splice(i, 1);
            continue;
        }

        item.left -= speed;
        item.el.style.left = item.left + 'px';

        if (
            isSnowTreeBlockedByBridgeOrGap(item.left, item.width, snowTreeGapBufferPx, snowTreeBridgeBufferPx) ||
            isOverCaveGround(item.left, item.width, Math.max(snowTreeSafeBuffer, snowTreeCaveGapBufferPx))
        ) {
            item.el.remove();
            snowTrees.splice(i, 1);
            continue;
        }

        if (item.left + item.width < -300) {
            item.el.remove();
            snowTrees.splice(i, 1);
        }
    }
}

function canSpawnShopAt(leftX) {
    if (shops.some(item => Math.abs(leftX - item.left) < minShopDistance)) return false;
    const rightX = leftX + shopWidth;
    return !bridgePairs.some(pair => rightX > pair.gapLeft - 30 && leftX < pair.gapLeft + pair.gapWidth + 30);
}

function computeShopSmoothVisibility(leftX) {
    const fadeStart = window.innerWidth + 120;
    const fadeEnd = window.innerWidth - 40;
    if (leftX >= fadeStart) return 0;
    if (leftX <= fadeEnd) return 1;
    return Math.max(0, Math.min(1, (fadeStart - leftX) / (fadeStart - fadeEnd)));
}

function trySpawnAreaShopAt117(anchorLeftX = window.innerWidth + 40) {
    if (!isActivePlay() || hasSpawnedShopForCurrentArea) return;
    if (cavePhase === 'idle' && areaTimerMs < caveShopTriggerTimeMs) return;

    const startLeft = anchorLeftX;
    if (!canSpawnShopAt(startLeft)) return;

    hasSpawnedShopForCurrentArea = true;
    const initialOpacity = computeShopSmoothVisibility(startLeft);

    const shopEl = createEl('shop', area, {
        width: shopWidth + 'px',
        left: startLeft + 'px',
        opacity: String(initialOpacity)
    });
    const foodEl = createEl('shop-food', area, {
        width: foodWidth + 'px',
        left: (startLeft + foodOffsetX) + 'px',
        opacity: String(initialOpacity)
    });

    shops.push({
        el: shopEl,
        left: startLeft,
        width: shopWidth,
        foodEl,
        foodCollected: false
    });
}

function checkFoodPickup(item) {
    if (!item.foodEl || item.foodCollected || !dino) return;

    const d = dino.getBoundingClientRect();
    const f = item.foodEl.getBoundingClientRect();
    if (d.right - 16 > f.left && d.left + 16 < f.right && d.bottom > f.top && d.top < f.bottom) {
        item.foodCollected = true;
        setEnergy(maxEnergy);
        setHealth(maxHealth);
        item.foodEl.remove();
        item.foodEl = null;
    }
}

function updateShops(speed) {
    if (!isActivePlay()) return;

    if (cavePhase === 'idle' && !hasSpawnedShopForCurrentArea && areaTimerMs >= caveShopTriggerTimeMs) {
        trySpawnAreaShopAt117(window.innerWidth + 40);
    }

    for (let i = shops.length - 1; i >= 0; i--) {
        const item = shops[i];
        item.left -= speed;
        const opacity = computeShopSmoothVisibility(item.left);

        if (item.el) {
            item.el.style.left = item.left + 'px';
            item.el.style.opacity = String(opacity);
        }

        if (item.foodEl && !item.foodCollected) {
            item.foodEl.style.left = (item.left + foodOffsetX) + 'px';
            item.foodEl.style.opacity = String(opacity);
            checkFoodPickup(item);
        }

        if (item.left + item.width < -100) {
            if (item.el) item.el.remove();
            if (item.foodEl) item.foodEl.remove();
            shops.splice(i, 1);
        }
    }
}

function syncCaveVisuals() {
    if (caveBg) caveBg.style.left = caveLeftX + 'px';
    if (caveGround) {
        caveGround.style.left = caveLeftX + 'px';
        caveGround.style.backgroundPosition = '0px bottom';
    }
    if (caveCeiling) caveCeiling.style.left = caveLeftX + 'px';
}

function setCaveDisplay(visible) {
    const displayValue = visible ? 'block' : 'none';
    if (caveBg) caveBg.style.display = displayValue;
    if (caveGround) caveGround.style.display = displayValue;
    if (caveCeiling) caveCeiling.style.display = displayValue;
}

function getAreaThemeConfig(areaName) {
    const themes = {
        sunset: {
            bg: "url('asset/bg/sunset.png') no-repeat center bottom / cover",
            caveBgImg: '',
            groundImg: "url('asset/platform/platform1.png')",
            filter: 'sepia(0.45) hue-rotate(-25deg) saturate(1.4) brightness(0.65) contrast(1.15)',
            shadow: '0 -4px 15px rgba(45, 10, 15, 0.45)',
            ceiling: null
        },
        snow: {
            bg: "url('asset/bg/snowy.jpg') no-repeat center bottom / cover",
            caveBgImg: '',
            groundImg: "url('asset/platform/snowplatform.jpg')",
            filter: 'none',
            shadow: '0 -4px 15px rgba(15, 23, 42, 0.35)',
            ceiling: {
                sideImg: "url('asset/platform/sideicetop.png')",
                mainImg: "url('asset/platform/icetop.png')"
            }
        },
        cyber: {
            bg: "url('asset/bg/cybercity.jpg') no-repeat center bottom / cover",
            caveBgImg: "url('asset/bg/cybercave.jpg') no-repeat center bottom / cover",
            groundImg: "url('asset/platform/cyberplatform.jpg')",
            filter: 'none',
            shadow: '0 -4px 15px rgba(8, 15, 35, 0.5)',
            ceiling: {
                sideImg: "url('asset/platform/sidecybertop.png')",
                mainImg: "url('asset/platform/cybertop.png')"
            }
        }
    };
    return themes[areaName] || null;
}

function applyGroundThemeToEl(targetEl, theme) {
    if (!targetEl || !theme) return;
    targetEl.style.backgroundImage = theme.groundImg;
    targetEl.style.filter = theme.filter;
    targetEl.style.boxShadow = theme.shadow;
}

function applyCaveBgTheme(areaName) {
    if (!caveBg) return;
    const theme = getAreaThemeConfig(areaName);
    caveBg.style.background = theme && theme.caveBgImg ? theme.caveBgImg : '';
}

function applyCaveCeilingTheme(areaName) {
    const theme = getAreaThemeConfig(areaName);
    const ceilingCfg = theme ? theme.ceiling : null;

    if (ceilingCfg) {
        if (caveCeilingLeft) caveCeilingLeft.style.backgroundImage = ceilingCfg.sideImg;
        if (caveCeilingMain) caveCeilingMain.style.backgroundImage = ceilingCfg.mainImg;
        if (caveCeilingRight) caveCeilingRight.style.backgroundImage = ceilingCfg.sideImg;
    } else {
        if (caveCeilingLeft) caveCeilingLeft.style.backgroundImage = '';
        if (caveCeilingMain) caveCeilingMain.style.backgroundImage = '';
        if (caveCeilingRight) caveCeilingRight.style.backgroundImage = '';
    }
}

function applyAreaVisuals(areaName) {
    if (areaName !== 'sunset') {
        clearEntities(tortoises);
        clearEntities(sharkrons);
    }
    if (areaName !== 'snow') {
        clearEntities(krampuses);
        clearEntities(everscreams);
        clearEntities(yetis);
        clearEntities(snowTrees);
    }
    if (areaName !== 'cyber') {
        clearEntities(santanks);
        clearEntities(walkers);
        clearEntities(drones);
        clearEntities(saucers);
    }

    const theme = getAreaThemeConfig(areaName);
    if (!theme) return;

    if (board) board.style.background = theme.bg;
    applyGroundThemeToEl(ground, theme);
    applyGroundThemeToEl(caveGround, theme);
    applyCaveBgTheme(areaName);
    applyCaveCeilingTheme(areaName);
    if (!isMainMenu && !isGameOver) {
        ensureBgmPlayback(areaName);
    }
}

function startCaveTransition(nextArea) {
    caveTargetArea = nextArea;
    cavePhase = 'entering';
    caveLeftX = window.innerWidth;
    hasSwitchedAreaMidCave = false;
    hasTeleportedDuringFlash = false;
    caveFlashActive = false;
    caveFlashStage = 'none';
    caveFlashTimerMs = 0;
    setCaveFlashVisual(0);
    spawnTimer = 0;
    setCaveDisplay(true);
    applyGroundThemeToEl(caveGround, getAreaThemeConfig(currentArea));
    applyCaveBgTheme(currentArea);
    applyCaveCeilingTheme(currentArea);
    syncCaveVisuals();
    trySpawnAreaShopAt117(caveLeftX + caveShopOffsetX);
}

function commitCaveTargetArea() {
    if (hasSwitchedAreaMidCave) return;
    hasSwitchedAreaMidCave = true;
    currentAreaIndex = areaOrder.indexOf(caveTargetArea);
    currentArea = caveTargetArea;
    areaTimerMs = 0;
    hasSpawnedShopForCurrentArea = false;
    applyAreaVisuals(currentArea);
}

function teleportDinoAndFinishCave(exitLeftX) {
    if (hasTeleportedDuringFlash) return;
    hasTeleportedDuringFlash = true;

    clearActiveJumpListener();
    isJumping = false;
    if (dino) {
        dino.className = '';
        dino.style.transition = 'none';
        dino.style.marginBottom = '72px';
        void dino.offsetWidth;
        dino.style.transition = '';
    }

    commitCaveTargetArea();
    caveLeftX = exitLeftX;
    syncCaveVisuals();
    setCaveDisplay(false);
    cavePhase = 'idle';
}

function updateCaveFlashTransition(deltaMs = 16.67) {
    if (!caveFlashActive) return;

    caveFlashTimerMs += deltaMs;

    if (caveFlashStage === 'fade-in') {
        const progress = Math.min(1, caveFlashTimerMs / caveFlashFadeInMs);
        setCaveFlashVisual(progress);
        if (progress >= 1) {
            caveFlashStage = 'hold';
            caveFlashTimerMs = 0;
            teleportDinoAndFinishCave(-window.innerWidth * caveLengthMultiplier - 80);
        }
    } else if (caveFlashStage === 'hold') {
        setCaveFlashVisual(1);
        if (caveFlashTimerMs >= caveFlashHoldMs) {
            caveFlashStage = 'fade-out';
            caveFlashTimerMs = 0;
        }
    } else if (caveFlashStage === 'fade-out') {
        const progress = Math.min(1, caveFlashTimerMs / caveFlashFadeOutMs);
        setCaveFlashVisual(1 - progress);
        if (progress >= 1) {
            caveFlashActive = false;
            caveFlashStage = 'none';
            caveFlashTimerMs = 0;
            setCaveFlashVisual(0);
        }
    }
}

function updateCaveAndAreaCycle(speed, deltaMs = 16.67) {
    updateCaveFlashTransition(deltaMs);
    if (!isActivePlay() || !caveBg) return;

    if (cavePhase === 'idle') {
        areaTimerMs += deltaMs;
        if (areaTimerMs >= areaDurationMs) {
            startCaveTransition(areaOrder[(currentAreaIndex + 1) % areaOrder.length]);
        }
        return;
    }

    caveLeftX -= speed;
    if (cavePhase === 'entering' && caveLeftX <= 0) {
        caveLeftX = 0;
        cavePhase = 'exiting';
    }
    syncCaveVisuals();

    if (
        cavePhase === 'exiting' &&
        !hasTeleportedDuringFlash &&
        !caveFlashActive &&
        caveLeftX <= -window.innerWidth * (caveLengthMultiplier * 0.25)
    ) {
        startCaveMidFlashTransition();
        return;
    }

    if (cavePhase === 'exiting') {
        if (!hasSwitchedAreaMidCave && caveLeftX <= -window.innerWidth * (caveLengthMultiplier * 0.5)) {
            commitCaveTargetArea();
        }
        if (caveLeftX <= -window.innerWidth * caveLengthMultiplier) {
            commitCaveTargetArea();
            setCaveDisplay(false);
            cavePhase = 'idle';
        }
    }
}

function show_explode() {
    const explode = createEl('explode', area, { marginLeft: '80px', bottom: '7px' });
    explode.addEventListener('animationend', () => {
        explode.style.display = 'none';
    });
}

function spawnDinoDeathAscendAnimation() {
    const parentContainer = area || board || document.body;
    if (!parentContainer) return;

    document.querySelectorAll('.dino-death-ghost').forEach(el => el.remove());

    let spawnLeft = 100;
    let spawnTop = Math.max(80, window.innerHeight - 190);
    let ghostWidth = 112;
    let ghostHeight = 112;

    if (dino) {
        const rect = dino.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
            ghostWidth = Math.max(96, Math.round(rect.width));
            ghostHeight = Math.max(96, Math.round(rect.height));
            spawnLeft = Math.round(rect.left + (rect.width - ghostWidth) * 0.5);
            spawnTop = Math.round(rect.top + (rect.height - ghostHeight) * 0.5);
        }
        dino.style.visibility = 'hidden';
    }

    const ghostEl = document.createElement('div');
    ghostEl.className = 'dino-death-ghost';
    ghostEl.style.width = ghostWidth + 'px';
    ghostEl.style.height = ghostHeight + 'px';
    ghostEl.style.left = spawnLeft + 'px';
    ghostEl.style.top = spawnTop + 'px';
    parentContainer.appendChild(ghostEl);

    ghostEl.addEventListener('animationend', () => {
        ghostEl.remove();
    }, { once: true });

    setTimeout(() => {
        if (ghostEl.isConnected) ghostEl.remove();
    }, 2000);
}

let jumpGeneration = 0;
let activeJumpListener = null;

function clearActiveJumpListener() {
    if (activeJumpListener && dino) {
        dino.removeEventListener('transitionend', activeJumpListener);
        activeJumpListener = null;
    }
}

function performJump({ forceBounce = false, targetPeakBottom = 262 } = {}) {
    if (!isActivePlay()) return;
    if (isJumping && !forceBounce) return;

    clearActiveJumpListener();
    const currentJumpId = ++jumpGeneration;
    isJumping = true;

    const currentBottom = parseFloat(window.getComputedStyle(dino).marginBottom) || 72;
    const peakValuePx = Math.max(targetPeakBottom, currentBottom + 130) + 'px';

    dino.className = 'jump-up';
    dino.style.transition = 'none';
    dino.style.marginBottom = Math.max(72, currentBottom) + 'px';
    void dino.offsetWidth;
    dino.style.transition = '';
    dino.style.marginBottom = peakValuePx;

    const onTransitionEnd = function (e) {
        if (e && e.target !== dino) return;
        if (currentJumpId !== jumpGeneration || isFallingIntoGap || isGameOver) {
            clearActiveJumpListener();
            return;
        }
        if (dino.style.marginBottom === peakValuePx) {
            dino.className = 'jump-down';
            dino.style.marginBottom = '72px';
        } else {
            isJumping = false;
            dino.className = '';
            clearActiveJumpListener();
        }
    };

    activeJumpListener = onTransitionEnd;
    dino.addEventListener('transitionend', onTransitionEnd);
}

window.addEventListener('keydown', (e) => {
    if (isMainMenu) {
        if (isSettingsOpen) {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeSettingsModal();
            }
            return;
        }
        e.preventDefault();
        revealMainMenuOptions();
        return;
    }

    if (isGameOver) return;

    const isSpaceKey = e.code === 'Space' || e.key === ' ' || e.keyCode === 32;
    if (isSpaceKey) {
        e.preventDefault();
        unlockPendingBgmOnUserGesture();
        performJump();
    }
});

function jump() {
    if (isMainMenu) {
        if (!isSettingsOpen) {
            revealMainMenuOptions();
        }
        return;
    }
    if (isGameOver) return;
    unlockPendingBgmOnUserGesture();
    performJump();
}

function startFallingToBottom() {
    if (isFallingIntoGap || isGameOver) return;
    isFallingIntoGap = true;
    isJumping = false;
    isMoving = false;
    clearActiveJumpListener();
    clearInvulnerability();

    void dino.offsetWidth;
    dino.className = 'falling';
    dino.style.marginBottom = '-140px';

    let reachedBottom = false;
    const onReachBottom = (e) => {
        if (e && e.target !== dino) return;
        if (reachedBottom) return;
        reachedBottom = true;
        dino.removeEventListener('transitionend', onReachBottom);
        clearTimeout(fallbackTimer);
        setHealth(0);
    };

    dino.addEventListener('transitionend', onReachBottom);
    const fallbackTimer = setTimeout(onReachBottom, 420);
}

function showGameOverUI() {
    if (legacyGameOverEl) legacyGameOverEl.style.display = 'none';
    show_explode();
    spawnDinoDeathAscendAnimation();
    if (dino) {
        dino.classList.remove('falling');
        dino.classList.add('freeze');
    }
    if (gameOverOverlayEl) {
        gameOverOverlayEl.style.display = 'flex';
    }
}

function triggerGameOver() {
    if (isGameOver) return;
    isGameOver = true;
    isMoving = false;
    clearActiveJumpListener();
    clearInvulnerability();
    playSfx('death');
    ensureGameOverBgmPlayback();
    startGameOverBgmFadeOut();
    showGameOverUI();
}

function gameLoop(now = performance.now()) {
    const deltaMs = now - lastFrameTime;
    lastFrameTime = now;

    updateBgmSystem(deltaMs);

    if (!isActivePlay()) return;

    playTimeMs += deltaMs;

    if (isSunsetEnemyAllowed()) {
        tortoiseSpawnTimerMs += deltaMs;
        if (tortoiseSpawnTimerMs >= tortoiseSpawnIntervalMs) {
            tortoiseSpawnTimerMs = 0;
            spawnTortoiseEntity('normal');
        }

        whiteTortoiseSpawnTimerMs += deltaMs;
        if (whiteTortoiseSpawnTimerMs >= whiteTortoiseSpawnIntervalMs) {
            whiteTortoiseSpawnTimerMs = 0;
            spawnTortoiseEntity('white');
        }

        sharkronSpawnTimerMs += deltaMs;
        if (sharkronSpawnTimerMs >= sharkronSpawnIntervalMs) {
            sharkronSpawnTimerMs = 0;
            trySpawnSharkron();
        }
    }

    if (isSnowEnemyAllowed()) {
        krampusSpawnTimerMs += deltaMs;
        if (krampusSpawnTimerMs >= krampusSpawnIntervalMs) {
            krampusSpawnTimerMs = 0;
            trySpawnKrampus();
        }

        everscreamSpawnTimerMs += deltaMs;
        if (everscreamSpawnTimerMs >= everscreamSpawnIntervalMs) {
            everscreamSpawnTimerMs = 0;
            trySpawnEverscream();
        }

        yetiSpawnTimerMs += deltaMs;
        if (yetiSpawnTimerMs >= yetiSpawnIntervalMs) {
            yetiSpawnTimerMs = 0;
            trySpawnYeti();
        }

        snowTreeSpawnTimerMs += deltaMs;
        if (snowTreeSpawnTimerMs >= snowTreeSpawnIntervalMs) {
            snowTreeSpawnTimerMs = 0;
            trySpawnSnowTree();
        }
    }

    if (isCyberEnemyAllowed()) {
        cyberEnemySpawnTimerMs += deltaMs;
        if (cyberEnemySpawnTimerMs >= cyberEnemySpawnIntervalMs) {
            trySpawnNextCyberEnemy();
        }

        saucerSpawnTimerMs += deltaMs;
        if (saucerSpawnTimerMs >= saucerSpawnIntervalMs) {
            saucerSpawnTimerMs = 0;
            trySpawnSaucer();
        }
    }

    energyDrainTimerMs += deltaMs;
    while (energyDrainTimerMs >= energyDrainIntervalMs) {
        energyDrainTimerMs -= energyDrainIntervalMs;
        if (currentEnergy > 0) setEnergy(currentEnergy - energyDrainAmount);
    }

    if (currentEnergy <= 0) {
        healthDrainTimerMs += deltaMs;
        while (healthDrainTimerMs >= healthDrainIntervalMs && !isGameOver) {
            healthDrainTimerMs -= healthDrainIntervalMs;
            setHealth(currentHealth - healthDrainAmount);
        }
    } else {
        healthDrainTimerMs = 0;
    }

    if (!isActivePlay()) return;

    const speed = 5.5;
    distanceTraveledPx += speed;
    updateHudStatsUI();

    groundOffset -= speed;
    if (ground) ground.style.backgroundPosition = groundOffset + 'px bottom';

    updateBridgesAndGaps(speed);
    updateTortoises(speed);
    updateSharkrons(speed, deltaMs);
    updateKrampuses(speed);
    updateEverscreams(speed);
    updateYetis(speed);
    updateSantanks(speed, now);
    updateWalkers(speed, now);
    updateDrones(speed, deltaMs);
    updateSaucers(speed);
    updateSnowTrees(speed);
    updateShops(speed);
    updateCaveAndAreaCycle(speed, deltaMs);

    if (!isCaveActive() && cavePhase === 'idle' && !isAreaSpawnCutoffReached()) {
        spawnTimer++;
        if (spawnTimer >= nextSpawnInterval) {
            spawnTimer = 0;
            spawnBridgeWithGap();
        }
    }

    requestAnimationFrame(gameLoop);
}

syncDocumentBranding();
applyAreaVisuals(currentArea);
setGameplayUiVisibility(false);
positionDinoOffscreenLeft();
updateStatusBars();
updateHudStatsUI();
updateGroundClipPath();
ensureMainMenuBgmPlayback();
