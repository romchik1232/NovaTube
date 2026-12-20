const { app, BrowserWindow, WebContentsView, ipcMain, nativeTheme, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const TOOLBAR_H = 38;
const HOME = 'https://www.youtube.com/';
const ACCENT = '#ff0000';
const APP_ICON = path.join(__dirname, 'assets', 'icon.png');
const defaults = {
  bounds: { width: 1280, height: 800 }
};

let settings = { ...defaults };
let win, splash, view, cssKey = null, fullscreenVideo = false;
let mastheadOpen = false;
let sidebarWidth = 0;

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try { settings = { ...defaults, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch {}
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch {}
}

nativeTheme.themeSource = 'dark';

// ---------- CSS, который вставляется в YouTube ----------
function buildCSS() {
  let css = `
  html { background: #000 !important; }
  html[dark], [dark] {
    --yt-spec-base-background: transparent !important;
    --yt-spec-general-background-a: transparent !important;
    --yt-spec-general-background-b: transparent !important;
    --yt-spec-raised-background: rgba(28,0,0,.55) !important;
    --yt-spec-menu-background: #1a0707 !important;
    --yt-spec-call-to-action: ${ACCENT} !important;
  }

  /* все основные контейнеры прозрачные, чтобы был виден фон */
  body, ytd-app, ytd-app > #content, ytd-page-manager, #page-manager, ytd-browse, ytd-watch-flexy,
  ytd-search, ytd-two-column-browse-results-renderer, ytd-rich-grid-renderer,
  #columns, #primary, #secondary, #secondary-inner {
    background: transparent !important;
  }

  /* "матовое стекло" под шапкой и чипсами: убираем полностью */
  #frosted-glass, #frosted-glass.with-chipbar, #frosted-glass.ytd-app {
    display: none !important;
    background: transparent !important;
    backdrop-filter: none !important;
  }

  /* шапка: полностью прозрачная */
  #masthead-container, ytd-masthead, ytd-masthead #container {
    background: transparent !important;
    backdrop-filter: none !important;
  }
  ytd-masthead #background,
  ytd-masthead[dark] #background,
  ytd-masthead[scrolled] #background {
    background: transparent !important;
    background-color: transparent !important;
    backdrop-filter: none !important;
    box-shadow: none !important;
  }

  /* боковая панель: прозрачная, когда она закреплена */
  ytd-app[guide-persistent-and-visible] tp-yt-app-drawer #contentContainer,
  ytd-guide-renderer, ytd-guide-renderer #guide-inner-content, #guide-content,
  ytd-mini-guide-renderer {
    background: transparent !important;
  }
  /* а когда выезжает поверх страницы: тёмная, чтобы читалась */
  ytd-app:not([guide-persistent-and-visible]) tp-yt-app-drawer #contentContainer {
    background: rgba(8,0,0,.94) !important;
  }

  /* полосы с чипсами (All, Gaming, Related...) */
  ytd-feed-filter-chip-bar-renderer, #chips-wrapper {
    background: transparent !important;
    backdrop-filter: none !important;
  }

    /* убираем полосы с подсказками (All, Gaming, Related...) */
  ytd-feed-filter-chip-bar-renderer,
  yt-related-chip-cloud-renderer,
  #frosted-glass { display: none !important; }

  /* шапка с поиском выезжает сверху: кнопки сближены к центру, а фон плавно уходит в почти прозрачный к краям */
  :root, ytd-app { --ytd-masthead-height: 0px !important; }
  #masthead-container, ytd-masthead { height: 56px !important; }
  #masthead-container {
    z-index: 3000 !important;
    transform: translateY(calc(-100% + 8px)) !important;
    transition: transform .25s ease !important;
    background: transparent !important;
  }
  #masthead-container::before {
    content: '' !important;
    position: absolute !important;
    inset: 0 !important;
    z-index: -1 !important;
    pointer-events: none !important;
    opacity: 0 !important;
    transition: opacity .25s ease !important;
    background: linear-gradient(
      90deg,
      rgba(12, 2, 4, .06) 0%,
      rgba(12, 2, 4, .88) 22%,
      rgba(12, 2, 4, .90) 78%,
      rgba(12, 2, 4, .06) 100%
    ) !important;
    backdrop-filter: blur(18px) saturate(140%) !important;
    -webkit-mask-image: linear-gradient(90deg, rgba(0, 0, 0, .14) 0%, #000 22%, #000 78%, rgba(0, 0, 0, .14) 100%) !important;
    mask-image: linear-gradient(90deg, rgba(0, 0, 0, .14) 0%, #000 22%, #000 78%, rgba(0, 0, 0, .14) 100%) !important;
    border-bottom: 1px solid rgba(255, 25, 45, .24) !important;
    box-shadow: 0 10px 30px rgba(0, 0, 0, .48) !important;
  }
  html.nt-open #masthead-container {
    transform: translateY(0) !important;
  }
  html.nt-open #masthead-container::before {
    opacity: 1 !important;
  }
  ytd-masthead #container.ytd-masthead {
    max-width: 1040px !important;
    width: 100% !important;
    margin: 0 auto !important;
    padding: 0 24px !important;
    box-sizing: border-box !important;
  }

  /* свежий стеклянный поиск и выпадающие меню */
  .ytSearchboxComponentInputBox,
  ytd-searchbox #container.ytd-searchbox {
    background: rgba(255, 255, 255, .055) !important;
    border: 1px solid rgba(255, 255, 255, .11) !important;
    border-radius: 999px 0 0 999px !important;
    box-shadow: none !important;
    transition: border-color .2s ease, box-shadow .2s ease, background .2s ease !important;
  }
  .ytSearchboxComponentInputBox:focus-within,
  ytd-searchbox[has-focus] #container.ytd-searchbox {
    background: rgba(20, 4, 6, .85) !important;
    border-color: rgba(255, 30, 50, .55) !important;
    box-shadow: 0 0 0 1px rgba(255, 30, 50, .35), 0 0 18px rgba(255, 0, 30, .2) !important;
  }
  .ytSearchboxComponentSearchButton,
  #search-icon-legacy.ytd-searchbox {
    background: rgba(255, 255, 255, .08) !important;
    border: 1px solid rgba(255, 255, 255, .11) !important;
    border-radius: 0 999px 999px 0 !important;
  }
  .ytSearchboxComponentSuggestionsContainer,
  ytd-menu-popup-renderer,
  tp-yt-paper-listbox.yt-dropdown-menu,
  ytd-multi-page-menu-renderer,
  .ytp-popup.ytp-settings-menu {
    background: rgba(16, 3, 5, .92) !important;
    backdrop-filter: blur(22px) saturate(140%) !important;
    border: 1px solid rgba(255, 255, 255, .09) !important;
    border-radius: 16px !important;
    box-shadow: 0 16px 44px rgba(0, 0, 0, .65) !important;
  }

  /* боковая панель: аккуратные скруглённые пункты с красным акцентом */
  ytd-guide-entry-renderer,
  ytd-mini-guide-entry-renderer {
    border-radius: 12px !important;
    margin: 2px 6px !important;
  }
  ytd-guide-entry-renderer[active] #endpoint.yt-simple-endpoint,
  ytd-guide-entry-renderer #endpoint.yt-simple-endpoint:hover {
    background: rgba(255, 25, 45, .14) !important;
    border-radius: 12px !important;
  }

  /* карточки видео: свежая стеклянная подложка при наведении и аккуратные бейджи */
  ytd-rich-item-renderer {
    border-radius: 18px !important;
    transition: transform .26s cubic-bezier(.2,.8,.2,1), background .22s ease, box-shadow .22s ease !important;
  }
  ytd-rich-item-renderer:hover {
    background: rgba(255, 255, 255, .035) !important;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, .06) !important;
  }
  ytd-thumbnail-overlay-time-status-renderer,
  badge-shape.yt-badge-shape--thumbnail-badge {
    background: rgba(10, 2, 3, .76) !important;
    backdrop-filter: blur(8px) !important;
    border: 1px solid rgba(255, 255, 255, .1) !important;
    border-radius: 7px !important;
  }

  /* плеер и блок описания на странице видео */
  ytd-watch-flexy:not([fullscreen]) #movie_player,
  ytd-watch-flexy:not([fullscreen]) .html5-video-player {
    border-radius: 18px !important;
    overflow: hidden !important;
    box-shadow: 0 18px 54px rgba(0, 0, 0, .62), 0 0 0 1px rgba(255, 255, 255, .07) !important;
  }
  .ytp-play-progress {
    box-shadow: 0 0 10px rgba(255, 0, 30, .75) !important;
  }
  #description.ytd-watch-metadata,
  ytd-watch-metadata #description-inner {
    background: rgba(255, 255, 255, .045) !important;
    border: 1px solid rgba(255, 255, 255, .075) !important;
    border-radius: 16px !important;
  }
  .yt-spec-button-shape-next--tonal {
    background: rgba(255, 255, 255, .07) !important;
    border: 1px solid rgba(255, 255, 255, .07) !important;
  }
  .yt-spec-button-shape-next--tonal:hover {
    background: rgba(255, 25, 45, .18) !important;
    border-color: rgba(255, 40, 60, .32) !important;
  }

  /* страница канала (своего и любого): свежий стеклянный стиль */
  ytd-browse[page-subtype="channels"] #page-header-container,
  ytd-browse[page-subtype="channels"] #page-header,
  ytd-browse[page-subtype="channels"] ytd-tabbed-page-header,
  ytd-browse[page-subtype="channels"] yt-page-header-renderer,
  ytd-browse[page-subtype="channels"] #header.ytd-c4-tabbed-header-renderer,
  ytd-browse[page-subtype="channels"] #tabs-container,
  ytd-browse[page-subtype="channels"] #tabs-inner-container,
  ytd-browse[page-subtype="channels"] tp-yt-app-header-layout,
  ytd-browse[page-subtype="channels"] tp-yt-app-header {
    background: transparent !important;
  }
  ytd-browse[page-subtype="channels"] yt-image-banner-view-model,
  ytd-browse[page-subtype="channels"] #banner.ytd-c4-tabbed-header-renderer {
    border-radius: 20px !important;
    overflow: hidden !important;
    box-shadow: 0 14px 40px rgba(0, 0, 0, .55), 0 0 0 1px rgba(255, 255, 255, .08) !important;
  }
  ytd-browse[page-subtype="channels"] yt-decorated-avatar-view-model,
  ytd-browse[page-subtype="channels"] #avatar.ytd-c4-tabbed-header-renderer {
    border-radius: 50% !important;
    box-shadow: 0 0 0 2px rgba(255, 23, 46, .58), 0 10px 28px rgba(255, 0, 30, .28) !important;
  }
  ytd-browse[page-subtype="channels"] #tabs-container,
  ytd-browse[page-subtype="channels"] yt-tab-group-shape {
    background: rgba(14, 2, 4, .58) !important;
    backdrop-filter: blur(16px) saturate(135%) !important;
    border-bottom: 1px solid rgba(255, 25, 45, .18) !important;
    border-radius: 14px 14px 0 0 !important;
  }
  ytd-browse[page-subtype="channels"] yt-tab-shape,
  ytd-browse[page-subtype="channels"] tp-yt-paper-tab {
    border-radius: 10px !important;
    transition: background .18s ease, color .18s ease !important;
  }
  ytd-browse[page-subtype="channels"] yt-tab-shape:hover,
  ytd-browse[page-subtype="channels"] tp-yt-paper-tab:hover {
    background: rgba(255, 25, 45, .12) !important;
  }
  ytd-browse[page-subtype="channels"] .yt-tab-group-shape-wiz__slider,
  ytd-browse[page-subtype="channels"] .tab-slider,
  ytd-browse[page-subtype="channels"] #selectionBar {
    background: #ff172e !important;
    box-shadow: 0 0 12px rgba(255, 23, 46, .85) !important;
    height: 3px !important;
    border-radius: 3px !important;
  }
  ytd-browse[page-subtype="channels"] ytd-channel-video-player-renderer #player-container {
    border-radius: 16px !important;
    overflow: hidden !important;
    box-shadow: 0 12px 34px rgba(0, 0, 0, .55) !important;
  }
  ytd-browse[page-subtype="channels"] ytd-item-section-renderer {
    border-bottom-color: rgba(255, 255, 255, .07) !important;
  }


  /* реклама на страницах: прячем рекламные блоки без дыр в сетке */
  #masthead-ad,
  ytd-ad-slot-renderer,
  ad-slot-renderer,
  ytd-in-feed-ad-layout-renderer,
  ytd-display-ad-renderer,
  ytd-banner-promo-renderer,
  ytd-statement-banner-renderer,
  ytd-primetime-promo-renderer,
  ytd-promoted-sparkles-web-renderer,
  ytd-promoted-sparkles-text-search-renderer,
  ytd-promoted-video-renderer,
  ytd-compact-promoted-video-renderer,
  ytd-brand-video-singleton-renderer,
  ytd-brand-video-shelf-renderer,
  ytd-video-masthead-ad-v3-renderer,
  ytd-search-pyv-renderer,
  ytd-companion-slot-renderer,
  ytd-action-companion-ad-renderer,
  ytd-mealbar-promo-renderer,
  ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
  ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
  ytd-rich-item-renderer:has(ad-slot-renderer),
  ytd-rich-item-renderer:has(ytd-in-feed-ad-layout-renderer),
  ytd-rich-item-renderer:has(ytd-display-ad-renderer),
  ytd-rich-item-renderer:has(ytd-promoted-sparkles-web-renderer),
  ytd-rich-item-renderer:has(ytd-banner-promo-renderer),
  ytd-rich-item-renderer:has(ytd-primetime-promo-renderer),
  ytd-rich-item-renderer:has(ytd-brand-video-singleton-renderer),
  ytd-rich-item-renderer:has(ad-badge-view-model),
  ytd-rich-item-renderer:has(feed-ad-metadata-view-model),
  ytd-rich-section-renderer:has(ytd-statement-banner-renderer),
  ytd-rich-section-renderer:has(ytd-ad-slot-renderer),
  ytd-rich-section-renderer:has(ytd-banner-promo-renderer),
  ytd-rich-section-renderer:has(ytd-primetime-promo-renderer),
  ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer),
  ytd-rich-section-renderer:has(ytd-display-ad-renderer),
  ytd-item-section-renderer:has(> #contents > ytd-ad-slot-renderer:only-child),
  #player-ads,
  .ytp-ad-overlay-container,
  .ytp-ad-overlay-slot { display: none !important; }

  /* реклама в Shorts: сразу скрываем, пока автоскип пролистывает её */
  ytd-reel-video-renderer:has(ytd-ad-slot-renderer, ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ad-badge-view-model, yt-ad-badge-view-model) {
    opacity: 0 !important;
    pointer-events: none !important;
  }

  /* убираем YouTube Playables (игры) везде: на главной и в боковой панели */
  ytd-rich-section-renderer:has(a[href*="/playables"]),
  ytd-rich-section-renderer:has(ytd-mini-game-card-view-model),
  ytd-rich-section-renderer:has(mini-game-card-view-model),
  ytd-rich-item-renderer:has(a[href*="/playables"]),
  ytd-rich-item-renderer:has(ytd-mini-game-card-view-model),
  ytd-rich-item-renderer:has(mini-game-card-view-model),
  ytd-rich-shelf-renderer:has(a[href*="/playables"]),
  ytd-guide-entry-renderer:has(a[href*="/playables"]),
  ytd-mini-guide-entry-renderer:has(a[href*="/playables"]),
  ytd-mini-game-card-view-model,
  mini-game-card-view-model { display: none !important; }
  
  /* красные скруглённые скроллбары везде (кроме контейнера Shorts, чтобы не ломать скролл) */
  * { scrollbar-width: auto !important; scrollbar-color: auto !important; }
  ytd-shorts #shorts-container, #shorts-container.ytd-shorts { scrollbar-width: none !important; }
  *::-webkit-scrollbar { width: 12px !important; height: 12px !important; background: transparent !important; }
  *::-webkit-scrollbar-track { background: transparent !important; border-radius: 10px !important; }
  *::-webkit-scrollbar-corner { background: transparent !important; }
  *::-webkit-scrollbar-button { display: none !important; }
  *::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #ff2a2a, #b30000) !important;
    border: 3px solid transparent !important;
    background-clip: padding-box !important;
    border-radius: 10px !important;
    min-height: 40px !important;
  }
  *::-webkit-scrollbar-thumb:hover {
    background: linear-gradient(180deg, #ff5555, #e00000) !important;
    background-clip: padding-box !important;
  }
  .ytp-play-progress, .ytp-swatch-background-color, .ytp-scrubber-button { background: ${ACCENT} !important; }

  ytd-thumbnail, ytd-thumbnail a.yt-simple-endpoint { border-radius: 16px !important; }
  `;
  return css;
}

async function refreshCSS() {
  const wc = view.webContents;
  if (cssKey) { try { await wc.removeInsertedCSS(cssKey); } catch {} }
  cssKey = await wc.insertCSS(buildCSS());
}

// ---------- Разметка окна ----------
function isFlatWindow() {
  return fullscreenVideo || (win && !win.isDestroyed() && (win.isMaximized() || win.isFullScreen()));
}

function layout() {
  if (!win || !view || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  const flat = isFlatWindow();
  const top = fullscreenVideo ? 0 : TOOLBAR_H;
  const pad = flat ? 0 : 1;
  view.setBounds({
    x: pad,
    y: top,
    width: Math.max(0, w - pad * 2),
    height: Math.max(0, h - top - pad)
  });
  if (typeof view.setBorderRadius === 'function') {
    view.setBorderRadius(flat ? 0 : 13);
  }
  sendState();
}

function sendState() {
  try {
    if (!win || win.isDestroyed()) return;
    const nav = view.webContents.navigationHistory;
    win.webContents.send('state', {
      canBack: nav.canGoBack(),
      canForward: nav.canGoForward(),
      flat: isFlatWindow()
    });
  } catch (err) {
    console.error('[sendState]', err);
  }
}

// ---------- Сплэш ----------
function createSplash() {
  splash = new BrowserWindow({
    width: 460, height: 340,
    frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, hasShadow: false, skipTaskbar: true,
    icon: APP_ICON,
    webPreferences: { contextIsolation: true }
  });
  splash.loadFile(path.join(__dirname, 'splash.html'));
}

// ---------- Основное окно ----------
function createMain() {
  win = new BrowserWindow({
    width: settings.bounds.width,
    height: settings.bounds.height,
    minWidth: 900, minHeight: 560,
    show: false, frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    roundedCorners: true,
    icon: APP_ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  win.loadFile(path.join(__dirname, 'ui', 'toolbar.html'));

  view = new WebContentsView({
    webPreferences: {
      partition: 'persist:youtube',
      preload: path.join(__dirname, 'view-preload.js'),
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.contentView.addChildView(view);
  const wc = view.webContents;

  // ---- Вход в аккаунт Google ----
  const ses = wc.session;
  const CHROME_UA = ses.getUserAgent()
    .replace(/\sElectron\/\S+/, '')
    .replace(/\snovatube\/\S+/i, '');
  const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

  ses.setUserAgent(CHROME_UA);

  ses.webRequest.onBeforeSendHeaders(
    { urls: ['https://accounts.google.com/*', 'https://accounts.youtube.com/*'] },
    (details, callback) => {
      const h = details.requestHeaders;
      h['User-Agent'] = FIREFOX_UA;
      for (const k of Object.keys(h)) {
        if (k.toLowerCase().startsWith('sec-ch-ua')) delete h[k];
      }
      callback({ requestHeaders: h });
    }
  );

    // Снимаем CSP YouTube, иначе он блокирует подключение скрипта Google Translate
  ses.webRequest.onHeadersReceived(
    { urls: ['https://www.youtube.com/*', 'https://m.youtube.com/*'] },
    (details, callback) => {
      const h = { ...details.responseHeaders };
      for (const k of Object.keys(h)) {
        const key = k.toLowerCase();
        if (key === 'content-security-policy' || key === 'content-security-policy-report-only') delete h[k];
      }
      callback({ responseHeaders: h });
    }
  );

  const injectSrc = fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8');
  wc.on('dom-ready', () => {
    cssKey = null;
    mastheadOpen = false;
    refreshCSS();
    wc.executeJavaScript(injectSrc).catch(err => console.error('[inject]', err));
  });

  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/((www|m)\.youtube\.com|accounts\.google\.com)/.test(url)) wc.loadURL(url);
    else shell.openExternal(url);
    return { action: 'deny' };
  });

  // F12 открывает консоль разработчика (для отладки)
  wc.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') wc.openDevTools({ mode: 'detach' });
  });

  wc.on('did-navigate', sendState);
  wc.on('did-navigate-in-page', sendState);
  win.webContents.on('did-finish-load', sendState);

  // Полноэкранное видео
  wc.on('enter-html-full-screen', () => { fullscreenVideo = true; win.setFullScreen(true); layout(); });
  wc.on('leave-html-full-screen', () => { fullscreenVideo = false; win.setFullScreen(false); layout(); });

  ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']
    .forEach(ev => win.on(ev, layout));
  layout();

  win.on('close', () => {
    settings.bounds = win.getNormalBounds();
    saveSettings();
  });

  wc.loadURL(HOME);

  return new Promise(resolve => {
    wc.once('did-finish-load', resolve);
    setTimeout(resolve, 8000); // запасной таймер
  });
}

// ---------- Нативный доверенный клик (для кнопки Skip в рекламе) ----------
ipcMain.on('native-click', (e, x, y) => {
  if (!view || e.sender !== view.webContents) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const wc = view.webContents;
  try {
    wc.sendInputEvent({ type: 'mouseMove', x, y });
    wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  } catch {}
});

ipcMain.on('sidebar-width', (e, w) => {
  if (!view || e.sender !== view.webContents) return;
  if (Number.isFinite(w) && w >= 0) sidebarWidth = w;
});

// ---------- Команды из панели ----------
ipcMain.on('cmd', (e, name) => {
  try {
    const wc = view.webContents;
    switch (name) {
      case 'back': wc.navigationHistory.goBack(); break;
      case 'forward': wc.navigationHistory.goForward(); break;
      case 'reload': wc.reloadIgnoringCache(); break;
      case 'home': wc.loadURL(HOME); break;
      case 'pip':
        wc.executeJavaScript(`(async()=>{
          const v=document.querySelector('video'); if(!v) return;
          if(document.pictureInPictureElement) await document.exitPictureInPicture();
          else await v.requestPictureInPicture();
        })()`, true).catch(() => {});
        break;
      case 'translate': wc.executeJavaScript('window.__ntTranslateToggle && window.__ntTranslateToggle()').catch(() => {}); break;
      case 'fireworks': wc.executeJavaScript('window.__ntFireworks && window.__ntFireworks()').catch(() => {}); break;
      case 'devtools': win.webContents.openDevTools({ mode: 'detach' }); break;
      case 'min': win.minimize(); break;
      case 'max': win.isMaximized() ? win.unmaximize() : win.maximize(); break;
      case 'close': win.close(); break;
    }
  } catch (err) {
    console.error('[cmd]', name, err);
  }
  saveSettings();
  sendState();
});

// ---------- Выезжающая шапка: слежение за курсором ----------
function setMasthead(open) {
  if (open === mastheadOpen) return;
  mastheadOpen = open;
  const js = open
    ? `document.documentElement.classList.add('nt-open')`
    : `(() => {
        document.documentElement.classList.remove('nt-open');
        const mh = document.getElementById('masthead-container');
        if (mh && document.activeElement && mh.contains(document.activeElement)) {
          try { document.activeElement.blur(); } catch {}
        }
      })()`;
  view.webContents.executeJavaScript(js).catch(() => {});
}

function pollCursor() {
  if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized() || fullscreenVideo) {
    return setMasthead(false);
  }
  const p = screen.getCursorScreenPoint();
  const b = win.getContentBounds();
  const dx = p.x - b.x;
  const dy = p.y - b.y;
  const inX = dx >= 0 && dx <= b.width;
  const ZONE = TOOLBAR_H + 56;   // рамка NovaTube + зона шапки YouTube
  const LEFT_SKIP = sidebarWidth; // динамическая ширина открытой левой панели YouTube
  const RIGHT_SKIP = 0;

  if (mastheadOpen) {
    // уже выехала: закрываем, как только курсор ушёл из верхней зоны
    if (!inX || dy < 0 || dy > ZONE + 8) setMasthead(false);
  } else if (inX && dy >= 0 && dy <= ZONE && dx >= LEFT_SKIP && dx <= b.width - RIGHT_SKIP) {
    setMasthead(true);
  }
}
// ---------- Мониторинг нагрузки ПК (CPU) для адаптивного режима ----------
let prevCpu = null;
function sampleCpu() {
  const cpus = os.cpus();
  let idle = 0, total = 0;
  for (const c of cpus) {
    idle += c.times.idle;
    total += c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq;
  }
  if (!prevCpu) { prevCpu = { idle, total }; return 0; }
  const dIdle = idle - prevCpu.idle;
  const dTotal = total - prevCpu.total;
  prevCpu = { idle, total };
  if (dTotal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - dIdle / dTotal) * 100)));
}

function startSysMonitor() {
  sampleCpu();
  setInterval(() => {
    if (!view || !win || win.isDestroyed() || win.isMinimized()) return;
    const cpu = sampleCpu();
    view.webContents.executeJavaScript(`window.__ntOnCpu && window.__ntOnCpu(${cpu})`).catch(() => {});
  }, 2500);
}

// ---------- Запуск ----------
if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(async () => {
  loadSettings();
  createSplash();
  const mainReady = createMain();
  const minSplash = new Promise(r => setTimeout(r, 1700));
  await Promise.all([mainReady, minSplash]);
  win.show();
  setInterval(pollCursor, 80);
  startSysMonitor();
  layout();
    if (splash && !splash.isDestroyed()) {
    splash.webContents.executeJavaScript("document.body.classList.add('out')").catch(() => {});
    setTimeout(() => { if (splash && !splash.isDestroyed()) splash.close(); }, 280);
  }
});

app.on('window-all-closed', () => app.quit());