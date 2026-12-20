(() => {
  if (window.__nt) return;
  window.__nt = true;

  const video = () => document.querySelector('video.html5-main-video') || document.querySelector('video');

  // ---------- Всплывающая подсказка ----------
  function toast(text) {
    let el = document.getElementById('nt-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'nt-toast';
      Object.assign(el.style, {
        position: 'fixed', left: '50%', top: '76px', transform: 'translateX(-50%)',
        padding: '10px 20px', background: 'rgba(18,3,5,.88)', backdropFilter: 'blur(16px)',
        color: '#fff', borderRadius: '999px', font: '600 13.5px "Segoe UI Variable", system-ui', zIndex: 99999,
        transition: 'opacity .25s ease', opacity: 0, pointerEvents: 'none',
        border: '1px solid rgba(255,30,50,.38)', boxShadow: '0 10px 30px rgba(0,0,0,.55)'
      });
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = 1;
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.style.opacity = 0), 1200);
  }

  // ---------- Аудио: анализ звука + усиление громкости ----------
  let actx, master, analyser, freq;
  let boost = 1;
  const attached = new WeakSet();

  function ensureAudio() {
    if (actx) return;
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain();
    analyser = actx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.7;
    freq = new Uint8Array(analyser.frequencyBinCount);
    master.connect(actx.destination);
    master.connect(analyser);
  }

  function resume() {
    if (actx && actx.state !== 'running') actx.resume().catch(() => {});
  }

  function attach(v) {
    if (!v || attached.has(v)) return;
    attached.add(v);
    try {
      ensureAudio();
      actx.createMediaElementSource(v).connect(master);
      resume();
    } catch (e) {}
  }

  document.addEventListener('play', e => { if (e.target.tagName === 'VIDEO') attach(e.target); }, true);
  document.addEventListener('click', resume, true);
  document.addEventListener('keydown', resume, true);
  setInterval(() => attach(video()), 1500);

  function setBoost(level) {
    attach(video());
    ensureAudio();
    boost = Math.min(3, Math.max(1, level));
    master.gain.value = boost;
    toast('Громкость x' + boost.toFixed(1));
  }

  // ---------- Горячие клавиши ----------
  let lastRate = 1;
  window.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const v = video();
    if (!v) return;

    if (e.key === ']') { lastRate = Math.min(4, v.playbackRate + 0.25); v.playbackRate = lastRate; toast('Скорость x' + lastRate.toFixed(2)); }
    else if (e.key === '[') { lastRate = Math.max(0.25, v.playbackRate - 0.25); v.playbackRate = lastRate; toast('Скорость x' + lastRate.toFixed(2)); }
    else if (e.key === '\\') { lastRate = 1; v.playbackRate = 1; toast('Скорость x1'); }
    else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); setBoost(boost + 0.5); }
    else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); setBoost(boost - 0.5); }
  }, true);

  document.addEventListener('loadeddata', e => {
    if (e.target.tagName === 'VIDEO' && lastRate !== 1) e.target.playbackRate = lastRate;
  }, true);

  // ---------- Умный автоскип рекламы (перемотка + мьют + нативный клик + Shorts) ----------
  const SKIP_SEL = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-skip-ad-button__text',
    '.ytp-ad-skip-button-container button',
    '.ytp-ad-skip-button-slot button',
    '[id^="skip-button"] button',
    '[class*="skip-ad-button"]',
    '[class*="ad-skip-button"]',
    '.videoAdUiSkipButton',
    '.ytp-ad-overlay-close-button'
  ].join(', ');

  const AD_UI_SEL = '.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-preview-container, .ytp-ad-simple-ad-badge, .ytp-ad-text, .ytp-ad-action-interstitial';

  let inAd = false;
  let wasMuted = false;
  let lastNativeClick = 0;
  let adEndedAt = 0;
  let userPausedAt = 0;

  // Запоминаем, если пользователь сам нажал паузу вне рекламы (чтобы не мешать ему)
  window.addEventListener('keydown', e => {
    if (!inAd && (e.key === ' ' || e.key === 'k' || e.key === 'K')) userPausedAt = Date.now();
  }, true);
  document.addEventListener('pointerdown', e => {
    if (!inAd && e.isTrusted && e.target && e.target.closest && e.target.closest('#movie_player')) {
      userPausedAt = Date.now();
    }
  }, true);

  function clickSkip(btn) {
    if (!btn) return;
    const target = btn.closest('button') || btn;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) return;
    const st = getComputedStyle(target);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.1) return;

    const opts = { bubbles: true, cancelable: true, view: window };
    try {
      target.dispatchEvent(new PointerEvent('pointerdown', opts));
      target.dispatchEvent(new MouseEvent('mousedown', opts));
      target.dispatchEvent(new PointerEvent('pointerup', opts));
      target.dispatchEvent(new MouseEvent('mouseup', opts));
      target.dispatchEvent(new MouseEvent('click', opts));
      target.click();
    } catch (e) {}

    // Нативный доверенный клик (isTrusted: true) через Electron для конечной заставки "Skip >|" и кнопки Play
    const now = Date.now();
    if (window.__ntNative && now - lastNativeClick > 320) {
      lastNativeClick = now;
      window.__ntNative.click(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }

  function autoClickPlayIfStalled(player, v) {
    // Если появилась большая кнопка Play YouTube (например, вторая реклама зависла на паузе) — жмём её автоматически
    const bigPlay = document.querySelector('.ytp-large-play-button, button.ytp-large-play-button');
    if (bigPlay) {
      const r = bigPlay.getBoundingClientRect();
      const st = getComputedStyle(bigPlay);
      if (r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && parseFloat(st.opacity) > 0.1) {
        clickSkip(bigPlay);
      }
    }
    if (player && typeof player.playVideo === 'function') {
      try { player.playVideo(); } catch (e) {}
    }
    if (v && v.paused) v.play().catch(() => {});
  }

  let lastShortsSkip = 0;
  function goShorts(dir) {
    const sel = dir > 0
      ? '#navigation-button-down button, ytd-shorts button[aria-label*="Next"], ytd-shorts button[aria-label*="Следующее"]'
      : '#navigation-button-up button, ytd-shorts button[aria-label*="Previous"], ytd-shorts button[aria-label*="Предыдущее"]';
    const btn = document.querySelector(sel);
    if (btn && !btn.disabled) {
      btn.click();
      return true;
    }
    const sc = document.getElementById('shorts-container') || document.querySelector('ytd-shorts #shorts-container');
    if (sc) {
      sc.scrollBy({ top: dir * (sc.clientHeight || window.innerHeight), behavior: 'smooth' });
      return true;
    }
    return false;
  }

  // Надёжное пролистывание Shorts колёсиком мыши и стрелками на Windows (не даём scroll-snap отпружинивать обратно)
  let lastShortsWheel = 0;
  window.addEventListener('wheel', e => {
    if (!/^\/shorts(\/|$)/.test(location.pathname)) return;
    if (Math.abs(e.deltaY) < 15) return;
    const t = e.target;
    if (t && t.closest && t.closest('ytd-engagement-panel-section-list-renderer, #anchored-panel, #panels, #comments, #nt-tr-panel, tp-yt-app-drawer, #guide-content, ytd-menu-popup-renderer, tp-yt-paper-dialog')) {
      return; // внутри комментариев, меню или боковой панели — обычный скролл
    }
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    if (now - lastShortsWheel < 320) return;
    lastShortsWheel = now;
    goShorts(e.deltaY > 0 ? 1 : -1);
  }, { capture: true, passive: false });

  function handleShortsAds() {
    if (!/^\/shorts(\/|$)/.test(location.pathname)) return;
    const active = document.querySelector('ytd-reel-video-renderer[is-active]');
    if (!active) return;
    const isAd = Boolean(active.querySelector(
      'ytd-ad-slot-renderer, ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ad-badge-view-model, yt-ad-badge-view-model, #ad-badge, .ytp-ad-badge, [is-ad]'
    ));
    if (!isAd) return;

    active.style.setProperty('opacity', '0', 'important');
    active.style.setProperty('pointer-events', 'none', 'important');
    const sv = active.querySelector('video');
    if (sv) { sv.muted = true; try { sv.pause(); } catch (e) {} }

    const now = Date.now();
    if (now - lastShortsSkip < 320) return;
    lastShortsSkip = now;
    goShorts(1);
  }

  function handleAds() {
    handleShortsAds();
    if (/^\/shorts(\/|$)/.test(location.pathname)) return;

    const player = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
    const v = video();
    const adShowing = Boolean(
      (player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))) ||
      document.querySelector(AD_UI_SEL)
    );

    // Кликаем все видимые кнопки пропуска и закрытия баннеров в плеере
    document.querySelectorAll(SKIP_SEL).forEach(clickSkip);

    if (adShowing && v) {
      if (!inAd) {
        inAd = true;
        wasMuted = v.muted;
      }
      v.muted = true;
      if (isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.1) {
        try { v.currentTime = v.duration; } catch (e) {}
      }
      try { v.playbackRate = 16; } catch (e) {}
      if (v.paused || (player && (player.classList.contains('paused-mode') || player.classList.contains('unstarted-mode')))) {
        autoClickPlayIfStalled(player, v);
      }
    } else if (inAd && v) {
      inAd = false;
      adEndedAt = Date.now();
      v.muted = wasMuted;
      try { v.playbackRate = lastRate; } catch (e) {}
      if (v.paused) autoClickPlayIfStalled(player, v);
    } else if (v && Date.now() - adEndedAt < 4500 && Date.now() - userPausedAt > 4500) {
      // В течение 4.5 сек после скипа рекламы: если вторая реклама или основное видео зависло на кнопке Play — жмём её
      if (v.paused || (player && (player.classList.contains('unstarted-mode') || player.classList.contains('paused-mode')))) {
        autoClickPlayIfStalled(player, v);
      }
    } else if (location.pathname.startsWith('/watch') && Date.now() - userPausedAt > 2000) {
      // Если YouTube в любой момент показал центральную большую кнопку Play (не после паузы пользователя) — нажимаем её сама
      const bigPlay = document.querySelector('.ytp-large-play-button, button.ytp-large-play-button');
      if (bigPlay) {
        const r = bigPlay.getBoundingClientRect();
        const st = getComputedStyle(bigPlay);
        if (r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && parseFloat(st.opacity) > 0.1) {
          autoClickPlayIfStalled(player, v);
        }
      }
    }
  }

  // ---------- Убираем дыры от скрытых рекламных карточек и перестраиваем сетку ----------
  const AD_CARD_INNER = 'ytd-ad-slot-renderer, ad-slot-renderer, yt-ad-slot-view-model, ad-avatar-lockup-view-model, ytd-in-feed-ad-layout-renderer, ytd-display-ad-renderer, ytd-promoted-sparkles-web-renderer, ytd-banner-promo-renderer, ytd-primetime-promo-renderer, ytd-brand-video-singleton-renderer, ad-badge-view-model, feed-ad-metadata-view-model, ytd-mini-game-card-view-model, mini-game-card-view-model, a[href*="/playables"], [is-ad]';

  function isVisible(el) {
    if (!el || el.style.display === 'none' || el.hidden || el.dataset.ntAd === '1') return false;
    return getComputedStyle(el).display !== 'none';
  }

  function cleanAdCards() {
    // 1. Прячем сами рекламные карточки и любые пустые оболочки (у которых #content схлопнулся)
    document.querySelectorAll('ytd-rich-item-renderer').forEach(card => {
      if (card.dataset.ntAd === '1') return;
      const content = card.querySelector(':scope > #content');
      const collapsed = content && content.children.length > 0 && content.getBoundingClientRect().height < 10;
      if (card.querySelector(AD_CARD_INNER) || collapsed) {
        card.style.setProperty('display', 'none', 'important');
        card.dataset.ntAd = '1';
      }
    });

    // 2. Прячем пустые секции (баннеры между рядами)
    document.querySelectorAll('ytd-rich-section-renderer').forEach(sec => {
      if (sec.dataset.ntAd === '1') return;
      const content = sec.querySelector(':scope > #content');
      const collapsed = content && content.children.length > 0 && content.getBoundingClientRect().height < 10;
      if (sec.querySelector(AD_CARD_INNER) || collapsed) {
        sec.style.setProperty('display', 'none', 'important');
        sec.dataset.ntAd = '1';
      }
    });

    // 3. Перестраиваем все видимые сетки (плоскую и строчную) — насильно дотягиваем видео из следующих секций, чтобы не было ни одной дыры
    document.querySelectorAll('ytd-rich-grid-renderer #contents.ytd-rich-grid-renderer').forEach(grid => {
      const browse = grid.closest('ytd-browse');
      if (browse && browse.hidden) return;

      const children = Array.from(grid.children);
      const rows = children.filter(el => el.tagName === 'YTD-RICH-GRID-ROW');

      // Надёжно определяем число колонок в ряду
      const firstVisCard = grid.querySelector('ytd-rich-item-renderer:not([data-nt-ad="1"])');
      let perRow = parseInt(getComputedStyle(grid).getPropertyValue('--ytd-rich-grid-items-per-row'), 10) || 0;
      if (perRow < 2 && firstVisCard) {
        perRow = parseInt(firstVisCard.getAttribute('items-per-row'), 10) || 0;
      }
      if (perRow < 2 && firstVisCard) {
        const cw = firstVisCard.getBoundingClientRect().width;
        if (cw > 120) perRow = Math.max(2, Math.round(grid.clientWidth / cw));
      }

      // Случай А: плоская сетка (карточки лежат прямо в #contents)
      if (rows.length === 0) {
        if (perRow < 2) return;

        // Разбиваем #contents на секции видео, разделённые полками (например, Shorts)
        const segments = [{ items: [], sep: null }];
        for (const ch of children) {
          if (ch.tagName === 'YTD-RICH-ITEM-RENDERER') {
            if (isVisible(ch)) segments[segments.length - 1].items.push(ch);
          } else if (ch.tagName !== 'YTD-CONTINUATION-ITEM-RENDERER' && isVisible(ch)) {
            segments[segments.length - 1].sep = ch;
            segments.push({ items: [], sep: null });
          }
        }

        // Если в секции перед полкой не хватает карточек до полного ряда — насильно перетягиваем видео из следующей секции
        for (let i = 0; i < segments.length - 1; i++) {
          const seg = segments[i];
          if (!seg.sep || seg.items.length === 0) continue;
          const rem = seg.items.length % perRow;
          if (rem === 0) continue;
          let need = perRow - rem;
          for (let j = i + 1; j < segments.length && need > 0; j++) {
            while (segments[j].items.length > 0 && need > 0) {
              const donor = segments[j].items.shift();
              grid.insertBefore(donor, seg.sep);
              seg.items.push(donor);
              need--;
            }
          }
        }

        // Пересчитываем is-in-first-column после перестановки
        let col = 0;
        for (const ch of Array.from(grid.children)) {
          if (ch.tagName === 'YTD-RICH-ITEM-RENDERER') {
            if (!isVisible(ch)) {
              ch.removeAttribute('is-in-first-column');
              continue;
            }
            if (col % perRow === 0) ch.setAttribute('is-in-first-column', '');
            else ch.removeAttribute('is-in-first-column');
            col++;
          } else if (isVisible(ch)) {
            col = 0;
          }
        }
        return;
      }

      // Случай Б: строчная сетка (ytd-rich-grid-row) — подтягиваем видимые карточки из следующих рядов (включая через полки)
      const targetPerRow = perRow || Math.max(...rows.slice(0, 4).map(r => r.querySelectorAll(':scope > #contents > ytd-rich-item-renderer').length));
      if (!targetPerRow || targetPerRow < 2) return;

      const visibleInRow = row => Array.from(row.querySelectorAll(':scope > #contents > ytd-rich-item-renderer')).filter(isVisible);

      for (let i = 0; i < rows.length - 1; i++) {
        const box = rows[i].querySelector(':scope > #contents');
        if (!box) continue;
        let cur = visibleInRow(rows[i]);
        if (cur.length >= targetPerRow) continue;

        for (let j = i + 1; j < rows.length && cur.length < targetPerRow; j++) {
          const nextItems = visibleInRow(rows[j]);
          while (nextItems.length && cur.length < targetPerRow) {
            const item = nextItems.shift();
            box.appendChild(item);
            cur.push(item);
          }
        }
      }

      // Прячем опустевшие ряды и чистим is-in-first-column
      for (const r of rows) {
        const vis = visibleInRow(r);
        r.style.display = vis.length === 0 ? 'none' : '';
        vis.forEach((it, idx) => {
          if (idx === 0) it.setAttribute('is-in-first-column', '');
          else it.removeAttribute('is-in-first-column');
        });
      }
    });
  }

  let adTimer = null;
  const scheduleAdCheck = () => {
    if (adTimer) return;
    adTimer = setTimeout(() => {
      adTimer = null;
      handleAds();
      cleanAdCards();
    }, 60);
  };

  new MutationObserver(scheduleAdCheck).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'is-active']
  });
  setInterval(handleAds, 150);
  setInterval(cleanAdCards, 600);

    // ---------- Автоперевод страницы (Google Translate, как в браузере) ----------
  // ---------- Перевод страницы (Google Translate) по кнопке в панели ----------
  const TR_LANGS = {
    ru: 'русский', en: 'английский', uk: 'украинский', be: 'белорусский', de: 'немецкий',
    fr: 'французский', es: 'испанский', it: 'итальянский', pt: 'португальский', pl: 'польский',
    tr: 'турецкий', ja: 'японский', ko: 'корейский', 'zh-CN': 'китайский', ar: 'арабский'
  };
  const trGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
  const trSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let trOn = trGet('nt_tr_on', '0') === '1';
  let trLang = trGet('nt_tr_lang', 'ru');
  if (!TR_LANGS[trLang]) trLang = 'ru';
  let trLoaded = false;
  let trView = 'main';

  const trCss = document.createElement('style');
  trCss.textContent = `
    iframe[class*="VIpgJd-ZVi9od"], body > .skiptranslate, #goog-gt-tt,
    [class*="VIpgJd-ZVi9od-aZ2wEe"] { display: none !important; }
    body { top: 0 !important; }
    #nt-tr-panel .nt-row { display:flex; justify-content:space-between; align-items:center; padding:10px 8px; border-radius:10px; cursor:pointer; }
    #nt-tr-panel .nt-row:hover { background: rgba(255,255,255,.08); }
    #nt-tr-panel .nt-row.sel { color:#ff4d4d; }
    #nt-tr-panel .nt-btn { width:100%; margin-top:10px; padding:11px; border:none; border-radius:999px; background:#ff0000; color:#fff; font-weight:600; font-size:14px; font-family:inherit; cursor:pointer; }
    #nt-tr-panel .nt-btn:hover { filter: brightness(1.15); }
  `;
  document.documentElement.appendChild(trCss);

  const trCookie = lang => {
    const v = lang ? '/auto/' + lang : '';
    const exp = lang ? '' : '; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'googtrans=' + v + '; path=/' + exp;
    document.cookie = 'googtrans=' + v + '; path=/; domain=.youtube.com' + exp;
  };

  function trLoad() {
    if (trLoaded) return;
    trLoaded = true;
    const box = document.createElement('div');
    box.id = 'google_translate_element';
    box.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.documentElement.appendChild(box);
    window.ntTranslateInit = () => {
      new google.translate.TranslateElement(
        { pageLanguage: 'auto', includedLanguages: Object.keys(TR_LANGS).join(','), autoDisplay: false },
        'google_translate_element'
      );
      trApply();
    };
    const s = document.createElement('script');
    s.src = 'https://translate.google.com/translate_a/element.js?cb=ntTranslateInit';
    document.head.appendChild(s);
  }

  function trApply() {
    let tries = 0;
    const t = setInterval(() => {
      const sel = document.querySelector('select.goog-te-combo');
      if (sel) { clearInterval(t); sel.value = trLang; sel.dispatchEvent(new Event('change')); }
      else if (++tries > 40) clearInterval(t);
    }, 300);
  }

  function trEnable() {
    trOn = true; trSet('nt_tr_on', '1');
    trCookie(trLang);
    if (trLoaded) trApply(); else trLoad();
  }
  function trDisable() {
    trOn = false; trSet('nt_tr_on', '0');
    trCookie('');
    location.reload();
  }
  function trSetLang(code) {
    trLang = code; trSet('nt_tr_lang', code);
    trEnable();
  }

  // ----- окошко перевода -----
  const mk = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  const panel = document.createElement('div');
  panel.id = 'nt-tr-panel';
  panel.style.cssText = 'position:fixed;top:12px;right:16px;width:320px;z-index:2147483647;display:none;padding:16px 18px;border-radius:18px;background:rgba(18,3,5,.9);backdrop-filter:blur(22px) saturate(140%);color:#f3e7e7;border:1px solid rgba(255,35,55,.22);box-shadow:0 16px 48px rgba(0,0,0,.68);font:500 14px "Segoe UI Variable","Segoe UI",system-ui,sans-serif;';
  document.documentElement.appendChild(panel);

  const trClose = () => { panel.style.display = 'none'; };

  function trRender() {
    panel.textContent = '';

    if (trView === 'langs') {
      const back = mk('div', 'nt-row', '‹  Назад');
      back.onclick = () => { trView = 'main'; trRender(); };
      panel.appendChild(back);
      const list = mk('div');
      list.style.cssText = 'max-height:260px;overflow-y:auto;margin-top:4px;';
      for (const code in TR_LANGS) {
        const row = mk('div', 'nt-row' + (code === trLang ? ' sel' : ''), TR_LANGS[code]);
        row.onclick = () => { trSetLang(code); trClose(); };
        list.appendChild(row);
      }
      panel.appendChild(list);
      return;
    }

    const head = mk('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.1);';
    const src = mk('span', '', 'Автоматически определённый язык');
    src.style.cssText = 'color:#c9b3b3;font-size:13px;';
    const pill = mk('span', '', TR_LANGS[trLang]);
    pill.style.cssText = 'padding:6px 14px;border-radius:999px;border:2px solid #ff0000;font-weight:600;';
    head.append(src, pill);
    panel.appendChild(head);

    const pick = mk('div', 'nt-row');
    pick.style.marginTop = '6px';
    pick.append(mk('span', '', 'Выбрать язык перевода'), mk('span', '', '›'));
    pick.onclick = () => { trView = 'langs'; trRender(); };
    panel.appendChild(pick);

    const btn = mk('button', 'nt-btn', trOn ? 'Показать оригинал' : 'Перевести на ' + TR_LANGS[trLang]);
    btn.onclick = () => { trClose(); if (trOn) trDisable(); else trEnable(); };
    panel.appendChild(btn);

    const foot = mk('div', '', 'Google Translate');
    foot.style.cssText = 'margin-top:12px;font-size:12px;color:#8f7b7b;';
    panel.appendChild(foot);
  }

  window.__ntTranslateToggle = () => {
    const open = panel.style.display === 'none';
    if (open) { trView = 'main'; trRender(); }
    panel.style.display = open ? 'block' : 'none';
  };
  document.addEventListener('mousedown', e => {
    if (panel.style.display !== 'none' && !panel.contains(e.target)) trClose();
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') trClose(); }, true);

  // если перевод был включён раньше, включаем сразу при запуске
  if (trOn) { trCookie(trLang); trLoad(); }

  // ---------- Плавные синхронизированные анимации переходов и вкладок канала ----------
  const animCss = document.createElement('style');
  animCss.textContent = `
    @keyframes nt-page-in {
      from { opacity: 0; transform: translateY(20px) scale(.988); filter: blur(6px); }
      to   { opacity: 1; transform: none; filter: blur(0); }
    }
    @keyframes nt-tab-in {
      from { opacity: 0; transform: translateY(14px) scale(.992); filter: blur(4px); }
      to   { opacity: 1; transform: none; filter: blur(0); }
    }
    @keyframes nt-rise {
      from { opacity: 0; transform: translateY(22px) scale(.975); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes nt-fade { from { opacity: 0; } to { opacity: 1; } }

    /* верхняя неоновая полоска прогресса при переходе */
    #nt-nav-bar {
      position: fixed; top: 0; left: 0; height: 2.5px; width: 0%;
      z-index: 99998; pointer-events: none; opacity: 0;
      background: linear-gradient(90deg, #b80014, #ff172e, #ff5e6c);
      box-shadow: 0 0 12px rgba(255, 23, 46, .9);
      transition: width .32s cubic-bezier(.2,.8,.2,1), opacity .22s ease;
    }

    /* переход между разными страницами: мягкое растворение и плавный выезд вовремя */
    html.nt-leave ytd-page-manager {
      opacity: .3 !important;
      transform: translateY(-10px) scale(.988) !important;
      filter: blur(6px) !important;
      transition: transform .16s cubic-bezier(.4,0,.2,1), opacity .16s ease, filter .16s ease !important;
      will-change: transform, opacity, filter;
    }
    html.nt-enter ytd-page-manager {
      animation: nt-page-in .38s cubic-bezier(.16,1,.3,1) both;
      will-change: transform, opacity, filter;
    }

    /* переключение вкладок внутри канала: шапка канала на месте, анимируется ТОЛЬКО контент вкладки */
    html.nt-tab-leave ytd-browse[page-subtype="channels"]:not([hidden]) #primary.ytd-two-column-browse-results-renderer {
      opacity: .25 !important;
      transform: translateY(8px) scale(.992) !important;
      filter: blur(4px) !important;
      transition: transform .15s cubic-bezier(.4,0,.2,1), opacity .15s ease, filter .15s ease !important;
      will-change: transform, opacity, filter;
    }
    html.nt-tab-enter ytd-browse[page-subtype="channels"]:not([hidden]) #primary.ytd-two-column-browse-results-renderer {
      animation: nt-tab-in .32s cubic-bezier(.16,1,.3,1) both;
      will-change: transform, opacity, filter;
    }

    /* карточки видео: плавное появление и подъём при наведении */
    ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer {
      transition: transform .26s cubic-bezier(.2,.8,.2,1) !important;
      animation: nt-rise .42s cubic-bezier(.2,.8,.2,1) backwards;
    }
    ytd-rich-item-renderer:nth-child(3n+2) { animation-delay: .04s; }
    ytd-rich-item-renderer:nth-child(3n)   { animation-delay: .08s; }
    ytd-rich-item-renderer:hover, ytd-video-renderer:hover,
    ytd-compact-video-renderer:hover, ytd-grid-video-renderer:hover {
      transform: translateY(-6px) !important;
    }
    ytd-rich-item-renderer:active, ytd-video-renderer:active,
    ytd-compact-video-renderer:active, ytd-grid-video-renderer:active {
      transform: translateY(-2px) scale(.985) !important;
      transition-duration: .1s !important;
    }

    /* превью: лёгкий зум и красное свечение */
    ytd-thumbnail { overflow: hidden; transition: box-shadow .3s ease; }
    ytd-thumbnail img { transition: transform .42s cubic-bezier(.2,.8,.2,1); }
    ytd-rich-item-renderer:hover ytd-thumbnail,
    ytd-video-renderer:hover ytd-thumbnail,
    ytd-compact-video-renderer:hover ytd-thumbnail { box-shadow: 0 12px 34px rgba(255,0,0,.3); }
    ytd-rich-item-renderer:hover ytd-thumbnail img,
    ytd-video-renderer:hover ytd-thumbnail img,
    ytd-compact-video-renderer:hover ytd-thumbnail img { transform: scale(1.05); }

    /* боковая панель и кнопки */
    ytd-guide-entry-renderer { transition: transform .2s ease !important; }
    ytd-guide-entry-renderer:hover { transform: translateX(4px); }
    .yt-spec-button-shape-next { transition: transform .15s ease, background-color .2s ease !important; }
    .yt-spec-button-shape-next:active { transform: scale(.94); }

    /* страница видео: правая колонка и описание плавно появляются */
    ytd-watch-flexy #secondary, ytd-watch-flexy #below { animation: nt-fade .55s ease .1s backwards; }

    /* облегчённый режим: включается сам при высокой нагрузке на ПК */
    html.nt-lite ytd-rich-item-renderer, html.nt-lite ytd-video-renderer,
    html.nt-lite ytd-compact-video-renderer, html.nt-lite ytd-grid-video-renderer { animation: none !important; }
    html.nt-lite ytd-thumbnail img { transition: none !important; }
    html.nt-lite ytd-rich-item-renderer:hover ytd-thumbnail img,
    html.nt-lite ytd-video-renderer:hover ytd-thumbnail img,
    html.nt-lite ytd-compact-video-renderer:hover ytd-thumbnail img { transform: none !important; }
    html.nt-lite ytd-rich-item-renderer:hover ytd-thumbnail,
    html.nt-lite ytd-video-renderer:hover ytd-thumbnail,
    html.nt-lite ytd-compact-video-renderer:hover ytd-thumbnail { box-shadow: none !important; }
    html.nt-lite.nt-enter ytd-page-manager,
    html.nt-lite.nt-tab-enter ytd-browse[page-subtype="channels"]:not([hidden]) #primary.ytd-two-column-browse-results-renderer { animation: nt-fade .22s ease !important; }
    html.nt-lite ytd-watch-flexy #secondary, html.nt-lite ytd-watch-flexy #below { animation: none !important; }
    html.nt-eco #nt-bg, html.nt-eco #nt-snow { display: none !important; }
    html.nt-eco #masthead-container::before { backdrop-filter: none !important; }
  `;
  document.documentElement.appendChild(animCss);

  const navBar = document.createElement('div');
  navBar.id = 'nt-nav-bar';
  document.documentElement.appendChild(navBar);

  const rootEl = document.documentElement;
  const isShorts = p => /^\/shorts(\/|$)/.test(p || '');
  const channelRoot = p => {
    const clean = (p || '').split('?')[0].split('#')[0];
    const m = clean.match(/^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/i);
    return m ? m[1].toLowerCase() : '';
  };

  let leaveTimer, enterTimer, navBarTimer;
  let navMode = 'page'; // 'page' | 'tab'
  let navPending = false;

  function startNavBar() {
    clearTimeout(navBarTimer);
    navBar.style.transition = 'none';
    navBar.style.width = '0%';
    navBar.style.opacity = '1';
    void navBar.offsetWidth;
    navBar.style.transition = 'width .45s cubic-bezier(.2,.8,.2,1), opacity .2s ease';
    navBar.style.width = '78%';
  }

  function finishNavBar() {
    clearTimeout(navBarTimer);
    navBar.style.width = '100%';
    navBarTimer = setTimeout(() => {
      navBar.style.opacity = '0';
      setTimeout(() => { navBar.style.width = '0%'; }, 220);
    }, 160);
  }

  function clearNavClasses() {
    rootEl.classList.remove('nt-leave', 'nt-enter', 'nt-tab-leave', 'nt-tab-enter');
  }

  function triggerEnter() {
    if (!navPending) return;
    navPending = false;
    clearTimeout(leaveTimer);
    clearTimeout(enterTimer);
    finishNavBar();
    clearNavClasses();
    if (isShorts(location.pathname)) return;
    const cls = navMode === 'tab' ? 'nt-tab-enter' : 'nt-enter';
    requestAnimationFrame(() => {
      void rootEl.offsetWidth;
      rootEl.classList.add(cls);
      enterTimer = setTimeout(() => rootEl.classList.remove(cls), 440);
    });
  }

  window.addEventListener('yt-navigate-start', e => {
    const rawUrl = e.detail?.endpoint?.commandMetadata?.webCommandMetadata?.url || '';
    const toPath = rawUrl.startsWith('http') ? new URL(rawUrl).pathname : rawUrl;
    if (isShorts(toPath) || isShorts(location.pathname)) return;

    const fromCh = channelRoot(location.pathname);
    const toCh = channelRoot(toPath);
    navMode = (fromCh && toCh && fromCh === toCh) ? 'tab' : 'page';
    navPending = true;
    startNavBar();

    if (rootEl.classList.contains('nt-lite')) return;
    clearTimeout(enterTimer);
    clearNavClasses();
    rootEl.classList.add(navMode === 'tab' ? 'nt-tab-leave' : 'nt-leave');
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      navPending = false;
      clearNavClasses();
      finishNavBar();
    }, 2500);
  }, true);

  // yt-page-data-updated срабатывает точно в момент подмены данных новой страницы/вкладки
  window.addEventListener('yt-page-data-updated', triggerEnter, true);
  window.addEventListener('yt-navigate-finish', triggerEnter, true);

  // плавное появление при первом запуске
  rootEl.classList.add('nt-enter');
  enterTimer = setTimeout(() => rootEl.classList.remove('nt-enter'), 450);
  // ---------- Анимированный фон ----------
  const W = 256, H = 144; // маленькое разрешение: браузер сам сгладит при растягивании
  const cv = document.createElement('canvas');
  cv.id = 'nt-bg';
  cv.width = W;
  cv.height = H;
  Object.assign(cv.style, {
    position: 'fixed', top: '0', left: '0',
    width: '100vw', height: '100vh',
    zIndex: '-1', pointerEvents: 'none'
  });
  document.documentElement.appendChild(cv);
  const g = cv.getContext('2d');

  const blobs = [
    { fx: 0.13, fy: 0.17, px: 0.0, py: 1.3, r: 0.55, c: '255,0,0',   band: 'bass' },
    { fx: 0.09, fy: 0.11, px: 2.0, py: 0.4, r: 0.50, c: '210,0,10',  band: 'mid'  },
    { fx: 0.17, fy: 0.08, px: 4.0, py: 2.2, r: 0.45, c: '255,45,20', band: 'high' },
    { fx: 0.07, fy: 0.14, px: 1.0, py: 3.1, r: 0.60, c: '140,0,0',   band: 'bass' },
    { fx: 0.11, fy: 0.19, px: 3.0, py: 5.0, r: 0.40, c: '255,0,40',  band: 'mid'  }
  ];
  const lv = { bass: 0, mid: 0, high: 0 };

  function band(a, b) {
    let s = 0;
    for (let i = a; i < b; i++) s += freq[i];
    return s / (b - a) / 255;
  }

  function updateAudio() {
    const t = { bass: 0, mid: 0, high: 0 };
    if (analyser && actx.state === 'running') {
      analyser.getByteFrequencyData(freq);
      t.bass = Math.min(1, Math.pow(band(0, 4), 1.5) * 1.6);
      t.mid  = Math.min(1, Math.pow(band(4, 25), 1.5) * 2.0);
      t.high = Math.min(1, Math.pow(band(25, 100), 1.5) * 3.0);
    }
    for (const k in lv) lv[k] += (t[k] - lv[k]) * (t[k] > lv[k] ? 0.5 : 0.08);
  }

    let last = 0, prevTs = 0, slow = 0, fps = 24;
    function draw(ts) {
    requestAnimationFrame(draw);
    const raf = ts - prevTs;
    prevTs = ts;
    if (document.hidden || document.fullscreenElement || rootEl.classList.contains('nt-eco')) return; // свёрнуто, полный экран или режим экономии ПК: не рисуем
    if (ts > 8000) { // авто-оптимизация: если браузер тормозит, включаем облегчённый режим
      if (raf > 42) slow++; else if (slow > 0) slow -= 0.5;
      if (slow > 40 && !rootEl.classList.contains('nt-lite')) { rootEl.classList.add('nt-lite'); fps = 10; }
    }
    if (ts - last < 1000 / fps) return;
    last = ts;
    updateAudio();
    const t = ts / 1000;

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#060000';
    g.fillRect(0, 0, W, H);

    g.globalCompositeOperation = 'screen';
    for (const b of blobs) {
      const l = lv[b.band];
      const x = (0.5 + 0.48 * Math.sin(t * b.fx + b.px)) * W;
      const y = (0.5 + 0.45 * Math.sin(t * b.fy + b.py)) * H;
      const r = b.r * 150 * (0.85 + 0.25 * Math.sin(t * 0.5 + b.px * 2)) * (1 + 0.9 * l);
      const a = 0.35 + 0.65 * l;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${b.c},${a})`);
      grad.addColorStop(0.5, `rgba(${b.c},${a * 0.45})`);
      grad.addColorStop(1, `rgba(${b.c},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
    }

    // тёмный центр
    g.globalCompositeOperation = 'source-over';
    const v = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.42);
    v.addColorStop(0, 'rgba(0,0,0,.78)');
    v.addColorStop(0.6, 'rgba(0,0,0,.35)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(draw);

  // ---------- Сезонный декор: зимние снежинки и новогодний вайб ----------
  const nowDate = new Date();
  const curMonth = nowDate.getMonth(); // 0=янв ... 11=дек
  const curDay = nowDate.getDate();
  const isWinter = curMonth === 11 || curMonth === 0 || curMonth === 1;
  const isNewYear = (curMonth === 11 && curDay >= 15) || (curMonth === 0 && curDay <= 15);

  if (isWinter) {
    const snowCv = document.createElement('canvas');
    snowCv.id = 'nt-snow';
    Object.assign(snowCv.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      zIndex: '2500', pointerEvents: 'none'
    });
    document.documentElement.appendChild(snowCv);
    const sg = snowCv.getContext('2d');
    let sw = 0, sh = 0;
    const resizeSnow = () => {
      sw = snowCv.width = window.innerWidth;
      sh = snowCv.height = window.innerHeight;
    };
    resizeSnow();
    window.addEventListener('resize', resizeSnow);

    const flakes = Array.from({ length: 55 }, () => ({
      x: Math.random() * sw,
      y: Math.random() * sh,
      r: 1.2 + Math.random() * 2.6,
      vy: 0.45 + Math.random() * 1.05,
      vx: (Math.random() - 0.5) * 0.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.5
    }));

    let snowLast = 0;
    function drawSnow(ts) {
      requestAnimationFrame(drawSnow);
      if (document.hidden || document.fullscreenElement) {
        if (snowCv.style.display !== 'none') snowCv.style.display = 'none';
        return;
      }
      if (snowCv.style.display === 'none') snowCv.style.display = 'block';
      const step = rootEl.classList.contains('nt-lite') ? 50 : 33;
      if (ts - snowLast < step) return;
      snowLast = ts;

      sg.clearRect(0, 0, sw, sh);
      const count = rootEl.classList.contains('nt-lite') ? 26 : flakes.length;
      const t = ts / 1000;
      for (let i = 0; i < count; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(t * 0.8 + f.phase) * 0.35;
        if (f.y > sh + 6) { f.y = -6; f.x = Math.random() * sw; }
        if (f.x < -6) f.x = sw + 6;
        if (f.x > sw + 6) f.x = -6;

        sg.fillStyle = `rgba(255,255,255,${f.alpha})`;
        sg.beginPath();
        sg.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        sg.fill();
      }
    }
    requestAnimationFrame(drawSnow);
  }

  if (isNewYear) {
    const nyStyle = document.createElement('style');
    nyStyle.textContent = `
      @keyframes nt-twinkle { 0%,100% { opacity: .45; filter: brightness(.85); } 50% { opacity: 1; filter: brightness(1.35); } }
      @keyframes nt-sway { 0%,100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
      #nt-ny-garland {
        position: fixed; top: 0; left: 0; width: 100%; height: 68px;
        z-index: 2499; pointer-events: none; overflow: visible;
      }
      #nt-ny-garland .nt-wire {
        position: absolute; top: 0; left: 0; width: 100%; height: 34px; display: block;
      }
      #nt-ny-garland .nt-bulb {
        position: absolute; width: 7px; height: 7px; border-radius: 50%;
        transform: translate(-50%, -50%);
        animation: nt-twinkle 2.2s ease-in-out infinite;
      }
      #nt-ny-garland .nt-bulb:nth-child(2n) { animation-delay: .7s; animation-duration: 2.6s; }
      #nt-ny-garland .nt-bulb:nth-child(3n) { animation-delay: 1.3s; animation-duration: 1.9s; }
      #nt-ny-garland .nt-bauble-wrap {
        position: absolute; top: 0; width: 26px; height: 58px;
        transform-origin: top center;
        animation: nt-sway 4.5s ease-in-out infinite;
      }
      #nt-ny-garland .nt-bauble-wrap:nth-of-type(2n) { animation-delay: 1.4s; animation-duration: 5.2s; }
      #nt-ny-tree {
        position: fixed; right: 16px; bottom: 14px; width: 74px; height: 96px;
        z-index: 2499; pointer-events: none; opacity: .88;
        filter: drop-shadow(0 6px 18px rgba(255,30,30,.28));
      }
      #nt-ny-tree .nt-orb { animation: nt-twinkle 2s ease-in-out infinite; }
      #nt-ny-tree .nt-orb:nth-child(2n) { animation-delay: .8s; }
      #nt-ny-tree .nt-orb:nth-child(3n) { animation-delay: 1.5s; }
    `;
    document.documentElement.appendChild(nyStyle);

    // Верхняя новогодняя гирлянда: провод тянется по ширине, а лампочки и шарики всегда идеально круглые
    const garland = document.createElement('div');
    garland.id = 'nt-ny-garland';
    const bulbDefs = [
      [5, 11, '#ff2a3c'], [13, 17, '#ffd166'], [21, 12, '#fff5f5'], [30, 14, '#ff2a3c'],
      [38, 18, '#ffd166'], [46, 12, '#ff2a3c'], [54, 14, '#fff5f5'], [63, 18, '#ffd166'],
      [71, 12, '#ff2a3c'], [79, 14, '#ffd166'], [87, 17, '#fff5f5'], [95, 11, '#ff2a3c']
    ];
    const bulbsHtml = bulbDefs.map(([lx, ty, c]) =>
      `<span class="nt-bulb" style="left:${lx}%;top:${ty}px;background:${c};box-shadow:0 0 8px ${c};"></span>`
    ).join('');
    const baubleSvg = (id, c1, c2, c3, r, lineH) => `
      <svg width="26" height="58" viewBox="0 0 26 58">
        <defs><radialGradient id="${id}" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stop-color="${c1}"/><stop offset="55%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/>
        </radialGradient></defs>
        <line x1="13" y1="6" x2="13" y2="${lineH}" stroke="rgba(255,220,160,.45)" stroke-width="1.1"/>
        <rect x="10" y="${lineH - 1}" width="6" height="3" rx="1" fill="#d9a84e"/>
        <circle cx="13" cy="${lineH + r + 1}" r="${r}" fill="url(#${id})"/>
      </svg>`;
    garland.innerHTML = `
      <svg class="nt-wire" viewBox="0 0 1200 34" preserveAspectRatio="none">
        <path d="M0,4 Q150,28 300,8 T600,10 T900,8 T1200,4" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1.5"/>
      </svg>
      ${bulbsHtml}
      <div class="nt-bauble-wrap" style="left:26px;">${baubleSvg('ntBgRedL', '#ff6b7a', '#e6001a', '#6b000c', 9, 28)}</div>
      <div class="nt-bauble-wrap" style="left:98px;">${baubleSvg('ntBgGoldL', '#fff0a6', '#f5b800', '#8a5a00', 7, 33)}</div>
      <div class="nt-bauble-wrap" style="right:98px;">${baubleSvg('ntBgIceR', '#ffffff', '#cfe8ff', '#6b9bc4', 7, 33)}</div>
      <div class="nt-bauble-wrap" style="right:26px;">${baubleSvg('ntBgRedR', '#ff6b7a', '#e6001a', '#6b000c', 9, 28)}</div>
    `;
    document.documentElement.appendChild(garland);

    // Новогодняя ёлочка в правом нижнем углу
    const tree = document.createElement('div');
    tree.id = 'nt-ny-tree';
    tree.innerHTML = `
      <svg viewBox="0 0 80 104" width="74" height="96">
        <defs>
          <linearGradient id="ntTreeG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1d6b45"/><stop offset="100%" stop-color="#0b2e1e"/>
          </linearGradient>
        </defs>
        <rect x="35" y="84" width="10" height="14" rx="2" fill="#4a2514"/>
        <polygon points="40,18 14,54 66,54" fill="url(#ntTreeG)"/>
        <polygon points="40,34 10,70 70,70" fill="url(#ntTreeG)"/>
        <polygon points="40,50 6,87 74,87" fill="url(#ntTreeG)"/>
        <path d="M40,4 L43,12 L51,14 L43,16 L40,24 L37,16 L29,14 L37,12 Z" fill="#ffd966"/>
        <circle class="nt-orb" cx="34" cy="42" r="3" fill="#ff1e38"/>
        <circle class="nt-orb" cx="48" cy="48" r="2.7" fill="#ffd166"/>
        <circle class="nt-orb" cx="27" cy="61" r="3" fill="#ffd166"/>
        <circle class="nt-orb" cx="42" cy="63" r="3.2" fill="#ff1e38"/>
        <circle class="nt-orb" cx="55" cy="66" r="2.6" fill="#e0f2ff"/>
        <circle class="nt-orb" cx="22" cy="79" r="3.2" fill="#ff1e38"/>
        <circle class="nt-orb" cx="38" cy="78" r="2.8" fill="#e0f2ff"/>
        <circle class="nt-orb" cx="54" cy="80" r="3.2" fill="#ffd166"/>
      </svg>
    `;
    document.documentElement.appendChild(tree);

    document.addEventListener('fullscreenchange', () => {
      const hide = Boolean(document.fullscreenElement);
      garland.style.display = hide ? 'none' : 'block';
      tree.style.display = hide ? 'none' : 'block';
    });
  }

  // ---------- Салют по клику на ёлочку в шапке ----------
  let fwCv = null, fwCtx = null, fwRunning = false;
  const fwRockets = [], fwParticles = [];
  const FW_COLORS = ['#ff1e38', '#ffd166', '#ffffff', '#ff6b6b', '#5ce1e6', '#ffb703', '#ff4d8d'];

  function spawnRocket() {
    const w = window.innerWidth, h = window.innerHeight;
    const x = w * (0.15 + Math.random() * 0.7);
    const targetY = h * (0.16 + Math.random() * 0.34);
    fwRockets.push({
      x, y: h + 10,
      vx: (Math.random() - 0.5) * 1.6,
      vy: -(9 + Math.random() * 4.5),
      targetY,
      color: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]
    });
  }

  function explode(x, y, baseColor) {
    const count = 48 + Math.floor(Math.random() * 28);
    const altColor = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
      const spd = 1.6 + Math.random() * 5.2;
      fwParticles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        alpha: 1,
        decay: 0.013 + Math.random() * 0.014,
        r: 1.5 + Math.random() * 2.2,
        color: i % 3 === 0 ? altColor : baseColor,
        twinkle: Math.random() < 0.35
      });
    }
  }

  function fwLoop() {
    if (!fwCv || !fwCtx) { fwRunning = false; return; }
    const w = fwCv.width, h = fwCv.height;
    fwCtx.globalCompositeOperation = 'destination-out';
    fwCtx.fillStyle = 'rgba(0,0,0,0.22)';
    fwCtx.fillRect(0, 0, w, h);
    fwCtx.globalCompositeOperation = 'lighter';

    for (let i = fwRockets.length - 1; i >= 0; i--) {
      const r = fwRockets[i];
      r.x += r.vx;
      r.y += r.vy;
      r.vy += 0.14;
      fwCtx.fillStyle = r.color;
      fwCtx.beginPath();
      fwCtx.arc(r.x, r.y, 2.6, 0, Math.PI * 2);
      fwCtx.fill();
      if (r.vy >= -1.2 || r.y <= r.targetY) {
        explode(r.x, r.y, r.color);
        fwRockets.splice(i, 1);
      }
    }

    for (let i = fwParticles.length - 1; i >= 0; i--) {
      const p = fwParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.065;
      p.alpha -= p.decay;
      if (p.alpha <= 0) { fwParticles.splice(i, 1); continue; }
      const a = p.twinkle ? p.alpha * (0.55 + 0.45 * Math.random()) : p.alpha;
      fwCtx.globalAlpha = Math.max(0, a);
      fwCtx.fillStyle = p.color;
      fwCtx.beginPath();
      fwCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      fwCtx.fill();
    }
    fwCtx.globalAlpha = 1;

    if (fwRockets.length || fwParticles.length) {
      requestAnimationFrame(fwLoop);
    } else {
      fwRunning = false;
      fwCv.remove();
      fwCv = null;
      fwCtx = null;
    }
  }

  window.__ntFireworks = () => {
    if (!fwCv) {
      fwCv = document.createElement('canvas');
      fwCv.id = 'nt-fireworks';
      fwCv.width = window.innerWidth;
      fwCv.height = window.innerHeight;
      Object.assign(fwCv.style, {
        position: 'fixed', inset: '0', width: '100vw', height: '100vh',
        zIndex: '2600', pointerEvents: 'none'
      });
      document.documentElement.appendChild(fwCv);
      fwCtx = fwCv.getContext('2d');
    }
    for (let i = 0; i < 5; i++) {
      setTimeout(spawnRocket, i * 220);
    }
    if (!fwRunning) {
      fwRunning = true;
      requestAnimationFrame(fwLoop);
    }
  };

  // ---------- Отслеживание реальной ширины левой панели YouTube ----------
  let lastSidebarW = -1;
  function reportSidebarWidth() {
    if (!window.__ntNative || !window.__ntNative.sidebarWidth) return;
    let w = 0;
    const drawer = document.querySelector('tp-yt-app-drawer#guide #contentContainer');
    if (drawer) {
      const st = getComputedStyle(drawer);
      if (st.visibility !== 'hidden' && st.display !== 'none') {
        const r = drawer.getBoundingClientRect();
        if (r.width > 0 && r.right > 0) w = Math.max(w, r.right);
      }
    }
    const mini = document.querySelector('ytd-mini-guide-renderer');
    if (mini) {
      const st = getComputedStyle(mini);
      if (st.visibility !== 'hidden' && st.display !== 'none') {
        const r = mini.getBoundingClientRect();
        if (r.width > 0 && r.right > 0) w = Math.max(w, r.right);
      }
    }
    w = Math.max(0, Math.round(w));
    if (w !== lastSidebarW) {
      lastSidebarW = w;
      window.__ntNative.sidebarWidth(w);
    }
  }
  reportSidebarWidth();
  window.addEventListener('resize', reportSidebarWidth);
  setInterval(reportSidebarWidth, 250);

  // ---------- Адаптивная нагрузка ПК/сети + предзагрузка главной и буфера видео ----------
  let cpuLoad = 0, highCpuStreak = 0, lowCpuStreak = 0;
  let stallTimes = [];
  let lastQualityDrop = 0;
  let lockedQuality = null;

  const Q_ORDER = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium'];
  const Q_LABEL = { highres: '4K+', hd2160: '4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p' };

  function isNetBusy() {
    const conn = navigator.connection;
    if (conn && (conn.saveData || (conn.downlink > 0 && conn.downlink < 3.5) || conn.effectiveType === '2g' || conn.effectiveType === '3g')) {
      return true;
    }
    const now = Date.now();
    stallTimes = stallTimes.filter(t => now - t < 35000);
    return stallTimes.length >= 2;
  }

  function isPcBusy() {
    return cpuLoad >= 75 || rootEl.classList.contains('nt-eco');
  }

  function stepDownVideoQuality(reason) {
    const now = Date.now();
    if (now - lastQualityDrop < 15000 || inAd) return;
    const player = document.getElementById('movie_player');
    if (!player || typeof player.getPlaybackQuality !== 'function' || typeof player.setPlaybackQualityRange !== 'function') return;
    const cur = player.getPlaybackQuality();
    const avail = (typeof player.getAvailableQualityLevels === 'function' ? player.getAvailableQualityLevels() : []) || [];
    const idx = Q_ORDER.indexOf(cur);
    if (idx < 0 || idx >= Q_ORDER.length - 1) return;
    for (let i = idx + 1; i < Q_ORDER.length; i++) {
      const nextQ = Q_ORDER[i];
      if (!avail.length || avail.includes(nextQ)) {
        try {
          player.setPlaybackQualityRange(nextQ, nextQ);
          if (typeof player.setPlaybackQuality === 'function') player.setPlaybackQuality(nextQ);
          lockedQuality = nextQ;
          lastQualityDrop = now;
          toast(`${reason} • ${Q_LABEL[nextQ] || nextQ}`);
        } catch (e) {}
        break;
      }
    }
  }

  window.__ntOnCpu = pct => {
    cpuLoad = pct;
    if (pct >= 88) {
      highCpuStreak++;
      lowCpuStreak = 0;
      if (highCpuStreak >= 2 && !rootEl.classList.contains('nt-eco')) {
        rootEl.classList.add('nt-lite', 'nt-eco');
        fps = 8;
        toast('ПК нагружен • эффекты снижены');
      }
    } else if (pct >= 74) {
      highCpuStreak++;
      lowCpuStreak = 0;
      if (highCpuStreak >= 2 && !rootEl.classList.contains('nt-lite')) {
        rootEl.classList.add('nt-lite');
        fps = 10;
      }
    } else if (pct < 55) {
      highCpuStreak = 0;
      lowCpuStreak++;
      if (lowCpuStreak >= 4 && (rootEl.classList.contains('nt-eco') || rootEl.classList.contains('nt-lite'))) {
        rootEl.classList.remove('nt-eco', 'nt-lite');
        fps = 24;
      }
    }
  };

  // Отслеживаем пролагивания видео (waiting/stalled), чтобы снижать качество при загруженной сети
  document.addEventListener('waiting', e => {
    if (e.target && e.target.tagName === 'VIDEO' && !inAd) {
      const v = e.target;
      if (v.currentTime > 1 && !v.paused) {
        stallTimes.push(Date.now());
        if (isNetBusy()) stepDownVideoQuality('Сеть загружена');
      }
    }
  }, true);

  // Умный буфер видео: если сеть и ПК свободны, фиксируем стабильное качество (чтобы YouTube не сбрасывал буфер) и держим preload='auto'
  function getBufferedAhead(v) {
    if (!v || !v.buffered || !v.buffered.length) return 0;
    const t = v.currentTime;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= t + 0.5 && v.buffered.end(i) >= t) {
        return v.buffered.end(i) - t;
      }
    }
    return 0;
  }

  let lastWatchId = '';
  setInterval(() => {
    const v = video();
    if (!v || inAd || !location.pathname.startsWith('/watch')) return;
    const vid = new URLSearchParams(location.search).get('v') || '';
    if (vid !== lastWatchId) {
      lastWatchId = vid;
      lockedQuality = null;
      stallTimes = [];
    }

    const bufAhead = getBufferedAhead(v);
    const netBusy = isNetBusy();
    const pcBusy = isPcBusy();

    if (netBusy && bufAhead < 4 && !v.paused) {
      stepDownVideoQuality('Сеть загружена');
      return;
    }

    // Когда сеть и ПК свободны — включаем агрессивный preload и фиксируем текущее качество, чтобы буфер рос без сбросов
    if (!netBusy && !pcBusy) {
      if (v.preload !== 'auto') v.preload = 'auto';
      const player = document.getElementById('movie_player');
      if (player && !lockedQuality && v.currentTime > 3 && bufAhead >= 6 && typeof player.getPlaybackQuality === 'function' && typeof player.setPlaybackQualityRange === 'function') {
        const curQ = player.getPlaybackQuality();
        if (curQ && curQ !== 'unknown' && curQ !== 'auto') {
          try {
            player.setPlaybackQualityRange(curQ, curQ);
            lockedQuality = curQ;
          } catch (e) {}
        }
      }
    }
  }, 2000);

  // Предзагрузка карточек и превью в главном меню заранее (до того как пользователь долистал)
  const preloadedImgs = new Set();
  let lastFeedPrefetch = 0;
  function prefetchHomeFeed() {
    if (location.pathname !== '/' || document.hidden || isNetBusy() || isPcBusy()) return;

    // 1. Заранее догружаем превью карточек ниже экрана, чтобы при прокрутке они уже были готовы
    const imgs = document.querySelectorAll('ytd-browse:not([hidden]) ytd-rich-item-renderer img[src]');
    let loadedNow = 0;
    for (const img of imgs) {
      if (loadedNow >= 8) break;
      if (img.loading === 'lazy') img.loading = 'eager';
      const src = img.getAttribute('src');
      if (src && !preloadedImgs.has(src)) {
        preloadedImgs.add(src);
        const im = new Image();
        im.decoding = 'async';
        im.src = src;
        loadedNow++;
      }
    }

    // 2. Если до конца текущей ленты осталось меньше ~2.5 экранов, заранее триггерим следующую порцию видео (лимит: не более 48 карточек впереди)
    const now = Date.now();
    if (now - lastFeedPrefetch < 3500) return;
    const grid = document.querySelector('ytd-browse:not([hidden]) ytd-rich-grid-renderer #contents.ytd-rich-grid-renderer');
    if (!grid) return;
    const cont = grid.querySelector('ytd-continuation-item-renderer');
    if (!cont) return;

    const allCards = grid.querySelectorAll('ytd-rich-item-renderer:not([data-nt-ad="1"])');
    const vh = window.innerHeight || 800;
    let belowCount = 0;
    for (const c of allCards) {
      if (c.getBoundingClientRect().top > vh) belowCount++;
    }
    if (belowCount >= 24) return; // уже достаточно предзагружено вперёд

    const distToBottom = cont.getBoundingClientRect().top - vh;
    if (distToBottom < vh * 3) {
      lastFeedPrefetch = now;
      try {
        if (typeof cont.onShow === 'function') cont.onShow();
        cont.dispatchEvent(new CustomEvent('yt-load-next-continuation', { bubbles: true, composed: true }));
      } catch (e) {}
    }
  }
  setInterval(prefetchHomeFeed, 1800);
})();