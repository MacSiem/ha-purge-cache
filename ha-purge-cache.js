/* HA Tools split — ha-purge-cache v4.4.1 (2026-12-22) — single-tool standalone repo */
(function() {
'use strict';

// HA Tools v3: vendored inside each consumer's own closure, never a window API.
function createUiV3({ language = 'en' } = {}) {
  const pl = String(language).startsWith('pl');
  const states = {
    success: ['Success', 'Sukces', '✓'],
    partial: ['Partial', 'Częściowo', '½'],
    unconfirmed: ['Unconfirmed', 'Niepotwierdzony', '?'],
    error: ['Error', 'Błąd', '✕'],
    not_checked: ['Not checked', 'Nie sprawdzono', '–'],
    no_data: ['No data', 'Brak danych', '∅'],
  };
  const status = (value) => {
    const code = typeof value === 'string' && Object.hasOwn(states, value) ? value : 'not_checked';
    const row = states[code];
    return { code, label: row[pl ? 1 : 0], icon: row[2], countsAsSuccess: code === 'success' };
  };
  const statusHtml = (value) => {
    const result = status(value);
    return `<span class="ht-result-state ht-result-state--${result.code}" data-result-state="${result.code}"><span aria-hidden="true">${result.icon}</span> ${result.label}</span>`;
  };
  const css = `
.ht-result-state { display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid currentColor;border-radius:6px;font-size:12px;line-height:1.4;white-space:normal; }
.ht-result-state--success { color:#237b3d;background:rgba(35,123,61,.10); }
.ht-result-state--partial { color:#966400;background:rgba(150,100,0,.10); }
.ht-result-state--unconfirmed { color:#ad5200;background:rgba(173,82,0,.10); }
.ht-result-state--error { color:#c32b2b;background:rgba(195,43,43,.10); }
.ht-result-state--not_checked,.ht-result-state--no_data { color:var(--secondary-text-color,#666);background:transparent; }
.ht-result-state--no_data { border-style:dashed; }
:host(.bento-dark) .ht-result-state--success { color:#81cf99; }
:host(.bento-dark) .ht-result-state--partial { color:#efd080; }
:host(.bento-dark) .ht-result-state--unconfirmed { color:#ffb97b; }
:host(.bento-dark) .ht-result-state--error { color:#ff9999; }
`;
  return { status, statusHtml, css };
}

const _PURGE_LIMIT = 512;

// 4.4.1: the confirmation before an irreversible clean-up says in words what
// is removed (with counts and size when this browser reports them), what is
// not affected and that it cannot be undone; the confirm button names the
// action. localStorage and sessionStorage are read right before the question.
function _pcPlural(n, pl, forms) {
  if (!pl) return n === 1 ? forms[0] : forms[1];
  if (n === 1) return forms[0];
  const ten = n % 10, hundred = n % 100;
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? forms[1] : forms[2];
}
const _PC_WORDS = {
  key: [['key', 'keys'], ['klucz', 'klucze', 'kluczy']],
  entry: [['entry', 'entries'], ['wpis', 'wpisy', 'wpisów']],
  cache: [['cache', 'caches'], ['cache', 'cache', 'cache']],
  worker: [['Service Worker', 'Service Workers'], ['Service Worker', 'Service Workery', 'Service Workerów']],
  registered: [['registered', 'registered'], ['zarejestrowany', 'zarejestrowane', 'zarejestrowanych']],
  registration: [['registration', 'registrations'], ['rejestracja', 'rejestracje', 'rejestracji']],
  script: [['script', 'scripts'], ['skrypt', 'skrypty', 'skryptów']],
};
const _pcWord = (n, word, pl) => _pcPlural(n, pl, _PC_WORDS[word][pl ? 1 : 0]);
// "10.1 KB" in English, "10,1 KB" in Polish; the number and the unit stay on one line.
const _pcKB = (kb, pl) => `${pl ? String(kb).replace('.', ',') : kb}\u00A0KB`;
// Card fragments carry their number, so a language change re-inflects them without reading the browser again.
const _pcWordHtml = (n, word, pl) => `<span data-count-word="${word}" data-count="${n}">${_pcWord(n, word, pl)}</span>`;
const _pcCountHtml = (n, word, pl) => `<span data-count-text="${word}" data-count="${n}">${_pcCount(n, word, pl)}</span>`;
const _pcSizeHtml = (kb, pl) => `<span data-size-kb="${kb}">${_pcKB(kb, pl)}</span>`;
function _pcCount(n, word, pl) {
  let text;
  try { text = new Intl.NumberFormat(pl ? 'pl-PL' : 'en-US', { useGrouping: 'always' }).format(n); }
  catch (_) { text = String(n); }
  return `${text} ${_pcWord(n, word, pl)}`;
}
const _pcKnown = value => Number.isInteger(value) && value >= 0;
// https is named as the reason only when the page is not on a secure address.
const _pcHttps = pl => window.isSecureContext ? '' : pl ? ' (potrzebne jest https)' : ' (https is needed)';
function _pcPurgeSummary(kind, stats, pl, key = null) {
  const ls = stats?.localStorage || {}, ss = stats?.sessionStorage || {};
  const sw = stats?.serviceWorkers || {}, cs = stats?.cacheStorage || {};
  // The card's own display settings in localStorage stay, so they are not counted here.
  const keyCount = store => store.removable ?? store.count;
  const sizeOf = store => store.removableKB ?? store.sizeKB;
  const size = store => sizeOf(store) != null && Number(sizeOf(store)) > 0 ? ` (${pl ? 'około' : 'about'} ${_pcKB(sizeOf(store), pl)})` : '';
  const keys = store => _pcKnown(keyCount(store)) ? _pcCount(keyCount(store), 'key', pl) : (pl ? 'wszystkie klucze' : 'all keys');
  const workers = () => _pcKnown(sw.count) ? _pcCount(sw.count, 'worker', pl) : (pl ? 'wszystkie Service Workery' : 'all Service Workers');
  const entries = Array.isArray(cs.caches) && cs.caches.length && cs.caches.every(item => _pcKnown(item.entries))
    ? cs.caches.reduce((sum, item) => sum + item.entries, 0) : null;
  const caches = () => !_pcKnown(cs.count) ? (pl ? 'całe Cache Storage' : 'all of Cache Storage')
    : entries != null ? (pl ? `${_pcCount(entries, 'entry', pl)} w ${_pcCount(cs.count, 'cache', pl)} (Cache Storage)` : `${_pcCount(entries, 'entry', pl)} in ${_pcCount(cs.count, 'cache', pl)} of Cache Storage`)
    : (pl ? `${_pcCount(cs.count, 'cache', pl)} (Cache Storage)` : `${_pcCount(cs.count, 'cache', pl)} of Cache Storage`);
  const empty = { ls: keyCount(ls) === 0, ss: keyCount(ss) === 0, sw: !!sw.unavailable || sw.count === 0, cs: !!cs.unavailable || cs.count === 0 };
  const failed = stores => stores.some(store => store.error)
    ? [pl ? 'Nie udało się teraz odczytać całej zawartości, więc czyszczenie może się nie udać. Po akcji sprawdź wynik.' : 'Not everything could be read just now, so the clean-up may not succeed. Check the result afterwards.'] : [];
  const missing = name => pl ? `Ta przeglądarka nie udostępnia ${name} pod tym adresem${_pcHttps(true)}, więc nie ma tu czego usuwać.`
    : `This browser does not offer ${name} at this address${_pcHttps(false)}, so there is nothing to remove here.`;
  const none = name => pl ? `${name}: teraz nie ma tu nic do usunięcia.` : `${name}: there is nothing to remove right now.`;
  const loginData = pl
    ? 'Znika też logowanie do Home Assistant w tej przeglądarce, ustawienia paneli i dane, które narzędzia HA Tools trzymają tylko tutaj, np. zapisy Baby Tracker, trace z Trace Viewer i dane Sentence Manager. Najpierw wyeksportuj to, czego potrzebujesz.'
    : 'This also removes your Home Assistant login in this browser, panel settings and data that HA Tools keep only here, such as Baby Tracker records, Trace Viewer traces and Sentence Manager data. Export what you need first.';
  const keep = text => `${pl ? 'Bez zmian:' : 'Not affected:'} ${text}`;
  const list = parts => parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${pl ? 'i' : 'and'} ${parts.at(-1)}`;
  let lines, button, nothing = false;
  switch (kind) {
    case 'localStorage':
      nothing = empty.ls;
      lines = [nothing ? none('localStorage') : pl ? `Usunie ${keys(ls)} z localStorage w tej przeglądarce${size(ls)}.` : `Removes ${keys(ls)} from localStorage in this browser${size(ls)}.`, ...failed([ls]), ...(nothing ? [] : [loginData]),
        keep(pl ? 'sessionStorage, Service Workers, Cache Storage, inne przeglądarki i urządzenia oraz wszystko, co jest zapisane w Home Assistant.' : 'sessionStorage, Service Workers, Cache Storage, other browsers and devices, and everything stored in Home Assistant.')];
      button = _pcKnown(keyCount(ls)) && !nothing ? `${pl ? 'Usuń' : 'Remove'} ${keys(ls)}` : (pl ? 'Wyczyść localStorage' : 'Clear localStorage');
      break;
    case 'sessionStorage':
      nothing = empty.ss;
      lines = [nothing ? none('sessionStorage') : pl ? `Usunie ${keys(ss)} danych bieżącej sesji (otwarte formularze, stany tymczasowe)${size(ss)}.` : `Removes ${keys(ss)} of this session's data (open forms, temporary states)${size(ss)}.`, ...failed([ss]),
        keep(pl ? 'logowanie zwykle zostaje, a także localStorage, Service Workers, Cache Storage i dane w Home Assistant.' : 'your login normally stays, and so do localStorage, Service Workers, Cache Storage and data in Home Assistant.')];
      button = _pcKnown(keyCount(ss)) && !nothing ? `${pl ? 'Usuń' : 'Remove'} ${keys(ss)}` : (pl ? 'Wyczyść sessionStorage' : 'Clear sessionStorage');
      break;
    case 'serviceWorkers':
      nothing = empty.sw;
      lines = [sw.unavailable ? missing('Service Workers') : nothing ? none('Service Workers')
        : pl ? `Wyrejestruje ${workers()} tej strony. ${sw.count === 1 ? 'Przestanie' : 'Przestaną'} działać po przeładowaniu strony; pierwsze ładowanie może potrwać dłużej.` : `Unregisters ${workers()} of this site. ${sw.count === 1 ? 'It stops' : 'They stop'} after the page is reloaded; the first load may be slower.`, ...failed([sw]),
        keep(pl ? 'logowanie, localStorage, sessionStorage i dane w Home Assistant.' : 'your login, localStorage, sessionStorage and data in Home Assistant.')];
      button = _pcKnown(sw.count) && !nothing ? `${pl ? 'Wyrejestruj' : 'Unregister'} ${workers()}` : (pl ? 'Wyrejestruj Service Workers' : 'Unregister Service Workers');
      break;
    case 'cacheStorage':
      nothing = empty.cs;
      lines = [cs.unavailable ? missing('Cache Storage') : nothing ? none('Cache Storage')
        : pl ? `Usunie ${caches()}. To zwalnia miejsce; pliki zostaną pobrane ponownie, gdy będą potrzebne.` : `Removes ${caches()}. This frees space; the files are downloaded again when needed.`, ...failed([cs]),
        keep(pl ? 'logowanie, localStorage, sessionStorage, Service Workers i dane w Home Assistant.' : 'your login, localStorage, sessionStorage, Service Workers and data in Home Assistant.')];
      button = nothing || !_pcKnown(cs.count) ? (pl ? 'Usuń Cache Storage' : 'Delete Cache Storage')
        : `${pl ? 'Usuń' : 'Remove'} ${entries != null ? _pcCount(entries, 'entry', pl) : _pcCount(cs.count, 'cache', pl)}`;
      break;
    case 'cachesOnly': {
      nothing = empty.sw && empty.cs;
      const steps = [...(empty.sw ? [] : [`${pl ? 'wyrejestruje' : 'unregisters'} ${workers()}`]), ...(empty.cs ? [] : [`${pl ? 'usunie' : 'removes'} ${caches()}`])];
      const text = `${steps.join(pl ? ' i ' : ' and ')}.`;
      lines = [!nothing ? text[0].toUpperCase() + text.slice(1) : sw.unavailable && cs.unavailable ? missing(pl ? 'Service Workers ani Cache Storage' : 'Service Workers or Cache Storage') : none(pl ? 'Service Workers i Cache Storage' : 'Service Workers and Cache Storage'), ...failed([sw, cs]),
        keep(pl ? 'logowanie, localStorage, sessionStorage, dane HA Tools i dane w Home Assistant.' : 'your login, localStorage, sessionStorage, HA Tools data and data in Home Assistant.')];
      button = pl ? 'Wyczyść tylko cache' : 'Clear caches only';
      break;
    }
    case 'all': {
      const parts = [...(empty.ls ? [] : [`${keys(ls)} ${pl ? 'z' : 'from'} localStorage${size(ls)}`]), ...(empty.ss ? [] : [`${keys(ss)} ${pl ? 'z' : 'from'} sessionStorage`]), ...(empty.sw ? [] : [workers()]), ...(empty.cs ? [] : [caches()])];
      nothing = !parts.length;
      const again = pl ? 'Potem pobierze ponownie skrypty narzędzi.' : 'Then fetches the tool scripts again.';
      lines = [`${nothing ? (pl ? 'Ta strona nie trzyma teraz w tej przeglądarce nic do usunięcia.' : 'This site keeps nothing to remove in this browser right now.')
        : `${pl ? 'Usunie wszystko, co ta strona trzyma w tej przeglądarce' : 'Removes everything this site keeps in this browser'}: ${list(parts)}.`} ${again}`, ...failed([ls, ss, sw, cs]),
        ...(empty.ls ? [] : [loginData, pl ? 'Aby zachować dane, wybierz „Wyczyść tylko cache”.' : 'To keep that data, choose “Clear caches only” instead.']),
        keep(pl ? 'dane zapisane w samym Home Assistant (urządzenia, automatyzacje, historia) oraz inne przeglądarki i urządzenia.' : 'data stored in Home Assistant itself (devices, automations, history) and other browsers and devices.')];
      button = pl ? 'Wyczyść wszystko' : 'Clear everything';
      break;
    }
    case 'deleteKey':
      lines = [pl ? `Usunie klucz „${key}” z localStorage. Zapisane w nim dane lub logowanie mogą przepaść.` : `Removes the key “${key}” from localStorage. The data or login it holds may be lost.`,
        keep(pl ? 'pozostałe klucze, sessionStorage, Service Workers, Cache Storage i dane w Home Assistant.' : 'the other keys, sessionStorage, Service Workers, Cache Storage and data in Home Assistant.')];
      button = pl ? 'Usuń klucz' : 'Remove key';
      break;
    default:
      return null;
  }
  // Stores the question names as holding something; the confirm button compares them with a fresh read.
  const holds = { localStorage: ['ls'], sessionStorage: ['ss'], serviceWorkers: ['sw'], cacheStorage: ['cs'], cachesOnly: ['sw', 'cs'], all: ['ls', 'ss', 'sw', 'cs'] }[kind]?.filter(store => !empty[store]) || [];
  return { holds, text: [...lines, ...(nothing ? [] : [pl ? 'Tego nie można cofnąć.' : 'This cannot be undone.'])].join('\n\n'), button };
}
const _PURGE_NAME_LIMIT = 2048;
const _PURGE_EXCLUSIONS = new Set(['ha-purge-cache-support-dismissed', 'purge-cache-tips-v1.0.0', 'purge-cache-help-open-v1']);

/**
 * Standalone Purge Cache card
 * Tool for clearing browser cache, localStorage, service workers,
 * and force-reloading HA Tools scripts.
 *
 * Browser-local tools for the current Home Assistant origin.
 */

/* ===== HA Tools split — inline shared infrastructure ===== */
// Bento Design System CSS (inline copy — keeps tool standalone)
const HA_PURGE_CACHE_BENTO_CSS = `
/* ═══════════════════════════════════════════════
   HA Tools — Bento Design System v2.0 (Premium)
   ═══════════════════════════════════════════════ */

/* keyboard a11y */
:focus-visible { outline: 2px solid var(--bento-primary, #6366f1); outline-offset: 2px; border-radius: 3px; }

:host {
  /* Brand palette — diamond top, gradient-friendly */
  --bento-primary: #6366f1;
  --bento-primary-2: #8b5cf6;
  --bento-primary-3: #ec4899;
  --bento-primary-hover: #4f46e5;
  --bento-primary-light: rgba(99, 102, 241, 0.08);
  --bento-primary-glow: rgba(99, 102, 241, 0.35);
  --bento-success: #10B981;
  --bento-success-light: rgba(16, 185, 129, 0.10);
  --bento-success-border: rgba(16, 185, 129, 0.25);
  --bento-error: #EF4444;
  --bento-error-light: rgba(239, 68, 68, 0.10);
  --bento-error-border: rgba(239, 68, 68, 0.25);
  --bento-warning: #F59E0B;
  --bento-warning-light: rgba(245, 158, 11, 0.10);
  --bento-warning-border: rgba(245, 158, 11, 0.25);
  --bento-info: #06b6d4;
  --bento-info-light: rgba(6, 182, 212, 0.10);
  --bento-info-border: rgba(6, 182, 212, 0.25);

  /* Theme */
  --bento-bg:     var(--primary-background-color, #fafaf9);
  --bento-bg-2:   var(--card-background-color, #f5f5f4);
  --bento-card:   var(--card-background-color, #ffffff);
  --bento-glass:  rgba(255, 255, 255, 0.7);
  --bento-border: var(--divider-color, #e7e5e4);
  --bento-border-strong: rgba(0, 0, 0, 0.08);
  --bento-text:           var(--primary-text-color,   #0c0a09);
  --bento-text-secondary: var(--secondary-text-color, #57534e);
  --bento-text-muted:     var(--disabled-text-color,  #a8a29e);

  /* Radii */
  --bento-radius-xs: 8px;
  --bento-radius-sm: 12px;
  --bento-radius-md: 18px;
  --bento-radius-lg: 24px;
  --bento-radius-pill: 999px;

  /* Shadows — modern, layered */
  --bento-shadow-sm: 0 1px 2px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02);
  --bento-shadow-md: 0 4px 12px rgba(0,0,0,0.05), 0 2px 6px rgba(0,0,0,0.03);
  --bento-shadow-lg: 0 24px 48px -12px rgba(0,0,0,0.10), 0 12px 24px -8px rgba(0,0,0,0.05);
  --bento-shadow-glow: 0 0 0 1px rgba(99,102,241,0.15), 0 8px 32px -8px rgba(99,102,241,0.25);

  /* Gradients */
  --bento-grad-primary: linear-gradient(135deg, #6366f1, #8b5cf6);
  --bento-grad-rainbow: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #ec4899 100%);
  --bento-grad-success: linear-gradient(135deg, #10b981, #34d399);
  --bento-grad-error:   linear-gradient(135deg, #ef4444, #f87171);
  --bento-grad-warning: linear-gradient(135deg, #f59e0b, #fbbf24);

  /* Motion */
  --bento-trans-fast: 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  --bento-trans:      0.25s cubic-bezier(0.4, 0, 0.2, 1);
  --bento-trans-slow: 0.4s cubic-bezier(0.4, 0, 0.2, 1);

  /* Typography */
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
  font-feature-settings: "cv11" 1, "ss01" 1;
  letter-spacing: -0.01em;
  display: block;
  color: var(--bento-text);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* ── Dark mode ───────────────────────────────── */
:host(.bento-dark) {
    --bento-bg:     var(--primary-background-color, #0a0a0f);
    --bento-bg-2:   var(--card-background-color,    #111119);
    --bento-card:   var(--card-background-color,    #16161f);
    --bento-glass:  rgba(22, 22, 31, 0.7);
    --bento-border: var(--divider-color,            #27272f);
    --bento-border-strong: rgba(255, 255, 255, 0.08);
    --bento-text:           var(--primary-text-color,   #fafaf9);
    --bento-text-secondary: var(--secondary-text-color, #d6d3d1);
    --bento-text-muted:     var(--disabled-text-color,  #78716c);
    --bento-primary:        var(--primary-color, #818cf8);
    --bento-primary-2:      #a78bfa;
    --bento-primary-3:      #f472b6;
    --bento-primary-light:  color-mix(in srgb, var(--primary-color, #818cf8) 12%, transparent);
    --bento-primary-glow:   rgba(129, 140, 248, 0.45);
    --bento-success: #34d399;
    --bento-success-light:  rgba(52, 211, 153, 0.12);
    --bento-success-border: rgba(52, 211, 153, 0.30);
    --bento-error:   #f87171;
    --bento-error-light:    rgba(248, 113, 113, 0.12);
    --bento-error-border:   rgba(248, 113, 113, 0.30);
    --bento-warning: #fbbf24;
    --bento-warning-light:  rgba(251, 191, 36, 0.12);
    --bento-warning-border: rgba(251, 191, 36, 0.30);
    --bento-info:    #22d3ee;
    --bento-info-light:     rgba(34, 211, 238, 0.12);
    --bento-info-border:    rgba(34, 211, 238, 0.30);
    --bento-shadow-sm: 0 1px 2px rgba(0,0,0,0.4);
    --bento-shadow-md: 0 4px 12px rgba(0,0,0,0.4), 0 2px 6px rgba(0,0,0,0.2);
    --bento-shadow-lg: 0 24px 48px -12px rgba(0,0,0,0.6), 0 12px 24px -8px rgba(0,0,0,0.3);
    --bento-shadow-glow: 0 0 0 1px rgba(129,140,248,0.2), 0 8px 32px -8px rgba(129,140,248,0.5);
    --bento-grad-primary: linear-gradient(135deg, #818cf8, #a78bfa);
    --bento-grad-rainbow: linear-gradient(135deg, #818cf8, #a78bfa 50%, #f472b6);
    color-scheme: dark !important;
  }
:host(.bento-dark) .card, :host(.bento-dark) .card-container, :host(.bento-dark) .main-card, :host(.bento-dark) .panel-card {
    background: var(--bento-card) !important; color: var(--bento-text) !important; border-color: var(--bento-border) !important;
  }
:host(.bento-dark) input, :host(.bento-dark) select, :host(.bento-dark) textarea { background: var(--bento-bg-2); color: var(--bento-text); border-color: var(--bento-border); }
:host(.bento-dark) table th { background: var(--bento-bg-2); color: var(--bento-text-secondary); border-color: var(--bento-border); }
:host(.bento-dark) table td { color: var(--bento-text); border-color: var(--bento-border); }
:host(.bento-dark) pre, :host(.bento-dark) code { background: #1e1e2e !important; color: #e2e8f0 !important; }

/* ── Reset & motion preferences ──────────────── */
* { box-sizing: border-box; }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0s !important; transition-duration: 0s !important; } }

/* ── Main Card Wrapper ───────────────────────── */
.card {
  background: var(--bento-card);
  border: 1px solid var(--bento-border);
  border-radius: var(--bento-radius-md);
  box-shadow: var(--bento-shadow-md);
  color: var(--bento-text);
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
  position: relative;
  transition: box-shadow var(--bento-trans), border-color var(--bento-trans);
}

/* ── Header ──────────────────────────────────── */
.header {
  padding: 20px 24px 0;
  display: flex; align-items: center; gap: 12px;
}
.header-icon { font-size: 24px; }
.header-title {
  font-size: 18px; font-weight: 700; letter-spacing: -0.02em;
  color: var(--bento-text);
}
.header-badge {
  margin-left: auto;
  background: var(--bento-grad-primary); color: #fff;
  font-size: 11px; padding: 4px 10px; border-radius: var(--bento-radius-pill);
  font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;
  box-shadow: 0 4px 14px -2px var(--bento-primary-glow);
}
.content { padding: 20px 24px 24px; }

/* ── Tabs (modern pill style) ────────────────── */
.tabs, .tab-bar, .tab-nav, .tab-header {
  display: flex !important; gap: 4px !important;
  padding: 4px !important;
  background: var(--bento-bg-2) !important;
  border-radius: var(--bento-radius-pill) !important;
  margin-bottom: 20px !important;
  overflow: visible !important;
  -webkit-overflow-scrolling: touch !important;
  flex-wrap: wrap !important; border-bottom: 0 !important;
  width: 100%; max-width: 100%; box-sizing: border-box;
}
.tab, .tab-btn, .tab-button, .dtab {
  padding: 8px 16px !important;
  border: none !important; background: transparent !important; cursor: pointer !important;
  font-size: 13px !important; font-weight: 600 !important;
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif)) !important;
  color: var(--bento-text-secondary) !important;
  border-radius: var(--bento-radius-pill) !important;
  margin-bottom: 0 !important;
  transition: all var(--bento-trans) !important;
  white-space: nowrap !important; flex: 1 1 auto !important; text-align: center !important; min-height: 40px !important;
  letter-spacing: -0.005em !important;
}
.tab:hover, .tab-btn:hover, .tab-button:hover, .dtab:hover {
  color: var(--bento-text) !important;
  background: var(--bento-card) !important;
}
.tab.active, .tab-btn.active, .tab-button.active, .dtab.active {
  background: var(--bento-card) !important;
  color: var(--bento-primary) !important;
  box-shadow: var(--bento-shadow-sm) !important;
  font-weight: 700 !important;
}
.tab-content { display: block; }
.tab-content.active { animation: bentoFadeIn 0.35s cubic-bezier(0.4, 0, 0.2, 1); }
@keyframes bentoFadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* ── Stat / KPI cards (premium) ──────────────── */
.stat-card, .stat-item, .metric-card, .kpi-card {
  background: var(--bento-bg-2) !important;
  border: 1px solid var(--bento-border) !important;
  border-radius: var(--bento-radius-sm) !important;
  padding: 18px !important;
  text-align: left !important;
  transition: transform var(--bento-trans), box-shadow var(--bento-trans), border-color var(--bento-trans);
  position: relative; overflow: hidden;
}
.stat-card::before, .metric-card::before, .kpi-card::before {
  content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px;
  background: var(--bento-grad-primary);
  opacity: 0; transition: opacity var(--bento-trans);
}
.stat-card:hover, .stat-item:hover, .metric-card:hover, .kpi-card:hover {
  transform: translateY(-2px); box-shadow: var(--bento-shadow-lg); border-color: var(--bento-primary-light);
}
.stat-card:hover::before, .metric-card:hover::before, .kpi-card:hover::before { opacity: 1; }
.stat-icon { font-size: 22px; margin-bottom: 6px; opacity: 0.85; }
.stat-value, .stat-val, .metric-value, .kpi-val {
  font-size: 26px; font-weight: 800; line-height: 1.1;
  letter-spacing: -0.02em; color: var(--bento-text);
  font-feature-settings: "tnum" 1;
}
.stat-label, .stat-lbl, .metric-label, .kpi-lbl {
  font-size: 11px; color: var(--bento-text-secondary);
  margin-top: 4px; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600;
}
.stat-num {
  font-size: 24px; font-weight: 800; color: var(--bento-primary);
  font-feature-settings: "tnum" 1; letter-spacing: -0.02em;
}
.stat-sub { font-size: 12px; color: var(--bento-text-muted); font-weight: 500; }

/* ── Overview grid ───────────────────────────── */
.overview-grid, .stats-grid, .summary-grid, .stat-cards, .kpi-grid, .metrics-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px; margin-bottom: 20px;
}

/* ── Section headers ─────────────────────────── */
.section-header, .section-title {
  display: flex; align-items: center; justify-content: space-between;
  position: relative; padding-left: 12px;
  font-size: 12px; font-weight: 700; color: var(--bento-text-secondary);
  text-transform: uppercase; letter-spacing: 0.08em;
  margin: 16px 0 10px;
}
.section-header::before, .section-title::before {
  content: ""; width: 4px; height: 4px; border-radius: 50%; background: var(--bento-primary);
  position: absolute; left: 0; top: 50%; transform: translateY(-50%); flex-shrink: 0;
}

/* ── Loading / Empty / Info ──────────────────── */
.loading-bar {
  height: 3px; border-radius: var(--bento-radius-pill);
  background: linear-gradient(90deg, var(--bento-primary), var(--bento-primary-2), transparent);
  background-size: 200% 100%;
  animation: bentoLoad 1.5s linear infinite; margin-bottom: 12px;
}
@keyframes bentoLoad { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

.empty-state, .no-data, .no-results {
  text-align: center; color: var(--bento-text-secondary);
  padding: 40px 20px; font-size: 14px;
  background: var(--bento-bg-2); border-radius: var(--bento-radius-md);
  border: 1px dashed var(--bento-border);
}
.info-note, .tip-box {
  font-size: 13px; color: var(--bento-text-secondary);
  background: var(--bento-primary-light);
  border-radius: var(--bento-radius-sm); padding: 12px 14px;
  border-left: 3px solid var(--bento-primary); margin-top: 12px;
  line-height: 1.55;
}
.last-updated {
  font-size: 11px; color: var(--bento-text-muted);
  text-align: right; margin-top: 12px; font-feature-settings: "tnum" 1;
}

/* ── Buttons (premium) ───────────────────────── */
.refresh-btn {
  background: var(--bento-bg-2); border: 1px solid var(--bento-border);
  border-radius: var(--bento-radius-pill); padding: 6px 14px;
  font-size: 12px; color: var(--bento-text-secondary);
  cursor: pointer; font-weight: 600; transition: all var(--bento-trans);
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
}
.refresh-btn:hover {
  background: var(--bento-card); color: var(--bento-primary);
  border-color: var(--bento-primary); transform: translateY(-1px);
  box-shadow: var(--bento-shadow-sm);
}
.toggle-btn, .action-btn {
  background: var(--bento-grad-primary); border: none;
  border-radius: var(--bento-radius-xs); padding: 8px 16px;
  font-size: 13px; color: #fff; cursor: pointer; font-weight: 600;
  transition: all var(--bento-trans); font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
  letter-spacing: -0.005em;
  box-shadow: 0 4px 12px -2px var(--bento-primary-glow);
}
.toggle-btn:hover, .action-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px -4px var(--bento-primary-glow);
}
.send-btn, .btn-primary {
  width: 100%;
  background: var(--bento-grad-primary); color: #fff;
  border: none; border-radius: var(--bento-radius-sm);
  padding: 12px 20px; font-size: 14px; font-weight: 700;
  cursor: pointer; font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
  letter-spacing: -0.01em;
  transition: all var(--bento-trans);
  box-shadow: 0 4px 14px -2px var(--bento-primary-glow);
}
.send-btn:hover, .btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px -6px var(--bento-primary-glow);
}
.send-btn:active, .btn-primary:active { transform: translateY(0); }
.send-btn:disabled, .btn-primary:disabled {
  opacity: 0.5; cursor: not-allowed; transform: none; box-shadow: none;
}

/* ── Badges / Status (modern pill) ───────────── */
.badge, .status-badge, .tag, .chip {
  padding: 4px 12px; border-radius: var(--bento-radius-pill);
  font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;
  letter-spacing: 0.04em; text-transform: uppercase;
  border: 1px solid;
}
.badge-ok, .badge-success { background: var(--bento-success-light); color: var(--bento-success); border-color: var(--bento-success-border); }
.badge-er, .badge-error   { background: var(--bento-error-light);   color: var(--bento-error);   border-color: var(--bento-error-border); }
.badge-warn, .badge-warning { background: var(--bento-warning-light); color: var(--bento-warning); border-color: var(--bento-warning-border); }
.badge-info { background: var(--bento-info-light); color: var(--bento-info); border-color: var(--bento-info-border); }

.count-badge {
  font-size: 11px; font-weight: 700; padding: 3px 10px;
  border-radius: var(--bento-radius-pill); display: inline-flex; align-items: center;
  font-feature-settings: "tnum" 1;
}
.error-badge { background: var(--bento-error-light); color: var(--bento-error); border: 1px solid var(--bento-error-border); }
.warn-badge  { background: var(--bento-warning-light); color: var(--bento-warning); border: 1px solid var(--bento-warning-border); }
.info-badge  { background: var(--bento-primary-light); color: var(--bento-primary); border: 1px solid var(--bento-border); }
.ok-badge    { background: var(--bento-success-light); color: var(--bento-success); border: 1px solid var(--bento-success-border); }

/* ── Tables (modern) ─────────────────────────── */
table { width: 100%; border-collapse: separate; border-spacing: 0; }
th {
  background: var(--bento-bg-2); color: var(--bento-text-secondary);
  font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
  padding: 12px 16px; text-align: left;
  border-bottom: 1px solid var(--bento-border);
}
th:first-child { border-top-left-radius: var(--bento-radius-sm); }
th:last-child  { border-top-right-radius: var(--bento-radius-sm); }
td {
  padding: 14px 16px; border-bottom: 1px solid var(--bento-border);
  color: var(--bento-text); font-size: 13px;
}
tr { transition: background var(--bento-trans-fast); }
tr:hover td { background: var(--bento-primary-light); }
tr:last-child td { border-bottom: 0; }

/* ── Forms / Inputs ──────────────────────────── */
input, select, textarea {
  padding: 10px 14px; border: 1.5px solid var(--bento-border);
  border-radius: var(--bento-radius-xs);
  background: var(--bento-card); color: var(--bento-text);
  font-size: 14px; font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
  transition: all var(--bento-trans); outline: none;
  letter-spacing: -0.005em;
}
input:focus, select:focus, textarea:focus {
  border-color: var(--bento-primary);
  box-shadow: 0 0 0 4px var(--bento-primary-light);
}
input::placeholder, textarea::placeholder { color: var(--bento-text-muted); }

/* ── Code blocks ─────────────────────────────── */
code {
  background: var(--bento-bg-2); padding: 2px 6px;
  border-radius: 4px; font-size: 12px;
  font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  border: 1px solid var(--bento-border);
}
pre {
  background: #1e1e2e; color: #e2e8f0;
  padding: 16px; border-radius: var(--bento-radius-sm);
  font-size: 12.5px; overflow-x: auto; line-height: 1.65;
  white-space: pre-wrap; word-break: break-word;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  box-shadow: var(--bento-shadow-md);
}

/* ── Grid layouts ────────────────────────────── */
.schedule-grid, .send-grid {
  display: grid; grid-template-columns: 1fr 1fr; gap: 12px;
}
.schedule-card, .send-card, .info-card {
  background: var(--bento-bg-2); border: 1px solid var(--bento-border);
  border-radius: var(--bento-radius-sm); padding: 16px;
  transition: all var(--bento-trans);
}
.schedule-card:hover, .send-card:hover, .info-card:hover {
  border-color: var(--bento-primary-light); transform: translateY(-1px);
  box-shadow: var(--bento-shadow-md);
}

/* ── Log entries ─────────────────────────────── */
.log-entry {
  display: flex; flex-wrap: wrap; align-items: flex-start;
  gap: 4px 8px; padding: 10px 12px;
  border-radius: var(--bento-radius-sm); margin-bottom: 6px;
  font-size: 12.5px; min-width: 0; overflow: hidden;
  border: 1px solid transparent; transition: all var(--bento-trans-fast);
}
.error-entry { background: var(--bento-error-light); border-color: var(--bento-error-border); }
.warn-entry  { background: var(--bento-warning-light); border-color: var(--bento-warning-border); }
.log-time { color: var(--bento-text-muted); font-feature-settings: "tnum" 1; flex-shrink: 0; font-family: "JetBrains Mono", monospace; }
.log-domain {
  font-weight: 700; flex-shrink: 1; min-width: 0; max-width: 100%;
  overflow: hidden; text-overflow: ellipsis; word-break: break-all;
}
.error-domain { color: var(--bento-error); }
.warn-domain  { color: var(--bento-warning); }
.log-msg {
  color: var(--bento-text-secondary); flex-basis: 100%;
  word-break: break-word; overflow-wrap: anywhere;
  white-space: pre-wrap; min-width: 0; line-height: 1.55;
}

/* ── Send status ─────────────────────────────── */
.send-status {
  padding: 12px 16px; border-radius: var(--bento-radius-sm);
  margin-top: 14px; font-size: 13px; font-weight: 600;
  text-align: center; letter-spacing: -0.005em;
  border: 1px solid;
}
.send-status.sending { background: var(--bento-primary-light); color: var(--bento-primary); border-color: var(--bento-border); }
.send-status.success { background: var(--bento-success-light); color: var(--bento-success); border-color: var(--bento-success-border); }
.send-status.error   { background: var(--bento-error-light);   color: var(--bento-error);   border-color: var(--bento-error-border); }

/* ── Scrollbar ───────────────────────────────── */
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--bento-border); border-radius: var(--bento-radius-pill); border: 2px solid transparent; background-clip: content-box; }
::-webkit-scrollbar-thumb:hover { background: var(--bento-text-muted); background-clip: content-box; }

/* ── Animations ──────────────────────────────── */
@keyframes bentoSpin  { to { transform: rotate(360deg); } }
@keyframes bentoPulse { 0%,100% { opacity: 1; } 50% { opacity: .5; } }
@keyframes bentoSlideIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@keyframes bentoStaggerIn { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

/* Apply stagger to grids of stat-cards */
.stats-grid > *, .overview-grid > *, .summary-grid > * {
  animation: bentoStaggerIn 0.35s cubic-bezier(0.4, 0, 0.2, 1) both;
}
.stats-grid > *:nth-child(1)  { animation-delay: 0.02s; }
.stats-grid > *:nth-child(2)  { animation-delay: 0.06s; }
.stats-grid > *:nth-child(3)  { animation-delay: 0.10s; }
.stats-grid > *:nth-child(4)  { animation-delay: 0.14s; }
.stats-grid > *:nth-child(5)  { animation-delay: 0.18s; }
.stats-grid > *:nth-child(6)  { animation-delay: 0.22s; }

/* ── Mobile — 768 px ─────────────────────────── */
@media (max-width: 768px) {
  .content { padding: 16px; }
  .header { padding: 16px 16px 0; }
  .tabs { gap: 2px !important; padding: 3px !important; }
  .tab, .tab-button, .tab-btn { padding: 6px 12px !important; font-size: 12px !important; }
  .overview-grid, .stats-grid, .summary-grid, .stat-cards, .kpi-grid, .metrics-grid {
    grid-template-columns: repeat(2, 1fr); gap: 10px;
  }
  .stat-value, .stat-val, .kpi-val, .metric-val { font-size: 22px; }
  .stat-label, .stat-lbl, .kpi-lbl, .metric-lbl { font-size: 10px; }
  .send-grid, .schedule-grid { grid-template-columns: 1fr; }
  .log-entry { flex-wrap: wrap; gap: 2px 6px; padding: 8px 10px; }
  .log-domain { max-width: 60%; font-size: 11.5px; }
  .log-msg { flex-basis: 100%; max-width: 100%; font-size: 11.5px; }
  pre { padding: 12px; font-size: 11.5px; }
  h2 { font-size: 18px; }
  h3 { font-size: 15px; }
  table { font-size: 12.5px; }
  th, td { padding: 10px 12px; }
}
@media (max-width: 480px) {
  .tabs { gap: 1px !important; padding: 2px !important; }
  .tab, .tab-button, .tab-btn { padding: 5px 10px !important; font-size: 11px !important; }
  .overview-grid, .stats-grid, .summary-grid { grid-template-columns: 1fr 1fr; }
  .stat-value, .stat-val, .kpi-val { font-size: 18px; }
}
`;
const _esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// Card-owned support footer. Never mutates document or foreign cards.
const _LOCAL_SUPPORT_KEY = 'ha-purge-cache-support-dismissed';
const _LOCAL_DONATE_HTML = '<div class="donate-section" data-source="own-card" style="margin:8px 0 0;padding:4px 0;background:none;border:0;box-shadow:none;min-height:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex-direction:row;justify-content:flex-start;text-align:left"><a href="https://buymeacoffee.com/macsiem" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;min-width:44px;min-height:44px;font-size:12px;color:var(--secondary-text-color,#64748b);font-weight:400;text-decoration:underline">Optional support for HA Tools</a><button type="button" class="support-dismiss" aria-label="Dismiss support link" style="margin-left:auto;padding:2px 6px;min-height:44px;min-width:44px;line-height:1;border:0;background:none;color:var(--secondary-text-color,#64748b);cursor:pointer">×</button></div>';
function _localSupportDismissed() { try { return localStorage.getItem(_LOCAL_SUPPORT_KEY) === '1'; } catch (_) { return false; } }
function _bindLocalSupportDismiss(root) { root.querySelector('.support-dismiss')?.addEventListener('click', () => { try { localStorage.setItem(_LOCAL_SUPPORT_KEY, '1'); } catch (_) {} root.querySelector('.donate-section[data-source="own-card"]')?.remove(); }); }
/* ============================================================ */

// Provenance: ha-tools-shared shared/ha-tools-card-layout.js 1.0.3 SHA256 45e4c96468c05c4225e7baae58ec27b3c5b5a34ce98ee563c569f4849acfed14
// BEGIN VENDORED ha-tools-card-layout.js
// HA Tools card layout DB1 1.0.3 (ha-tools-shared shared/ha-tools-card-layout.js):
// variants, sections grid, appearance, tap/hold/double actions, small-card
// summary rendering, full-card dialog, ha-form editor schema and guarded
// registration. Vendored inside each consumer's closure, never a window API.
//
// Contract for consumers (one card):
//   const L = createCardLayoutV1();
//   setConfig(raw)      { this._raw = raw; this._layout = L.normalizeCardLayoutConfig(raw, SPEC); }
//   getGridOptions()    { return L.cardGridOptions(this._layout, SPEC); }
//   getCardSize()       { return L.cardSize(this._layout, SPEC); }
//   render small        root.innerHTML = `<style>${L.layoutCss}</style>` +
//                         L.renderSummary(this._layout, SPEC.summary(hass, this._layout), esc);
//                       L.bindCardActions(root.querySelector('[data-hat-open]'), {
//                         tap: () => L.fireTapAction(this, L.tapAction(this._layout), {tagName, config: L.fullConfigFor(this._raw), hass}),
//                         hold: ..., doubleTap: ... });
//   full card         reads showTitle(config): false inside the full-card dialog, where
//                       only the card's own title text is hidden (actions, status stay).
//   `variant` absent (normalized.variant === null) means the tool's own legacy
//   rendering and SPEC.fullGrid: existing YAML must render exactly as before.
//   Persist the raw config; the normalized object is runtime-only.
function createCardLayoutV1() {
  // Not named VERSION: frontend publish checks take a plugin's own version from
  // a version constant of that name in the asset, and this module is vendored into plugins.
  const LAYOUT_VERSION = '1.0.3';
  const VARIANTS = ['button', 'tile', 'compact', 'full'];
  const TAP_KINDS = ['full', 'more-info', 'navigate'];
  const GESTURE_KINDS = ['none', 'full', 'more-info', 'navigate'];
  const APPEARANCES = ['card', 'flat', 'pill'];
  const ACCENTS = ['state', 'theme'];
  const STATES = ['ok', 'warn', 'error', 'idle'];
  const BOOLEANS = ['show_header', 'show_help', 'show_support', 'show_icon', 'show_name', 'show_state'];
  const MAX_QUICK_ACTIONS = 3;
  const BASE_DEFAULTS = {show_header:true, show_help:true, show_support:true, show_icon:true, show_name:true,
    show_state:true, appearance:'card', accent:'state', tap_target:'full', hold_action:'none', double_tap_action:'none'};
  const GRID = {
    button: {columns:6, rows:1, min_columns:3, min_rows:1, max_rows:1},
    tile: {columns:6, rows:1, min_columns:3, min_rows:1, max_rows:2},
    compact: {columns:12, rows:'auto', min_rows:2, min_columns:6},
  };
  const DEFAULT_FULL_GRID = {columns:12, min_rows:3, min_columns:6};
  // Shared by layoutCss and estimateRows: every text line is nowrap+ellipsis
  // and actions never wrap, so heights do not depend on the card width.
  const METRICS = {row:56, gap:8, pad:8, icon:36, line:20, small:16, action:36, lineGap:4};
  // Button and tile wider than 140 px follow Bubble Card's button (measured on
  // a live dashboard): 42 px icon circle, 24 px glyph, 10 px to the text, 13/18
  // name, 12/18 state at 70 % opacity, 16 px after the text.
  const BUTTON = {icon:42, glyph:24, textGap:10, name:13, state:12, line:18, end:16, stateOpacity:0.7};
  const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;
  const ICON = /^[a-z0-9-]+:[a-z0-9-]+$/;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const copy = value => Array.isArray(value) ? value.map(copy) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)])) : value;
  const label = (value, language) => {
    if (value && typeof value === 'object') return String(String(language).startsWith('pl') ? value.pl ?? value.en ?? '' : value.en ?? value.pl ?? '');
    return value == null ? '' : String(value);
  };
  const validPath = value => typeof value === 'string' && value.length <= 512 && /^\/(?!\/)[^\s\\\u0000-\u001f\u007f]*$/.test(value);

  // ---- spec ---------------------------------------------------------------
  function checkSpec(spec = {}) {
    if (!spec || typeof spec !== 'object') throw new TypeError('card layout spec must be an object');
    const tabs = spec.tabs || [];
    if (!Array.isArray(tabs) || new Set(tabs).size !== tabs.length || tabs.some(id => typeof id !== 'string' || !id)) throw new TypeError('spec.tabs must be unique tab ids');
    if (spec.defaultTab !== undefined && !tabs.includes(spec.defaultTab)) throw new TypeError('spec.defaultTab must be one of spec.tabs');
    const variants = spec.variants || VARIANTS;
    if (!Array.isArray(variants) || !variants.length || variants.some(v => !VARIANTS.includes(v))) throw new TypeError('spec.variants must be a subset of ' + VARIANTS.join(', '));
    const quick = spec.quickActions || [];
    if (!Array.isArray(quick) || new Set(quick.map(a => a?.id)).size !== quick.length || quick.some(a => typeof a?.id !== 'string' || !a.id)) throw new TypeError('spec.quickActions must have unique ids');
    for (const [key, scope] of Object.entries(spec.scope || {})) {
      if (!['entity', 'area', 'select', 'text'].includes(scope?.selector)) throw new TypeError(`spec.scope.${key}.selector must be entity / area / select / text`);
      if (scope.selector === 'select' && !Array.isArray(scope.options)) throw new TypeError(`spec.scope.${key}.options must be a list`);
    }
    return {tabs, variants, quick, defaults:{...BASE_DEFAULTS, ...(spec.defaults || {})}, lenient:new Set(spec.lenientKeys || [])};
  }
  const defaultQuickActions = s => s.quick.filter(a => a.default === true).map(a => a.id).slice(0, MAX_QUICK_ACTIONS);
  const defaultTabFor = (spec, visible) => spec.defaultTab !== undefined && visible.includes(spec.defaultTab) ? spec.defaultTab : visible[0];

  // ---- normalization ------------------------------------------------------
  // Throws only for keys this module introduces. Keys listed in
  // spec.lenientKeys existed in the tool before DB1: an invalid value falls
  // back to the default exactly as the tool tolerated it. `title` never throws.
  function normalizeCardLayoutConfig(config, spec = {}) {
    if (config === undefined) config = {};
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid configuration: expected an object');
    const s = checkSpec(spec);
    const out = {...config};
    const fail = (key, message) => { if (!s.lenient.has(key)) throw new Error(`${key}: ${message}`); return undefined; };
    const given = key => own(config, key) && config[key] !== undefined;

    // Variant. compact:true is the legacy flag; spec.legacyCompact keeps the
    // tool's old compact rendering (variant stays null, config.compact passes through).
    let variant = null;
    if (given('variant')) {
      variant = s.variants.includes(config.variant) ? config.variant : fail('variant', `expected one of ${s.variants.join(' / ')}`) ?? null;
    } else if (config.compact === true && !spec.legacyCompact && s.variants.includes('compact')) variant = 'compact';
    out.variant = variant;

    for (const key of BOOLEANS) out[key] = given(key) ? (typeof config[key] === 'boolean' ? config[key] : fail(key, 'expected true or false') ?? s.defaults[key]) : s.defaults[key];
    out.appearance = given('appearance') ? (APPEARANCES.includes(config.appearance) ? config.appearance : fail('appearance', 'expected card / flat / pill') ?? s.defaults.appearance) : s.defaults.appearance;
    out.accent = given('accent') ? (ACCENTS.includes(config.accent) ? config.accent : fail('accent', 'expected state / theme') ?? s.defaults.accent) : s.defaults.accent;
    if (given('icon') && !(typeof config.icon === 'string' && ICON.test(config.icon))) { fail('icon', 'expected an icon such as mdi:shield'); delete out.icon; }
    if (given('name') && typeof config.name !== 'string') { fail('name', 'expected text'); delete out.name; }
    if (given('title') && typeof config.title !== 'string' && typeof config.title !== 'number') delete out.title;

    // Entity and path used by tap/hold/double. spec.entityKey names a legacy
    // key (EO: `entity`) read when tap_entity is absent.
    const entity = given('tap_entity') ? config.tap_entity : spec.entityKey && given(spec.entityKey) ? config[spec.entityKey] : undefined;
    out.tap_entity = null;
    if (entity !== undefined) {
      if (typeof entity === 'string' && ENTITY_ID.test(entity)) out.tap_entity = entity;
      else if (given('tap_entity')) fail('tap_entity', 'expected an entity id such as sensor.example');
    }
    out.navigation_path = null;
    if (given('navigation_path')) {
      if (validPath(config.navigation_path)) out.navigation_path = config.navigation_path;
      else fail('navigation_path', 'expected a Home Assistant path starting with a single /');
    }
    const gesture = (key, kinds) => {
      if (!given(key)) return s.defaults[key];
      let value = config[key];
      if (typeof value === 'string' && value.startsWith('/') && kinds === TAP_KINDS) {
        // DH/Baby shipped `tap_target: /panel` before DB1.
        return validPath(value) ? {action:'navigate', navigation_path:value} : fail(key, 'path must start with a single /') ?? s.defaults[key];
      }
      if (typeof value === 'string' && spec.tapAliases && own(spec.tapAliases, value)) value = spec.tapAliases[value];
      if (typeof value === 'string') return kinds.includes(value) ? value : fail(key, `expected one of ${kinds.join(' / ')}`) ?? s.defaults[key];
      if (value && typeof value === 'object' && !Array.isArray(value) && kinds.includes(value.action)) {
        if (value.entity !== undefined && !(typeof value.entity === 'string' && ENTITY_ID.test(value.entity))) return fail(key, 'entity must be an entity id') ?? s.defaults[key];
        if (value.navigation_path !== undefined && !validPath(value.navigation_path)) return fail(key, 'navigation_path must start with a single /') ?? s.defaults[key];
        return {...value};
      }
      return fail(key, `expected one of ${kinds.join(' / ')}`) ?? s.defaults[key];
    };
    out.tap_target = gesture('tap_target', TAP_KINDS);
    out.hold_action = gesture('hold_action', GESTURE_KINDS);
    out.double_tap_action = gesture('double_tap_action', GESTURE_KINDS);
    for (const key of ['tap_target', 'hold_action', 'double_tap_action']) {
      const kind = typeof out[key] === 'string' ? out[key] : out[key].action;
      if (kind === 'more-info' && !(out[key].entity || out.tap_entity)) fail(key, 'more-info needs tap_entity');
      if (kind === 'navigate' && !(out[key].navigation_path || out.navigation_path)) fail(key, 'navigate needs navigation_path');
    }

    // Tabs exist only for tools that declare them; otherwise the keys pass through.
    if (s.tabs.length) {
      let visible = s.tabs;
      if (given('tabs')) {
        const tabs = config.tabs;
        if (Array.isArray(tabs) && tabs.length && new Set(tabs).size === tabs.length && tabs.every(id => s.tabs.includes(id))) visible = [...tabs];
        else fail('tabs', `expected a non-empty list of unique tabs from ${s.tabs.join(', ')}`);
      }
      out.tabs = visible;
      out.default_tab = defaultTabFor(spec, visible);
      if (given('default_tab')) {
        if (visible.includes(config.default_tab)) out.default_tab = config.default_tab;
        else fail('default_tab', `must be one of the visible tabs (${visible.join(', ')})`);
      }
    }

    if (s.quick.length) {
      out.quick_actions = defaultQuickActions(s);
      if (given('quick_actions')) {
        const ids = config.quick_actions, known = s.quick.map(a => a.id);
        if (Array.isArray(ids) && ids.length <= MAX_QUICK_ACTIONS && new Set(ids).size === ids.length && ids.every(id => known.includes(id))) out.quick_actions = [...ids];
        else fail('quick_actions', `expected up to ${MAX_QUICK_ACTIONS} unique actions from ${known.join(', ')}`);
      }
    }

    for (const [key, scope] of Object.entries(spec.scope || {})) {
      if (!given(key)) continue;
      const value = config[key], list = Array.isArray(value) ? value : [value];
      const ok = (scope.multiple ? Array.isArray(value) : !Array.isArray(value)) && list.every(item =>
        scope.selector === 'entity' ? typeof item === 'string' && ENTITY_ID.test(item) && (!scope.domain || item.startsWith(scope.domain + '.'))
          : scope.selector === 'select' ? scope.options.some(option => (option?.value ?? option) === item)
            : typeof item === 'string' && item.length > 0);
      // A lenient (pre-DB1) scope key keeps the tool's own handling of its value.
      if (!ok) fail(key, `invalid ${scope.selector}${scope.multiple ? ' list' : ''}`);
    }
    return out;
  }

  // ---- grid ---------------------------------------------------------------
  function cardGridOptions(normalized, spec = {}, state = {}) {
    const variant = normalized?.variant ?? null;
    if (state.expanded !== true && GRID[variant]) return {...GRID[variant]};
    if (variant === null && normalized?.compact === true && spec.legacyCompact?.grid) return {...spec.legacyCompact.grid};
    return {...(spec.fullGrid || DEFAULT_FULL_GRID)};
  }
  function cardSize(normalized, spec = {}, state = {}) {
    const variant = normalized?.variant ?? null;
    if (state.expanded !== true && (variant === 'button' || variant === 'tile')) return 1;
    if (state.expanded !== true && variant === 'compact') return spec.compactCardSize ?? 3;
    if (variant === null && normalized?.compact === true && spec.legacyCompact?.cardSize) return spec.legacyCompact.cardSize;
    return spec.fullCardSize ?? 6;
  }
  // Rows the small variant needs in a sections grid (56 px rows, 8 px gaps).
  function estimateRows(variant, shape = {}) {
    const m = METRICS;
    let height;
    if (variant === 'button' || variant === 'tile') height = m.row;
    else if (variant === 'compact') {
      height = m.pad * 2 + m.icon;
      if (shape.secondary) height += m.lineGap + m.line;
      if (Math.min(shape.actions || 0, MAX_QUICK_ACTIONS) > 0) height += m.lineGap + m.action;
    } else return null;
    return Math.max(1, Math.ceil((height + m.gap) / (m.row + m.gap)));
  }

  // ---- actions ------------------------------------------------------------
  // Descriptor: {kind:'open-full'|'more-info'|'navigate'|'none', entityId?, path?}
  function tapAction(normalized, which = 'tap') {
    const key = which === 'hold' ? 'hold_action' : which === 'double_tap' ? 'double_tap_action' : 'tap_target';
    const value = normalized?.[key] ?? (key === 'tap_target' ? 'full' : 'none');
    const kind = typeof value === 'string' ? value : value?.action;
    if (kind === 'more-info') {
      const entityId = value?.entity || normalized.tap_entity;
      return entityId ? {kind:'more-info', entityId} : {kind:'none'};
    }
    if (kind === 'navigate') {
      const path = value?.navigation_path || normalized.navigation_path;
      return validPath(path) ? {kind:'navigate', path} : {kind:'none'};
    }
    if (kind === 'full') return {kind:'open-full'};
    return {kind:'none'};
  }
  // Dispatches HA's own frontend events; never calls services. Returns true
  // when handled. 'open-full' needs fullCard = {tagName, config, hass?, title?, language?};
  // the dialog title is the small card's name, title or tool name (displayNameFor).
  function fireTapAction(host, descriptor, fullCard) {
    const win = host?.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!win || !descriptor) return false;
    const Custom = win.CustomEvent || (typeof CustomEvent !== 'undefined' ? CustomEvent : null);
    if (descriptor.kind === 'more-info' && typeof descriptor.entityId === 'string' && ENTITY_ID.test(descriptor.entityId)) {
      host.dispatchEvent(new Custom('hass-more-info', {detail:{entityId:descriptor.entityId}, bubbles:true, composed:true}));
      return true;
    }
    if (descriptor.kind === 'navigate' && validPath(descriptor.path)) {
      win.history.pushState(null, '', descriptor.path);
      win.dispatchEvent(new Custom('location-changed', {detail:{replace:false}}));
      return true;
    }
    if (descriptor.kind === 'open-full' && fullCard?.tagName) return !!openFullCardDialog(host, fullCard.tagName, fullCard.config, fullCard);
    return false;
  }
  // Pointer, click and keyboard (Enter/Space) on the [data-hat-open] element.
  // Without a doubleTap handler a tap fires immediately.
  function bindCardActions(element, handlers = {}, options = {}) {
    const holdMs = options.holdMs ?? 500, doubleMs = options.doubleMs ?? 250;
    let holdTimer = null, tapTimer = null, held = false;
    const clearHold = () => { if (holdTimer !== null) clearTimeout(holdTimer); holdTimer = null; };
    const tap = () => {
      if (!handlers.doubleTap) { handlers.tap?.(); return; }
      if (tapTimer !== null) { clearTimeout(tapTimer); tapTimer = null; handlers.doubleTap(); return; }
      tapTimer = setTimeout(() => { tapTimer = null; handlers.tap?.(); }, doubleMs);
    };
    const down = event => {
      if (!handlers.hold || (event.button !== undefined && event.button !== 0)) return;
      held = false; clearHold();
      holdTimer = setTimeout(() => { holdTimer = null; held = true; handlers.hold(); }, holdMs);
    };
    const click = event => { clearHold(); if (held) { held = false; event.preventDefault?.(); return; } tap(); };
    const key = event => {
      if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault?.(); handlers.tap?.();
    };
    const menu = event => { if (handlers.hold) event.preventDefault?.(); };
    const listeners = [['pointerdown', down], ['pointerup', clearHold], ['pointercancel', clearHold], ['pointerleave', clearHold], ['click', click], ['keydown', key], ['contextmenu', menu]];
    for (const [type, fn] of listeners) element.addEventListener(type, fn);
    return () => { clearHold(); if (tapTimer !== null) clearTimeout(tapTimer); tapTimer = null; for (const [type, fn] of listeners) element.removeEventListener(type, fn); };
  }
  // The config given to the full card inside the dialog: same tool settings,
  // full layout, no small-card keys (prevents a dialog opening a dialog).
  // The dialog header already shows the title, so show_title: false asks the
  // card to hide only its own title text; its header actions and status stay.
  // show_header is never set here: an explicit value in the YAML passes through.
  // A card that ignores show_title shows the title twice, which is harmless.
  function fullConfigFor(config = {}) {
    const out = copy(config);
    for (const key of ['compact', 'tap_target', 'tap_entity', 'navigation_path', 'hold_action', 'double_tap_action', 'appearance', 'accent', 'show_icon', 'show_name', 'show_state', 'icon', 'name', 'quick_actions']) delete out[key];
    out.variant = 'full';
    out.show_title = config?.show_title === true;
    return out;
  }
  // Whether a card shows its own title text (false only for show_title: false).
  const showTitle = config => config?.show_title !== false;
  // The full-card dialog title of a small card: its `name`, then its `title`,
  // then the tool's name, as renderSummary writes it on the [data-hat-open]
  // element; '' when absent.
  function displayNameFor(host) {
    const el = host?.shadowRoot?.querySelector?.('[data-hat-open][data-hat-name]');
    return el ? el.getAttribute('data-hat-name') || '' : '';
  }

  // ---- full card dialog ---------------------------------------------------
  const DIALOG_TAG = 'ha-tools-full-card-dialog-v1';
  // Behaviour revision of the dialog element. A window defines the element
  // once; when an older bundle defined it first, this copy uses its own tag
  // (DIALOG_TAG-r<revision>) instead of the older behaviour.
  const DIALOG_REVISION = 2;
  const DIALOG_CSS = `:host{position:fixed;inset:0;z-index:8;pointer-events:none}
dialog{pointer-events:auto;box-sizing:border-box;inline-size:min(calc(100vw - 32px),960px);max-inline-size:none;max-block-size:calc(100dvh - 32px);padding:0;border:var(--ha-card-border-width,1px) solid var(--ha-card-border-color,var(--divider-color,#e0e0e0));border-radius:var(--ha-dialog-border-radius,var(--ha-card-border-radius,12px));background:var(--ha-dialog-surface-background,var(--card-background-color,#fff));color:var(--primary-text-color,#212121);overflow:hidden;display:flex;flex-direction:column}
dialog:not([open]){display:none}
dialog::backdrop{background:var(--ha-dialog-scrim-color,var(--dialog-backdrop-color,rgba(0,0,0,.32)))}
header{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 16px;border-block-end:1px solid var(--divider-color,#e0e0e0)}
h2{flex:1;min-inline-size:0;margin:0;font-size:18px;line-height:24px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button{display:grid;place-items:center;inline-size:44px;block-size:44px;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font:inherit;cursor:pointer}
button:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:2px}
.body{overflow:auto;overscroll-behavior:contain;padding:8px;min-block-size:0}
[data-hat-guard]{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;opacity:0}
@media (max-width:599px){dialog{inline-size:100vw;block-size:100dvh;max-block-size:100dvh;margin:0;border:0;border-radius:0}}`;
  // Sequential focus order of a subtree, across open shadow roots and slots
  // (flat tree order). Hidden, disabled and inert elements are skipped.
  function tabbableElements(root) {
    const out = [];
    const visible = el => typeof el.checkVisibility === 'function' ? el.checkVisibility({visibilityProperty:true, checkVisibilityCSS:true}) : el.getClientRects?.().length > 0;
    const tabbable = el => el.tabIndex >= 0 && el.disabled !== true && !el.matches?.(':disabled') && !el.inert && !el.hasAttribute?.('data-hat-guard') && visible(el);
    const children = node => {
      if (node.shadowRoot) return [...node.shadowRoot.children];
      if (node.localName === 'slot' && typeof node.assignedElements === 'function') {
        const assigned = node.assignedElements({flatten:true});
        if (assigned.length) return assigned;
      }
      return [...(node.children || [])];
    };
    const visit = node => { for (const el of children(node)) { if (el.inert) continue; if (tabbable(el)) out.push(el); visit(el); } };
    visit(root);
    return out;
  }
  // Where Tab / Shift+Tab must move focus so it never leaves the modal dialog;
  // null lets the browser move it. `inside` = focus is in the dialog,
  // `active` = the deepest focused element, `list` = tabbableElements(dialog).
  function tabTrapTarget({shift = false, inside = true, active = null, list = []} = {}) {
    if (!list.length) return null;
    const first = list[0], last = list[list.length - 1];
    if (!inside) return shift ? last : first;
    if (!shift && active === last) return first;
    if (shift && active === first) return last;
    return null;
  }
  // Where focus goes when the dialog closes: the opener while it is still in
  // the page; after the small card re-rendered (opener replaced), the
  // [data-hat-open] element of the same card, then the card itself.
  function returnTarget(opener, host) {
    if (opener?.isConnected) return opener;
    if (!host?.isConnected) return null;
    const open = host.shadowRoot?.querySelector?.('[data-hat-open]');
    return open?.isConnected ? open : host;
  }
  // Focused elements from the document down through open shadow roots.
  function activeChain(doc) {
    const chain = [];
    for (let a = doc.activeElement; a; a = a.shadowRoot?.activeElement) chain.push(a);
    return chain;
  }
  // True when `el` sits inside an open modal <dialog> other than `own`.
  function inOtherModal(el, own) {
    for (let n = el; n; n = n.parentNode || n.host) if (n !== own && n.localName === 'dialog' && n.matches?.(':modal')) return true;
    return false;
  }
  // Defined once per window, whichever bundle loads first.
  function defineFullCardDialog(win) {
    const existing = win.customElements.get(DIALOG_TAG);
    if (existing && (existing.haToolsRevision || 0) >= DIALOG_REVISION) return DIALOG_TAG;
    const tag = existing ? `${DIALOG_TAG}-r${DIALOG_REVISION}` : DIALOG_TAG;
    if (win.customElements.get(tag)) return tag;
    win.customElements.define(tag, class extends win.HTMLElement {
      static get haToolsRevision() { return DIALOG_REVISION; }
      open({tagName, config, hass, title, language, opener, host}) {
        const doc = this.ownerDocument, view = doc.defaultView, pl = String(language || '').startsWith('pl');
        const root = this.shadowRoot || this.attachShadow({mode:'open'});
        root.innerHTML = `<style>${DIALOG_CSS}</style><dialog aria-labelledby="t" aria-modal="true"><header><h2 id="t"></h2><button type="button" data-close autofocus><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button></header><div class="body"></div><span data-hat-guard tabindex="0" aria-hidden="true"></span></dialog>`;
        root.querySelector('h2').textContent = title ? String(title) : '';
        const close = root.querySelector('[data-close]');
        close.setAttribute('aria-label', pl ? 'Zamknij' : 'Close');
        const card = doc.createElement(tagName);
        card.setConfig(copy(config || {}));
        if (hass) card.hass = hass;
        root.querySelector('.body').append(card);
        this._card = card; this._opener = opener || null; this._host = host || null;
        this._id = Math.random().toString(36).slice(2);
        this._popstate = () => { if (view.history.state?.haToolsFullCard !== this._id) this.close(true); };
        const dialog = root.querySelector('dialog');
        dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
        close.addEventListener('click', () => this.close());
        // Focus trap: Tab after the last control and Shift+Tab before the close
        // button wrap around, so focus never reaches the page or browser chrome.
        // A dialog Home Assistant opens on top (more-info from a row in the
        // full card) keeps its own focus; ours resumes when it closes.
        this._keydown = event => {
          if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
          const chain = activeChain(doc), active = chain[chain.length - 1] || null, inside = chain.includes(this);
          if (!inside && inOtherModal(active, dialog)) return;
          const target = tabTrapTarget({shift:event.shiftKey, inside, active, list:tabbableElements(dialog)});
          if (target) { event.preventDefault(); target.focus(); }
        };
        this._lastFocus = null;
        dialog.addEventListener('focusin', event => { this._lastFocus = event.composedPath()[0] || null; });
        this._dialogClosed = () => setTimeout(() => {
          if (!this._id) return;
          const chain = activeChain(doc), active = chain[chain.length - 1] || null;
          if (chain.includes(this) || inOtherModal(active, dialog)) return;
          (this._lastFocus?.isConnected ? this._lastFocus : close).focus({preventScroll:true});
        }, 0);
        // Navigation from inside the full card leaves the dialog behind.
        this._href = view.location.href;
        this._location = () => { if (view.location.href !== this._href) this.close(true); };
        root.querySelector('[data-hat-guard]').addEventListener('focus', () => close.focus());
        doc.addEventListener('keydown', this._keydown, true);
        view.history.pushState({...(view.history.state || {}), haToolsFullCard:this._id}, '', view.location.href);
        view.addEventListener('popstate', this._popstate);
        view.addEventListener('location-changed', this._location);
        view.addEventListener('dialog-closed', this._dialogClosed);
        dialog.showModal();
        this._setBackground(true);
        if (root.activeElement !== close) close.focus();
        return this;
      }
      // The page behind the modal is inert and hidden from assistive technology
      // while it is open; only what this dialog changed is restored. Mounted in
      // Home Assistant's root, that is the branch holding the page and the
      // opener plus the other body children; HA's own dialogs mounted beside
      // it stay usable, so more-info opened from the full card works.
      _backgroundTargets() {
        const doc = this.ownerDocument, mount = this.parentNode;
        const skip = el => el === this || el.inert || ['script', 'style', 'link', 'template', 'meta'].includes(el.localName);
        if (!mount || mount === doc.body) return [...doc.body.children].filter(el => !skip(el));
        let branch = null;
        for (let n = this._opener; n; n = n.parentNode || n.host) if (n.parentNode === mount) { branch = n; break; }
        return [...[...mount.children].filter(el => !skip(el) && (el === branch || el.localName === 'home-assistant-main')),
          ...[...doc.body.children].filter(el => el !== mount.host && !skip(el))];
      }
      _setBackground(hidden) {
        if (hidden) {
          this._background = [];
          for (const el of this._backgroundTargets()) {
            this._background.push([el, el.getAttribute('aria-hidden')]);
            el.inert = true; el.setAttribute('aria-hidden', 'true');
          }
          return;
        }
        for (const [el, aria] of this._background || []) {
          el.inert = false;
          if (aria === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', aria);
        }
        this._background = [];
      }
      set hass(value) { if (this._card) this._card.hass = value; }
      get card() { return this._card || null; }
      disconnectedCallback() { if (this._id) this.close(true); }
      close(fromHistory = false) {
        if (!this._id) return;
        const doc = this.ownerDocument, view = doc.defaultView, id = this._id;
        this._id = null;
        view.removeEventListener('popstate', this._popstate);
        view.removeEventListener('location-changed', this._location);
        view.removeEventListener('dialog-closed', this._dialogClosed);
        doc.removeEventListener('keydown', this._keydown, true);
        this._setBackground(false);
        this.shadowRoot?.querySelector('dialog')?.close();
        if (!fromHistory && view.history.state?.haToolsFullCard === id) view.history.back();
        this.remove();
        returnTarget(this._opener, this._host)?.focus({preventScroll:true});
        this.dispatchEvent(new view.CustomEvent('closed'));
      }
    });
    return tag;
  }
  const openDialogs = new WeakMap();
  // Native <dialog>.showModal() plus a focus trap and an inert page behind it:
  // Tab wraps inside, Esc and browser back close it, focus returns to the
  // opener, full-screen sheet below 600 px. Forward hass with handle.hass = hass.
  // Mounted where Home Assistant mounts its own dialogs (the home-assistant
  // shadow root; document.body elsewhere), so the frontend events of the full
  // card (hass-more-info, hass-action, show-dialog, hass-notification,
  // context-request ...) reach HA's root listeners on their normal path.
  // The title is the small card's name, then its title, then the tool's name
  // (displayNameFor), then options.title, then the config's title.
  function openFullCardDialog(host, tagName, fullConfig, options = {}) {
    const doc = host.ownerDocument, win = doc.defaultView;
    const current = openDialogs.get(host);
    if (current?.isConnected) return current;
    const element = doc.createElement(defineFullCardDialog(win));
    const ha = doc.querySelector('home-assistant');
    (ha?.shadowRoot || doc.body).append(element);
    const opener = options.opener || host.shadowRoot?.activeElement || host;
    try {
      element.open({tagName, config:fullConfig, hass:options.hass ?? host.hass ?? host._hass,
        title:displayNameFor(host) || options.title || fullConfig?.title, language:options.language ?? (host.hass ?? host._hass)?.language, opener, host});
    } catch (error) { element.remove(); throw error; }
    openDialogs.set(host, element);
    element.addEventListener('closed', () => { if (openDialogs.get(host) === element) openDialogs.delete(host); });
    return element;
  }

  // ---- appearance and small-card rendering --------------------------------
  // Inline custom properties for the .hat-l root. Theme and card-mod users
  // override --ha-tools-* on the card host; defaults produce no overrides.
  function appearanceVars(normalized = {}) {
    const vars = {};
    if (normalized.appearance === 'pill') vars['--hat-l-radius'] = 'var(--ha-tools-card-radius,999px)';
    if (normalized.appearance === 'flat') {
      vars['--hat-l-bg'] = 'var(--ha-tools-card-background,transparent)';
      vars['--hat-l-border'] = 'var(--ha-tools-card-border,none)';
      vars['--hat-l-shadow'] = 'var(--ha-tools-card-box-shadow,none)';
    }
    if (normalized.accent === 'theme') {
      vars['--hat-l-accent'] = 'var(--ha-tools-accent,var(--primary-color,#03a9f4))';
      vars['--hat-l-glyph'] = 'var(--hat-l-accent)';
    }
    return vars;
  }
  const styleAttr = vars => Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';');
  const m = METRICS, b = BUTTON;
  const layoutCss = `.hat-l{container-type:inline-size;box-sizing:border-box;min-inline-size:0;block-size:100%;overflow:hidden;font:inherit;color:var(--primary-text-color,#212121);
--hat-l-state:var(--secondary-text-color,#727272);
--hat-l-bg:var(--ha-tools-card-background,var(--ha-card-background,var(--card-background-color,#fff)));
--hat-l-border:var(--ha-tools-card-border,var(--ha-card-border-width,1px) solid var(--ha-card-border-color,var(--divider-color,#e0e0e0)));
--hat-l-radius:var(--ha-tools-card-radius,var(--ha-card-border-radius,12px));
--hat-l-shadow:var(--ha-tools-card-box-shadow,var(--bubble-button-box-shadow,var(--bubble-box-shadow,var(--ha-card-box-shadow,none))));
--hat-l-pill-h:var(--ha-tools-pill-height,${m.row}px);
--hat-l-accent:var(--ha-tools-accent,var(--hat-l-state));
--hat-l-icon-bg:var(--ha-tools-icon-background,var(--bubble-button-icon-background-color,var(--bubble-icon-background-color,var(--secondary-background-color,#e5e5e5))));
--hat-l-glyph:var(--ha-tools-icon-color,var(--bubble-icon-color,var(--primary-text-color,#212121)));
background:var(--hat-l-bg);border:var(--hat-l-border);border-radius:var(--hat-l-radius);box-shadow:var(--hat-l-shadow);display:flex;align-items:center;gap:8px;padding:0 ${m.pad}px}
.hat-l[data-state=ok]{--hat-l-state:var(--success-color,#43a047)}
.hat-l[data-state=warn]{--hat-l-state:var(--warning-color,#ffa600)}
.hat-l[data-state=error]{--hat-l-state:var(--error-color,#db4437)}
.hat-l[data-state=idle]{--hat-l-state:var(--disabled-text-color,var(--secondary-text-color,#727272))}
.hat-l[data-state=warn],.hat-l[data-state=error]{--hat-l-glyph:var(--hat-l-accent)}
.hat-l[data-variant=button]{block-size:var(--hat-l-pill-h)}
.hat-l-main{flex:1 1 auto;min-inline-size:0;display:flex;align-items:center;gap:${b.textGap}px;align-self:stretch;cursor:pointer;border-radius:inherit;outline:none;-webkit-tap-highlight-color:transparent;user-select:none}
.hat-l-main:focus-visible,.hat-l button:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:-2px}
.hat-l-icon{flex:none;display:grid;place-items:center;inline-size:${m.icon}px;block-size:${m.icon}px;border-radius:50%;color:var(--hat-l-accent);background:color-mix(in srgb,var(--hat-l-accent) 18%,transparent);--mdc-icon-size:22px}
.hat-l-text{flex:1 1 auto;min-inline-size:0;display:grid}
.hat-l-name,.hat-l-line,.hat-l-secondary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-inline-size:0}
.hat-l-name{font-size:14px;line-height:${m.line}px;font-weight:500}
.hat-l-line{font-size:12px;line-height:${m.small}px;color:var(--secondary-text-color,#727272)}
.hat-l-value{font-weight:600;color:var(--primary-text-color,#212121)}
.hat-l[data-variant=button] .hat-l-icon,.hat-l[data-variant=tile] .hat-l-icon{inline-size:${b.icon}px;block-size:${b.icon}px;--mdc-icon-size:${b.glyph}px;color:var(--hat-l-glyph);background:var(--hat-l-icon-bg)}
.hat-l[data-variant=button] .hat-l-text,.hat-l[data-variant=tile] .hat-l-text{padding-inline-end:${b.end - m.pad}px}
.hat-l[data-variant=button] .hat-l-name,.hat-l[data-variant=tile] .hat-l-name{font-size:${b.name}px;line-height:${b.line}px;font-weight:600}
.hat-l[data-variant=button] .hat-l-line,.hat-l[data-variant=tile] .hat-l-line{font-size:${b.state}px;line-height:${b.line}px;color:var(--primary-text-color,#212121);opacity:${b.stateOpacity}}
.hat-l[data-variant=button] .hat-l-value,.hat-l[data-variant=tile] .hat-l-value{font-weight:400;color:inherit}
.hat-l-line .hat-l-secondary::before{content:" · "}
.hat-l-actions{flex:none;display:flex;flex-wrap:nowrap;gap:4px;min-inline-size:0}
.hat-l-actions button{display:inline-flex;align-items:center;justify-content:center;gap:6px;block-size:${m.action}px;min-inline-size:${m.action}px;padding:0 8px;border:0;border-radius:var(--ha-tools-action-radius,999px);background:color-mix(in srgb,var(--hat-l-accent) 14%,transparent);color:var(--primary-text-color,#212121);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;--mdc-icon-size:20px}
.hat-l-actions button:disabled{opacity:.5;cursor:default}
.hat-l[data-variant=button] .hat-l-actions button{padding:0;inline-size:${m.action}px;border-radius:50%}
.hat-l[data-variant=button] .hat-l-action-label{display:none}
.hat-l[data-variant=compact]{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:${m.lineGap}px;padding:${m.pad}px}
.hat-l[data-variant=compact] .hat-l-main{align-self:auto;block-size:${m.icon}px}
.hat-l[data-variant=compact] .hat-l-text{grid-template-columns:minmax(0,1fr) auto;column-gap:8px;align-items:baseline}
.hat-l[data-variant=compact] .hat-l-line{font-size:14px;line-height:${m.line}px;text-align:end}
.hat-l-summary{font-size:13px;line-height:${m.line}px;color:var(--secondary-text-color,#727272);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hat-l[data-variant=compact] .hat-l-actions button{flex:1 1 0;min-inline-size:0}
@container (max-width:239px){.hat-l[data-variant=button] .hat-l-actions,.hat-l[data-variant=tile] .hat-l-actions,.hat-l[data-variant=button] .hat-l-line .hat-l-secondary,.hat-l[data-variant=tile] .hat-l-line .hat-l-secondary{display:none}.hat-l-action-label{display:none}}
@container (max-width:140px){.hat-l-name,.hat-l-line .hat-l-secondary,.hat-l[data-variant=button] .hat-l-actions,.hat-l[data-variant=tile] .hat-l-actions{display:none}.hat-l-main{gap:6px}.hat-l[data-variant=button] .hat-l-icon,.hat-l[data-variant=tile] .hat-l-icon{inline-size:${m.icon}px;block-size:${m.icon}px;--mdc-icon-size:22px}.hat-l[data-variant=button] .hat-l-text,.hat-l[data-variant=tile] .hat-l-text{padding-inline-end:0}.hat-l[data-variant=button] .hat-l-line,.hat-l[data-variant=tile] .hat-l-line{line-height:${m.small}px}}
@container (max-width:90px){.hat-l-icon{display:none}}`;

  function sanitizeSummary(summary = {}) {
    const text = value => value == null ? '' : typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
    return {
      icon: typeof summary.icon === 'string' && ICON.test(summary.icon) ? summary.icon : 'mdi:information-outline',
      name: text(summary.name), value: text(summary.value), secondary: text(summary.secondary),
      state: STATES.includes(summary.state) ? summary.state : 'idle',
      actions: (Array.isArray(summary.actions) ? summary.actions : []).filter(a => a && typeof a.id === 'string' && a.id)
        .map(a => ({id:a.id, label:text(a.label) || a.id, icon:typeof a.icon === 'string' && ICON.test(a.icon) ? a.icon : '', disabled:a.disabled === true})),
    };
  }
  // Renders the button / tile / compact surface from one tool summary.
  // `esc` must escape & < > " ' (the tool's own HTML escaper). The
  // [data-hat-open] element is role=button tabindex=0: the consumer binds
  // bindCardActions() (click, hold, double tap, Enter and Space) to it, and
  // delegated clicks on [data-hat-action] buttons run quick actions.
  function renderSummary(normalized, summary, esc) {
    if (typeof esc !== 'function') throw new TypeError('renderSummary needs an HTML escape function');
    const n = normalized || {}, s = sanitizeSummary(summary);
    const variant = ['button', 'tile', 'compact'].includes(n.variant) ? n.variant : 'tile';
    const icon = typeof n.icon === 'string' && ICON.test(n.icon) ? n.icon : s.icon;
    const name = typeof n.name === 'string' && n.name ? n.name : s.name;
    // Dialog title: the card's name, then its title, then the tool's name.
    const title = (typeof n.title === 'string' || typeof n.title === 'number') ? String(n.title) : '';
    const dialogName = typeof n.name === 'string' && n.name ? n.name : title || s.name;
    const showIcon = n.show_icon !== false, showName = n.show_name !== false, showState = n.show_state !== false;
    const limit = variant === 'tile' ? 1 : MAX_QUICK_ACTIONS;
    const allowed = Array.isArray(n.quick_actions) ? n.quick_actions : null;
    const actions = (allowed ? allowed.map(id => s.actions.find(a => a.id === id)).filter(Boolean) : s.actions).slice(0, limit);
    const spoken = [name, s.value, s.secondary].filter(Boolean).join(', ');
    const style = styleAttr(appearanceVars(n));
    const line = showState && (s.value || s.secondary) ? `<span class="hat-l-line">${s.value ? `<span class="hat-l-value">${esc(s.value)}</span>` : ''}${s.secondary && variant !== 'compact' ? `<span class="hat-l-secondary">${esc(s.secondary)}</span>` : ''}</span>` : '';
    const main = `<div class="hat-l-main" role="button" tabindex="0" data-hat-open data-hat-name="${esc(dialogName)}" aria-label="${esc(spoken || name || icon)}">`
      + (showIcon ? `<span class="hat-l-icon" aria-hidden="true"><ha-icon icon="${esc(icon)}"></ha-icon></span>` : '')
      + `<span class="hat-l-text">${showName && name ? `<span class="hat-l-name" title="${esc(name)}">${esc(name)}</span>` : ''}${line}</span></div>`;
    const summaryRow = variant === 'compact' && showState && s.secondary ? `<div class="hat-l-summary">${esc(s.secondary)}</div>` : '';
    const buttons = actions.length ? `<div class="hat-l-actions">${actions.map(a => `<button type="button" data-hat-action="${esc(a.id)}" aria-label="${esc(a.label)}"${variant === 'button' ? ` title="${esc(a.label)}"` : ''}${a.disabled ? ' disabled' : ''}>${a.icon ? `<ha-icon icon="${esc(a.icon)}" aria-hidden="true"></ha-icon>` : ''}<span class="hat-l-action-label">${esc(a.label)}</span></button>`).join('')}</div>` : '';
    return `<div class="hat-l" data-variant="${variant}" data-appearance="${esc(APPEARANCES.includes(n.appearance) ? n.appearance : 'card')}" data-state="${s.state}"${style ? ` style="${esc(style)}"` : ''}>${main}${summaryRow}${buttons}</div>`;
  }
  // The original DB1 tile API: one value, one secondary line, one action.
  function tileMarkup({icon, name, value, secondary, state, actionLabel} = {}, esc) {
    return renderSummary({variant:'tile'}, {icon, name, value, secondary, state, actions:actionLabel ? [{id:'primary', label:actionLabel}] : []}, esc);
  }
  // Calls spec.summary(hass, normalized) and renders it; a throwing summary
  // renders an idle surface instead of breaking the dashboard.
  function renderCardSummary(spec, hass, normalized, esc) {
    let summary;
    try { summary = typeof spec?.summary === 'function' ? spec.summary(hass, normalized) : null; } catch (_) { summary = null; }
    return renderSummary(normalized, summary || {state:'idle'}, esc);
  }

  // ---- editor ---------------------------------------------------------------
  const LABELS = {
    title:['Title', 'Tytuł'], variant:['Card size', 'Rozmiar karty'], appearance_group:['Appearance', 'Wygląd'],
    interactions_group:['Interactions', 'Interakcje'], content_group:['Content', 'Zawartość'],
    appearance:['Style', 'Styl'], accent:['Colour', 'Kolor'], icon:['Icon', 'Ikona'], name:['Name', 'Nazwa'],
    show_icon:['Show icon', 'Pokaż ikonę'], show_name:['Show name', 'Pokaż nazwę'], show_state:['Show state', 'Pokaż stan'],
    show_header:['Show header', 'Pokaż nagłówek'], show_help:['Show help', 'Pokaż pomoc'], show_support:['Show support (administrator)', 'Pokaż wsparcie (administrator)'],
    tap_target:['Tap action', 'Akcja dotknięcia'], hold_action:['Hold action', 'Akcja przytrzymania'], double_tap_action:['Double tap action', 'Akcja podwójnego dotknięcia'],
    tap_entity:['Entity for details', 'Encja do szczegółów'], navigation_path:['Navigation path', 'Ścieżka widoku'],
    tabs:['Visible tabs', 'Widoczne zakładki'], default_tab:['First tab', 'Pierwsza zakładka'], quick_actions:['Quick actions (max 3)', 'Szybkie akcje (maks. 3)'],
  };
  const OPTION_LABELS = {
    button:['Button', 'Przycisk'], tile:['Tile', 'Kafelek'], compact:['Compact', 'Kompaktowa'], full:['Full', 'Pełna'],
    card:['Card', 'Karta'], flat:['Flat (no background)', 'Płaska (bez tła)'], pill:['Pill', 'Pigułka'],
    state:['By state', 'Według stanu'], theme:['Theme colour', 'Kolor motywu'],
    none:['Nothing', 'Nic'], 'more-info':['Entity details', 'Szczegóły encji'], navigate:['Open view', 'Otwórz widok'],
  };
  const OPTION_LABEL_FULL_ACTION = ['Open full card', 'Otwórz pełną kartę'];
  function editorLabels(language = 'en') {
    const i = String(language).startsWith('pl') ? 1 : 0;
    return Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [k, v[i]]));
  }
  // ha-form schema. Pass {config} to hide fields that do not apply (entity
  // only for more-info, path only for navigate); omit it for the full list.
  function editorSchema(spec = {}, options = {}) {
    const s = checkSpec(spec), language = options.language || 'en', i = String(language).startsWith('pl') ? 1 : 0;
    const config = options.config, opt = id => ({value:id, label:OPTION_LABELS[id][i]});
    const action = id => id === 'full' ? {value:'full', label:OPTION_LABEL_FULL_ACTION[i]} : opt(id);
    const select = (ids, make = opt, extra = {}) => ({select:{mode:'dropdown', options:ids.map(make), ...extra}});
    const kinds = config ? ['tap_target', 'hold_action', 'double_tap_action'].map(k => typeof config[k] === 'string' ? config[k] : config[k]?.action) : null;
    const content = [{name:'title', selector:{text:{}}}];
    if (s.tabs.length) {
      const tabOptions = s.tabs.map(id => ({value:id, label:label(spec.tabLabels?.[id] ?? id, language)}));
      const visible = config && Array.isArray(config.tabs) && config.tabs.length ? tabOptions.filter(o => config.tabs.includes(o.value)) : tabOptions;
      content.push({name:'tabs', selector:{select:{multiple:true, mode:'list', options:tabOptions}}}, {name:'default_tab', selector:{select:{mode:'dropdown', options:visible}}});
    }
    for (const [key, scope] of Object.entries(spec.scope || {})) {
      const selector = scope.selector === 'entity' ? {entity:{multiple:!!scope.multiple, ...(scope.domain ? {filter:{domain:scope.domain}} : {})}}
        : scope.selector === 'area' ? {area:{multiple:!!scope.multiple}}
          : scope.selector === 'select' ? {select:{multiple:!!scope.multiple, mode:'dropdown', options:scope.options.map(o => typeof o === 'object' ? {value:o.value, label:label(o.label ?? o.value, language)} : {value:o, label:String(o)})}}
            : {text:{}};
      content.push({name:key, selector});
    }
    if (s.quick.length) content.push({name:'quick_actions', selector:{select:{multiple:true, mode:'list', options:s.quick.map(a => ({value:a.id, label:label(a.label ?? a.id, language)}))}}});
    content.push({name:'show_header', selector:{boolean:{}}}, {name:'show_help', selector:{boolean:{}}}, {name:'show_support', selector:{boolean:{}}});
    const appearance = [
      {name:'appearance', selector:select(APPEARANCES)}, {name:'accent', selector:select(ACCENTS)},
      {name:'icon', selector:{icon:{}}}, {name:'name', selector:{text:{}}},
      {name:'show_icon', selector:{boolean:{}}}, {name:'show_name', selector:{boolean:{}}}, {name:'show_state', selector:{boolean:{}}},
    ];
    const interactions = [
      {name:'tap_target', selector:select(TAP_KINDS, action)},
      {name:'hold_action', selector:select(GESTURE_KINDS, action)},
      {name:'double_tap_action', selector:select(GESTURE_KINDS, action)},
    ];
    if (!kinds || kinds.includes('more-info')) interactions.push({name:'tap_entity', selector:{entity:{}}});
    if (!kinds || kinds.includes('navigate')) interactions.push({name:'navigation_path', selector:{navigation:{}}});
    return [
      {name:'variant', selector:select(s.variants)},
      {name:'content_group', type:'expandable', flatten:true, schema:content},
      {name:'appearance_group', type:'expandable', flatten:true, schema:appearance},
      {name:'interactions_group', type:'expandable', flatten:true, schema:interactions},
    ];
  }
  const fieldNames = schema => schema.flatMap(item => item.type === 'expandable' ? fieldNames(item.schema) : [item.name]);
  // HA getConfigForm() result (HA 2025.2+): {schema, computeLabel, assertConfig}.
  function configForm(spec = {}, options = {}) {
    const labels = editorLabels(options.language);
    return {schema:editorSchema(spec, options), computeLabel:item => labels[item.name] ?? item.name,
      assertConfig:config => { normalizeCardLayoutConfig(config, spec); }};
  }
  // Applies an ha-form value-changed value to the stored config and removes
  // every DB1 key that equals its default, so YAML stays minimal. Keys the
  // form does not own (type, tool options, unknown legacy keys) are kept.
  function mergeEditorValue(config = {}, value = {}, spec = {}) {
    const s = checkSpec(spec), out = {...config}, owned = fieldNames(editorSchema(spec));
    for (const key of owned) {
      if (own(value, key) && value[key] !== undefined && value[key] !== null && value[key] !== '') out[key] = copy(value[key]);
      else delete out[key];
    }
    for (const [key, item] of Object.entries(value)) if (!owned.includes(key) && item !== undefined) out[key] = copy(item);
    // A chosen size wins over legacy compact:true at render time, so compact is kept:
    // clearing the size brings the card back to its earlier layout. Only a pure
    // alias (variant compact on a tool without legacy compact rendering) is dropped.
    if (out.variant === 'compact' && !spec.legacyCompact) delete out.compact;
    for (const key of [...BOOLEANS, 'appearance', 'accent', 'tap_target', 'hold_action', 'double_tap_action']) if (own(out, key) && out[key] === s.defaults[key]) delete out[key];
    const kinds = ['tap_target', 'hold_action', 'double_tap_action'].map(k => typeof out[k] === 'string' ? out[k] : out[k]?.action ?? (k === 'tap_target' ? 'full' : 'none'));
    if (!kinds.includes('more-info')) delete out.tap_entity;
    if (!kinds.includes('navigate')) delete out.navigation_path;
    if (s.tabs.length) {
      const visible = Array.isArray(out.tabs) && out.tabs.length ? out.tabs : s.tabs;
      if (Array.isArray(out.tabs) && (!out.tabs.length || (out.tabs.length === s.tabs.length && out.tabs.every((id, n) => id === s.tabs[n])))) delete out.tabs;
      if (own(out, 'default_tab') && (out.default_tab === defaultTabFor(spec, visible) || !visible.includes(out.default_tab))) delete out.default_tab;
    }
    if (Array.isArray(out.quick_actions)) {
      const fallback = defaultQuickActions(s);
      if (out.quick_actions.length === fallback.length && out.quick_actions.every((id, n) => id === fallback[n])) delete out.quick_actions;
    }
    for (const key of Object.keys(spec.scope || {})) if (Array.isArray(out[key]) && !out[key].length) delete out[key];
    return out;
  }

  // ---- registration -------------------------------------------------------
  // A resource loaded twice (HACS + manual, two dashboards) must not throw.
  function registerCardOnce(win, tag, ctor, customCardEntry) {
    let defined = false, listed = false;
    if (!win.customElements.get(tag)) { win.customElements.define(tag, ctor); defined = true; }
    if (customCardEntry) {
      if (!Array.isArray(win.customCards)) win.customCards = [];
      if (!win.customCards.some(card => card && card.type === customCardEntry.type)) { win.customCards.push({...customCardEntry}); listed = true; }
    }
    return {defined, listed};
  }

  return {
    VERSION:LAYOUT_VERSION, VARIANTS, METRICS, BUTTON_METRICS:copy(BUTTON), GRID:copy(GRID), DIALOG_TAG, DIALOG_REVISION, layoutCss, tileCss:layoutCss,
    normalizeCardLayoutConfig, cardGridOptions, cardSize, estimateRows,
    tapAction, fireTapAction, bindCardActions, fullConfigFor, showTitle, displayNameFor, defineFullCardDialog, openFullCardDialog, tabbableElements, tabTrapTarget, returnTarget,
    appearanceVars, renderSummary, renderCardSummary, tileMarkup,
    editorSchema, editorLabels, configForm, mergeEditorValue, registerCardOnce,
  };
}
// END VENDORED ha-tools-card-layout.js

// 4.4.0 sizes from the shared HA Tools card layout: `variant: button | tile | compact`
// draws a small card from one summary (Cache Storage, localStorage, Service Workers)
// and a tap opens the full Purge Cache in a dialog. Purge actions stay in the full
// card with their confirmations. Without `variant` (or with `variant: full`) the
// card renders exactly as before. Keys read before 4.4.0 stay lenient.
const PC_CARD_LAYOUT = createCardLayoutV1();
const PC_LAYOUT_SPEC = {
  lenientKeys: ['title', 'show_help', 'show_support'],
  // Content-driven height: no rows, as before 4.4.0.
  fullGrid: { columns: 12, min_columns: 6 }, fullCardSize: 6, compactCardSize: 3,
  // Purge Cache never read `compact: true`: such cards keep the full card and
  // its grid after the update. The compact size comes only from `variant: compact`.
  legacyCompact: { grid: { columns: 12, min_columns: 6 }, cardSize: 6 },
};
const PC_SMALL_VARIANTS = ['button', 'tile', 'compact'];

class HAPurgeCache extends HTMLElement {
  static getConfigElement() { return document.createElement('ha-purge-cache-editor'); }
  getCardSize() { return PC_CARD_LAYOUT.cardSize(this._layout || { variant: null }, PC_LAYOUT_SPEC); }
  // Dynamic sections (tips, keys and actions) must keep their natural height.
  // Omitting rows is the Home Assistant API contract for content-driven height.
  getGridOptions() { return PC_CARD_LAYOUT.cardGridOptions(this._layout || { variant: null }, PC_LAYOUT_SPEC); }

  static getStubConfig() { return { type: 'custom:ha-purge-cache' }; }
  setConfig(config) {
    // Throws only for keys introduced with the 4.4.0 sizes (variant, appearance, actions…).
    const layout = PC_CARD_LAYOUT.normalizeCardLayoutConfig(config || {}, PC_LAYOUT_SPEC);
    let signature;
    try { signature = JSON.stringify(config || {}); } catch (_) { signature = null; }
    const changed = signature === null || signature !== this._configSignature;
    const wasSmall = this._isSmall();
    this._layout = layout;
    try { this._rawConfig = JSON.parse(signature ?? '{}'); } catch (_) { this._rawConfig = { ...(config || {}) }; }
    if (changed) this._invalidate();
    this._configSignature = signature;
    this._config = { ...(config || {}) };
    if (this._isSmall()) {
      if (!wasSmall) this._enterSmall();
      this._renderSmall();
      if (changed) this._refreshSmallStats();
      return;
    }
    if (wasSmall) { this._leaveSmall(); return; }
    if (changed && this._rendered && this._hass) this._render();
    if (changed && this.isConnected && this._hass) this._collectStats();
  }

  // ---- 4.4.0 small sizes (button, tile, compact) ----
  _isSmall() { return PC_SMALL_VARIANTS.includes(this._layout?.variant); }

  _cardTitle() {
    const title = this._config?.title;
    return typeof title === 'string' && title.trim() || typeof title === 'number' ? String(title) : this._t.title;
  }

  _enterSmall() {
    // The small card reads counts only: no actions, confirmations or key list.
    this._invalidate();
    this._rendered = false;
    this._smallHtml = null;
    this._smallShape = null;
    this._smallStats = null;
    this.shadowRoot.replaceChildren();
  }

  _leaveSmall() {
    this._unbindSmall?.();
    this._unbindSmall = null;
    this._smallHtml = null;
    this._smallStats = null;
    this._smallSequence = (this._smallSequence || 0) + 1;
    this.shadowRoot.replaceChildren();
    this._rendered = false;
    this._themeResolved = false;
    const hass = this._hass;
    if (hass) { this._authority = undefined; this.hass = hass; }
    if (this.isConnected) this.connectedCallback();
  }

  _setSmallHass(hass) {
    const signature = this._authoritySignature(hass);
    const changed = signature === null || signature !== this._smallAuthority;
    this._smallAuthority = signature;
    if (hass?.language) this._lang = hass.language.startsWith('pl') ? 'pl' : 'en';
    this._hass = hass;
    if (this._fullDialog?.isConnected) this._fullDialog.hass = hass;
    this._bindContextEvents();
    this._renderSmall();
    if (changed) this._refreshSmallStats();
  }

  // Counts only, without opening any cache: Cache Storage names, localStorage keys,
  // Service Worker registrations. Runs when the card appears, on return to the tab
  // or window and on storage changes in another tab; never on a timer.
  async _refreshSmallStats() {
    if (!this.isConnected || !this._isSmall()) return;
    const sequence = this._smallSequence = (this._smallSequence || 0) + 1;
    const bounded = promise => {
      let timer;
      return Promise.race([Promise.resolve(promise), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('unconfirmed')), 5000); })])
        .finally(() => clearTimeout(timer));
    };
    const stats = { localStorage: null, cacheStorage: null, serviceWorkers: null };
    if (this._authorized()) {
      try { stats.localStorage = localStorage.length; } catch (_) { /* Storage denial keeps the dash. */ }
      try {
        const names = window.caches && typeof window.caches.keys === 'function' ? await bounded(window.caches.keys()) : null;
        if (Array.isArray(names)) stats.cacheStorage = names.length;
      } catch (_) { /* Unavailable Cache Storage keeps the dash. */ }
      try {
        const workers = navigator.serviceWorker;
        const regs = workers && typeof workers.getRegistrations === 'function' ? await bounded(workers.getRegistrations()) : null;
        if (Array.isArray(regs)) stats.serviceWorkers = regs.length;
      } catch (_) { /* Unavailable Service Workers keep the dash. */ }
    }
    if (sequence !== this._smallSequence || !this._isSmall()) return;
    this._smallStats = stats;
    this._renderSmall();
  }

  // One summary feeds button, tile and compact.
  _smallSummary() {
    const s = this._smallStats, pl = this._lang === 'pl';
    const read = s && Number.isInteger(s.cacheStorage);
    const value = read ? _pcCount(s.cacheStorage, 'cache', pl) : '—';
    const keys = Number.isInteger(s?.localStorage) ? _pcCount(s.localStorage, 'key', pl) : '—';
    // Same text shape before and after the first read, so only the numbers change.
    const secondary = `localStorage ${keys} · Service Workers ${Number.isInteger(s?.serviceWorkers) ? s.serviceWorkers : '—'}`;
    // ok = counts were read; idle = not read yet or this browser has no Cache Storage.
    return { icon: 'mdi:broom', name: this._cardTitle(), value, secondary, state: read ? 'ok' : 'idle' };
  }

  // Updates text in place when only the numbers change, so the icon and focus stay.
  _renderSmall() {
    const root = this.shadowRoot, summary = this._smallSummary();
    const html = PC_CARD_LAYOUT.renderSummary(this._layout, summary, _esc);
    if (html === this._smallHtml && root.querySelector('[data-hat-open]')) return;
    const shape = PC_CARD_LAYOUT.renderSummary(this._layout, { ...summary, name: '\u0001', value: '\u0002', secondary: '\u0003' }, _esc)
      .replace(/data-state="[a-z]+"/, '');
    const current = root.querySelector('.hat-l');
    if (current && shape === this._smallShape) {
      const next = document.createElement('template');
      next.innerHTML = html;
      for (const selector of ['.hat-l-name', '.hat-l-value', '.hat-l-secondary', '.hat-l-summary']) {
        const from = next.content.querySelector(selector), to = current.querySelector(selector);
        if (from && to && to.textContent !== from.textContent) to.textContent = from.textContent;
        if (from && to && to.getAttribute('title') !== from.getAttribute('title')) to.setAttribute('title', from.getAttribute('title') ?? '');
      }
      const state = next.content.querySelector('.hat-l')?.getAttribute('data-state');
      if (state && current.getAttribute('data-state') !== state) current.setAttribute('data-state', state);
      const from = next.content.querySelector('[data-hat-open]'), to = current.querySelector('[data-hat-open]');
      for (const attribute of ['aria-label', 'data-hat-name']) if (from && to && to.getAttribute(attribute) !== from.getAttribute(attribute)) to.setAttribute(attribute, from.getAttribute(attribute));
      this._smallHtml = html;
      return;
    }
    const focused = !!root.activeElement?.hasAttribute?.('data-hat-open');
    this._unbindSmall?.();
    root.innerHTML = `<style>${PC_CARD_LAYOUT.layoutCss}</style>${html}`;
    this._smallHtml = html;
    this._smallShape = shape;
    const target = root.querySelector('[data-hat-open]');
    const gesture = which => PC_CARD_LAYOUT.tapAction(this._layout, which).kind === 'none' ? undefined : () => this._smallGesture(which);
    this._unbindSmall = target ? PC_CARD_LAYOUT.bindCardActions(target, { tap: () => this._smallGesture('tap'), hold: gesture('hold'), doubleTap: gesture('double_tap') }) : null;
    if (focused) target?.focus({ preventScroll: true });
  }

  _smallGesture(which) {
    const action = PC_CARD_LAYOUT.tapAction(this._layout, which);
    if (action.kind === 'open-full') {
      this._fullDialog = PC_CARD_LAYOUT.openFullCardDialog(this, 'ha-purge-cache', PC_CARD_LAYOUT.fullConfigFor(this._rawConfig || {}),
        { hass: this._hass, title: this._cardTitle(), language: this._hass?.locale?.language || this._hass?.language });
      // Actions in the dialog change this browser's storage: read the counts again on close.
      if (this._fullDialog && this._fullDialog !== this._watchedDialog) {
        this._watchedDialog = this._fullDialog;
        this._fullDialog.addEventListener('closed', () => this._refreshSmallStats(), { once: true });
      }
      return !!this._fullDialog;
    }
    return PC_CARD_LAYOUT.fireTapAction(this, action);
  }
  constructor() {
    super();
    this._lang = (navigator.language || '').startsWith('pl') ? 'pl' : 'en';
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.addEventListener('click', event => this._oneClickPerSeries(event), true);
    // The second press of a double click lands on the question that has just opened and must not take the focus off Cancel.
    this.shadowRoot.addEventListener('mousedown', event => { if (this._inClickSeries(event)) event.preventDefault(); }, true);
    this._hass = null;
    this._stats = {};
    this._showConfirm = false;
    this._confirmAction = null;
    this._reloadTimer = null;
    this._epoch = 0;
    this._actionResult = null;
    this._operationPromise = null;
    this._statsPromise = null;
    this._configSignature = undefined;
    this._authority = undefined;
    this._connection = undefined;
    this._pendingEffects = new Set();
    this._pendingStats = new Set();
    this._cacheOpening = null;
    this._operationDeadline = null;
    this._operationTimedOut = false;
    this._boundConnection = null;
    this._connectionBound = false;
    this._browserBound = false;
    this._contextEvent = () => { this._invalidate(); this._collectStats(); };
    this._overviewEvent = () => { if (!document.hidden) this._collectStats(); };
    this._visibilityEvent = () => this._overviewEvent();
  }

  _confirm(message, onConfirm) {
    if (!this.isConnected || !this._authorized() || this._operationPromise || this._effectsPending() || this._reloadTimer) return;
    this._confirmToken = this._token();
    const overlay = this.shadowRoot?.querySelector('#confirm-overlay');
    const msgEl = this.shadowRoot?.querySelector('#confirm-msg');
    if (!overlay || !msgEl) return;
    msgEl.textContent = message;
    overlay.style.display = 'flex';
    this._pendingConfirm = onConfirm;
    this._confirmReviewedReload = message === this._reviewedReloadMessage();
    this._confirmOrigin = this.shadowRoot.activeElement;
    this.shadowRoot.querySelector('#confirm-cancel').focus({ preventScroll: true });
    const dialog = this.shadowRoot.querySelector('.confirm-dialog');
    if (dialog) dialog.scrollTop = 0; // a long summary starts at its first line
  }

  // Confirmation for an irreversible clean-up: the summary and the button
  // label follow the action and the current language.
  _confirmPurge(kind, onConfirm, key = null) {
    const summary = this._purgeSummaryNow(kind, key);
    if (!summary) return;
    this._confirm(summary.text, onConfirm);
    if (!this._pendingConfirm) return;
    this._confirmKind = { kind, key, holds: summary.holds };
    const ok = this.shadowRoot.querySelector('#confirm-ok');
    if (ok) ok.textContent = summary.button;
    // Service Workers and Cache Storage can only be read asynchronously: the open question is updated when that read ends.
    if (['serviceWorkers', 'cacheStorage', 'cachesOnly', 'all'].includes(kind)) this._collectStats();
  }

  // This page writes to its own storage without any event the card could hear (a new login token,
  // settings of another tool), so the question never relies on an earlier read of it.
  _purgeSummaryNow(kind, key) {
    this._stats.localStorage = this._readLocalStats();
    this._stats.sessionStorage = this._readSessionStats();
    return _pcPurgeSummary(kind, this._stats, this._lang === 'pl', key);
  }

  _refreshPurgeConfirm() {
    if (!this._confirmKind || !this._pendingConfirm) return;
    const summary = this._purgeSummaryNow(this._confirmKind.kind, this._confirmKind.key);
    const changed = this._confirmKind.changed ? `${this._lang === 'pl' ? 'Od otwarcia tego pytania pojawiły się tu nowe dane. Przeczytaj pytanie jeszcze raz.' : 'New data appeared here after this question opened. Please read it again.'}\n\n` : '';
    const message = this.shadowRoot.querySelector('#confirm-msg'), ok = this.shadowRoot.querySelector('#confirm-ok');
    if (message.textContent !== changed + summary.text) message.textContent = changed + summary.text;
    if (ok.textContent !== summary.button) ok.textContent = summary.button;
    return summary;
  }

  // A store the open question called empty holds something now: ask again instead of removing
  // data nobody was warned about. The button pauses so that a double tap cannot skip the new text.
  _purgeQuestionOutdated() {
    if (!this._confirmKind || !this._pendingConfirm) return false;
    const now = this._purgeSummaryNow(this._confirmKind.kind, this._confirmKind.key).holds;
    if (now.every(store => this._confirmKind.holds.includes(store))) return false;
    Object.assign(this._confirmKind, { holds: now, changed: true });
    this._refreshPurgeConfirm();
    const dialog = this.shadowRoot.querySelector('.confirm-dialog');
    if (dialog) dialog.scrollTop = 0;
    this.shadowRoot.querySelector('#confirm-cancel').focus({ preventScroll: true });
    this._pauseConfirm();
    return true;
  }

  // A question opens and closes under the pointer, so the second click of a double click could confirm a question
  // nobody has read, or press the button behind it. A click on a button of the card starts a series: further clicks
  // at the same place, each less than a second after the one before, do nothing. Keyboard clicks (detail 0) and
  // clicks elsewhere are not affected.
  _inClickSeries(event) {
    const last = this._clickSeries;
    return !!last && event.timeStamp - last.at < 1000 && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= 30;
  }

  _oneClickPerSeries(event) {
    if (!event.detail) return;
    const now = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    if (this._inClickSeries(event)) {
      this._clickSeries = now;
      event.preventDefault(); event.stopImmediatePropagation();
      return;
    }
    this._clickSeries = event.target.closest?.('.action-btn, button[data-key], .confirm-dialog button') ? now : null;
  }

  // Not `disabled`: the second click of a double click on a disabled button would take the focus off Cancel.
  _pauseConfirm() {
    const ok = this.shadowRoot.querySelector('#confirm-ok');
    ok.setAttribute('aria-disabled', 'true');
    clearTimeout(this._confirmPause);
    this._confirmPause = setTimeout(() => ok.removeAttribute('aria-disabled'), 1000);
  }

  _closeConfirm(restoreFocus = true) {
    const overlay = this.shadowRoot?.querySelector('#confirm-overlay');
    if (overlay) overlay.style.display = 'none';
    this._confirmKind = null;
    clearTimeout(this._confirmPause);
    const ok = this.shadowRoot?.querySelector('#confirm-ok');
    ok?.removeAttribute('aria-disabled');
    if (ok) ok.textContent = this._lang === 'pl' ? 'Przeładuj' : 'Reload';
    const origin = this._confirmOrigin;
    this._pendingConfirm = null;
    this._confirmToken = null;
    this._confirmReviewedReload = false;
    this._confirmOrigin = null;
    const message = this.shadowRoot?.querySelector('#confirm-msg');
    if (message) message.textContent = '';
    if (restoreFocus && origin?.isConnected && !origin.disabled) origin.focus();
  }

  _reviewedReloadMessage() {
    return `${this._t.confirmHardReload}\n\n${this._lang === 'pl' ? 'Najpierw przejrzyj wynik wybranej akcji: po przeładowaniu zniknie.' : 'Review the selected action result first: it disappears after the reload.'}`;
  }

  get _t() {
    if (this._tCache?.lang === this._lang) return this._tCache.text;
    const T = {
      pl: {
        safeGroup: 'Bez usuwania danych użytkownika', dangerGroup: 'Usuwa dane przeglądarki', helpSummary: 'ⓘ Jak to działa?',
        title: 'Wyczy\u015B\u0107 Cache',
        subtitle: 'Wyczy\u015B\u0107 cache przegl\u0105darki, Service Workers, localStorage i skrypty narz\u0119dzi.',
        warningTitle: '\u26A0\uFE0F Uwaga:',
        warningText: 'Czyszczenie <strong>localStorage</strong> usunie logowanie i zapisane dane narz\u0119dzi, w tym lokalne rekordy Baby Tracker, trace z Trace Viewer i dane Sentence Manager. Najpierw wyeksportuj ważne dane z odpowiedniego narzędzia. <strong>Service Workers</strong> i <strong>Cache Storage</strong> nie usuwaj\u0105 tych danych.',
        tipTitle: '\u{1F4A1} Jak korzysta\u0107?',
        tipDismiss: 'Ukryj instrukcj\u0119',
        tip1: '<strong>localStorage</strong> \u2014 ustawienia panelu, HACS, frontend HA. Po czyszczeniu trzeba si\u0119 ponownie zalogowa\u0107.',
        tip2: '<strong>sessionStorage</strong> \u2014 dane bie\u017C\u0105cej sesji. Czyszczenie usuwa dane sesji.',
        tip3: '<strong>Service Workers</strong> \u2014 cache\'uj\u0105 zasoby offline. Wyrejestrowanie usuwa rejestracje; przeładuj stronę, aby zakończyć ich działanie.',
        tip4: '<strong>Cache Storage</strong> \u2014 API cache przegl\u0105darki. Usuni\u0119cie zwalnia miejsce.',
        tip5: '<strong>Prze\u0142aduj skrypty</strong> \u2014 pobiera ponownie wykryte skrypty HACS pod tym samym adresem i odświeża ich kopię w cache HTTP przeglądarki. Nie uruchamia ich; nową wersję wczyta zwykłe przeładowanie strony.',
        tip6: '<strong>\u26A0\uFE0F Wyczy\u015B\u0107 WSZYSTKO</strong> \u2014 uruchamia wszystkie powy\u017Csze; przejrzyj wynik, potem prze\u0142aduj stron\u0119. U\u017Cyj je\u015Bli narz\u0119dzia nie \u0142aduj\u0105 si\u0119 prawid\u0142owo.',
        btnPurgeLS: 'Wyczy\u015B\u0107 localStorage',
        btnPurgeLSDesc: 'Wylogowanie + reset ustawie\u0144 panelu',
        btnPurgeSS: 'Wyczy\u015B\u0107 sessionStorage',
        btnPurgeSSDesc: 'Dane sesji \u2014 usuwa dane, bez wylogowania',
        btnPurgeSW: 'Wyrejestruj Service Workers',
        btnPurgeSWDesc: 'Offline cache \u2014 bez wylogowania',
        btnPurgeCS: 'Usu\u0144 Cache Storage',
        btnPurgeCSDesc: 'Zwolni miejsce \u2014 bez wylogowania',
        btnReloadTools: 'Prze\u0142aduj skrypty narz\u0119dzi',
        btnReloadToolsDesc: 'Pobierz świeże kopie wykrytych skryptów HACS',
        btnPurgeAll: 'Wyczy\u015B\u0107 WSZYSTKO',
        btnPurgeAllDesc: '\u26A0\uFE0F Usuwa te\u017C zapisane dane narz\u0119dzi',
        btnPurgeCaches: 'Wyczy\u015B\u0107 tylko cache',
        btnPurgeCachesDesc: 'Zachowaj logowanie i dane HA Tools',
        btnHardReload: 'Przeładuj stronę',
        btnHardReloadDesc: 'Wczytaj tę stronę od nowa',
        logHeader: 'Akcje',
        logReady: 'Purge Cache gotowy. Wybierz akcj\u0119.',
        lsKeysHeader: 'localStorage \u2014 klucze',
        statScripts: 'Skrypty narzędzi',
        deleteKey: 'Usu\u0144 ten klucz',
        confirmHardReload: 'Prze\u0142adowa\u0107 stron\u0119?\n\nStrona wczyta si\u0119 od nowa.\nNiezapisane dane mog\u0105 zosta\u0107 utracone.\n\nCzy kontynuowa\u0107?',
        statUnavailable: 'Brak danych', lsEmpty: 'Brak kluczy do usunięcia.',
        statReadFailed: 'Błąd odczytu',
        logHardReload: '\u{1F504} Strona przeładuje się za 1 s…',
      },
      en: {
        safeGroup: 'Keep user data', dangerGroup: 'Deletes browser data', helpSummary: 'ⓘ How does it work?',
        title: 'Purge Cache',
        subtitle: 'Clear browser cache, Service Workers, localStorage and tool scripts.',
        warningTitle: '\u26A0\uFE0F Warning:',
        warningText: 'Clearing <strong>localStorage</strong> removes login and saved tool data, including local Baby Tracker records, Trace Viewer traces and Sentence Manager data. Export important data from the relevant tool first. <strong>Service Workers</strong> and <strong>Cache Storage</strong> keep that data.',
        tipTitle: '\u{1F4A1} How to use?',
        tipDismiss: 'Dismiss instructions',
        tip1: '<strong>localStorage</strong> \u2014 panel settings, HACS, HA frontend. Clearing requires re-login.',
        tip2: '<strong>sessionStorage</strong> \u2014 current session data. Clearing deletes session data.',
        tip3: '<strong>Service Workers</strong> \u2014 cache offline assets. Unregistering removes registrations; reload to stop their active control.',
        tip4: '<strong>Cache Storage</strong> \u2014 browser cache API. Clearing frees up space.',
        tip5: '<strong>Reload scripts</strong> \u2014 refetch detected HACS scripts at the same URL and refresh the browser\'s HTTP cache copy. They are not executed; a normal page reload then loads the new version.',
        tip6: '<strong>\u26A0\uFE0F Clear EVERYTHING</strong> \u2014 runs all above; review the result, then confirm hard reload. Use if tools fail to load.',
        btnPurgeLS: 'Clear localStorage',
        btnPurgeLSDesc: 'Logout + reset panel settings',
        btnPurgeSS: 'Clear sessionStorage',
        btnPurgeSSDesc: 'Deletes session data \u2014 no logout',
        btnPurgeSW: 'Unregister Service Workers',
        btnPurgeSWDesc: 'Offline cache \u2014 no logout',
        btnPurgeCS: 'Delete Cache Storage',
        btnPurgeCSDesc: 'Frees space \u2014 no logout',
        btnReloadTools: 'Reload tool scripts',
        btnReloadToolsDesc: 'Fetch fresh copies of detected HACS scripts',
        btnPurgeAll: 'Clear EVERYTHING',
        btnPurgeAllDesc: '\u26A0\uFE0F Also deletes saved tool data',
        btnPurgeCaches: 'Clear caches only',
        btnPurgeCachesDesc: 'Keep login and HA Tools data',
        btnHardReload: 'Hard Reload',
        btnHardReloadDesc: 'Reload this page',
        logHeader: 'Actions',
        logReady: 'Purge Cache ready. Choose an action.',
        lsKeysHeader: 'localStorage \u2014 keys',
        statScripts: 'Tool Scripts',
        deleteKey: 'Delete this key',
        confirmHardReload: 'Perform Hard Reload?\n\nThe page will be fully reloaded.\nUnsaved data may be lost.\n\nContinue?',
        statUnavailable: 'No data', lsEmpty: 'No keys to remove.',
        statReadFailed: 'Read failed',
        logHardReload: '\u{1F504} The page reloads in 1 s…',
      }
    };
    this._tCache = { lang: this._lang, text: T[this._lang] || T.en };
    return this._tCache.text;
  }

  set hass(val) {
    if (this._isSmall()) { this._setSmallHass(val); return; }
    const signature = this._authoritySignature(val);
    const authorityChanged = signature === null || signature !== this._authority || val?.connection !== this._connection;
    if (authorityChanged) this._invalidate();
    this._authority = signature;
    this._connection = val?.connection;
    if (!this._themeResolved || val?.themes !== this._themesRef) try {
      this._themesRef = val?.themes;
      var _bg = (getComputedStyle(this).getPropertyValue('--card-background-color') || getComputedStyle(this).getPropertyValue('--primary-background-color') || '').trim();
      var _d = false;
      if (_bg) {
        var _h, _r, _g, _b, _m;
        if (_bg.charAt(0) === '#') { _h = _bg.slice(1); if (_h.length === 3) _h = _h.replace(/(.)/g, '$1$1'); _r = parseInt(_h.slice(0,2),16); _g = parseInt(_h.slice(2,4),16); _b = parseInt(_h.slice(4,6),16); }
        else { _m = _bg.match(/[\d.]+/g); if (_m) { _r = +_m[0]; _g = +_m[1]; _b = +_m[2]; } }
        if (_r != null) _d = (0.2126*_r + 0.7152*_g + 0.0722*_b) / 255 < 0.5;
      } else if (val && val.themes) { _d = !!val.themes.darkMode; }
      this._themeResolved = this.isConnected && (!!_bg || !!val?.themes);
      this.classList.toggle('bento-dark', _d);
    } catch (e) {}
    const previousLanguage = this._lang;
    const previousText = this._t;
    if (val?.language) this._lang = val.language.startsWith('pl') ? 'pl' : 'en';
    this._hass = val;
    this._bindContextEvents();
    if (!this._rendered || authorityChanged && this._authorized()) this._render();
    else if (previousLanguage !== this._lang) this._refreshLocaleLabels(previousText);
    if (!this._authorized()) { this._invalidate(); this.shadowRoot.querySelector('.donate-section')?.remove(); }
    this._refreshActionControls();
    if (authorityChanged && this.isConnected) this._collectStats();
  }

  _refreshLocaleLabels(previousText) {
    const root = this.shadowRoot;
    const t = this._t;
    root.querySelectorAll("[data-locale-text]").forEach(node => {
      node.textContent = t[node.dataset.localeText];
    });
    const pl = this._lang === 'pl';
    root.querySelectorAll("[data-count-word]").forEach(node => { node.textContent = _pcWord(Number(node.dataset.count), node.dataset.countWord, pl); });
    root.querySelectorAll("[data-count-text]").forEach(node => { node.textContent = _pcCount(Number(node.dataset.count), node.dataset.countText, pl); });
    root.querySelectorAll("[data-size-kb]").forEach(node => { node.textContent = _pcKB(node.dataset.sizeKb, pl); });
    // These rich labels come exclusively from the fixed local dictionary.
    root.querySelectorAll("[data-locale-rich]").forEach(node => {
      node.innerHTML = t[node.dataset.localeRich];
    });
    root.querySelectorAll("[data-locale-aria]").forEach(node => {
      node.setAttribute("aria-label", t[node.dataset.localeAria]);
    });
    root.querySelectorAll("button[data-key]").forEach(node => {
      node.title = t.deleteKey;
      node.setAttribute("aria-label", `${t.deleteKey}: ${node.getAttribute("data-key")}`);
    });
    const polish = this._lang === "pl";
    const support = root.querySelector(".donate-section[data-source=own-card]");
    if (support) {
      support.querySelector("a").textContent = polish ? "Opcjonalne wsparcie HA Tools" : "Optional support for HA Tools";
      support.querySelector(".support-dismiss").setAttribute("aria-label", polish ? "Ukryj link wsparcia" : "Dismiss support link");
    }
    root.querySelector(".confirm-dialog h3").textContent = polish ? "Potwierdzenie" : "Confirm";
    root.querySelector("#confirm-cancel").textContent = polish ? "Anuluj" : "Cancel";
    root.querySelector("#confirm-ok").textContent = polish ? "Przeładuj" : "Reload";
    const message = root.querySelector("#confirm-msg");
    if (message.textContent === previousText.confirmHardReload) message.textContent = t.confirmHardReload;
    if (this._confirmReviewedReload) message.textContent = this._reviewedReloadMessage();
    root.querySelectorAll("[data-selected-scope]").forEach(node => { node.textContent = polish ? "Wybrany zakres: wynik poniżej" : "Selected scope: result below"; });
    this._refreshPurgeConfirm();
    this._renderResult();
  }

  connectedCallback() {
    this._bindContextEvents();
    if (this._isSmall()) {
      // Home Assistant may set hass before the card is attached: draw on attach.
      this._renderSmall();
      this._refreshSmallStats();
      return;
    }
    this._invalidate();
    if (!this._rendered) this._render();
    this._refreshActionControls();
    this._collectStats();
  }

  _collectStats() {
    if (this._isSmall()) return this._refreshSmallStats();
    if (!this.isConnected || !this._authorized() || this._operationPromise) return Promise.resolve();
    if (this._statsPromise) {
      if (this._statsQueued) return this._statsQueued;
      const queued = this._statsPromise.then(() => {
        this._statsQueued = null;
        return this._collectStats();
      });
      this._statsQueued = queued;
      return queued;
    }
    if (this._pendingStats.size || this._pendingEffects.size) return Promise.resolve();
    const token = this._token();
    const pending = this._readOverview(token).finally(() => {
      if (this._statsPromise === pending) this._statsPromise = null;
    });
    this._statsPromise = pending;
    return pending;
  }

  _readLocalStats() {
    try {
      let size = 0, kept = 0, keptSize = 0;
      const count = localStorage.length;
      if (count > _PURGE_LIMIT) throw new Error('bounded');
      for (let i = 0; i < count; i++) {
        const key = localStorage.key(i);
        const bytes = (key.length + (localStorage.getItem(key) || '').length) * 2;
        size += bytes;
        if (_PURGE_EXCLUSIONS.has(key)) { kept++; keptSize += bytes; }
      }
      return { count, sizeKB: (size / 1024).toFixed(1), removable: count - kept, removableKB: ((size - keptSize) / 1024).toFixed(1) };
    } catch (_) { return { count: null, sizeKB: null, error: 'read_failed' }; }
  }

  _readSessionStats() {
    try {
      let size = 0;
      const count = sessionStorage.length;
      if (count > _PURGE_LIMIT) throw new Error('bounded');
      for (let i = 0; i < count; i++) {
        const key = sessionStorage.key(i);
        size += (key.length + (sessionStorage.getItem(key) || '').length) * 2;
      }
      return { count, sizeKB: (size / 1024).toFixed(1) };
    } catch (_) { return { count: null, sizeKB: null, error: 'read_failed' }; }
  }

  async _readOverview(token) {
    if (!this._current(token)) return;
    this._loading = true;
    if (!Object.keys(this._stats).length) this._showLoadingState();
    const stats = {};
    try {

    // localStorage
    stats.localStorage = this._readLocalStats();

    // sessionStorage
    stats.sessionStorage = this._readSessionStats();

    // API getters themselves can throw in sandboxed or policy-restricted contexts.
    try {
      const workers = navigator.serviceWorker;
      if (!workers || typeof workers.getRegistrations !== 'function') {
        stats.serviceWorkers = { count: null, scopes: [], unavailable: true };
      } else {
        const regs = await this._bounded(workers.getRegistrations());
        if (!this._current(token)) return;
        if (regs.length > _PURGE_LIMIT) throw new Error('bounded');
        stats.serviceWorkers = { count: regs.length, scopes: [] };
      }
    } catch (e) { stats.serviceWorkers = { count: null, scopes: [], error: 'read_failed' }; }

    if (!this._current(token)) return;
    try {
      const cacheApi = window.caches;
      if (!cacheApi || typeof cacheApi.keys !== 'function') {
        stats.cacheStorage = { count: null, caches: [], unavailable: true };
      } else {
        const names = await this._bounded(cacheApi.keys());
        if (!this._current(token)) return;
        if (names.length > _PURGE_LIMIT) throw new Error('bounded');
        const cacheDetails = [];
        for (const name of names) {
          if (!this._current(token)) return;
          let entries = null;
          // Preserve the existing count capability. The optional setting can
          // disable opening caches; selected purge readback never opens them.
          if (this._config?.inspect_cache_entries !== false && typeof cacheApi.open === 'function') {
            this._cacheOpening = Promise.resolve(cacheApi.open(name));
            const cache = await this._bounded(this._cacheOpening, true);
            if (!this._current(token)) return;
            const keys = await this._bounded(cache.keys());
            if (!this._current(token)) return;
            if (Array.isArray(keys)) entries = keys.length;
          }
          cacheDetails.push({ name, entries });
        }
        stats.cacheStorage = { count: names.length, caches: cacheDetails };
      }
    } catch (e) { stats.cacheStorage = { count: null, caches: [], error: 'read_failed' }; }

    if (!this._current(token)) return;
    // Loaded HACS scripts: the same set Reload tool scripts refreshes.
    try {
      stats.toolScripts = { count: this._observedToolScriptCount() };
    } catch (e) {
      stats.toolScripts = { count: null, unavailable: true };
    }

    // HA Frontend version
    try {
      const haEl = document.querySelector('home-assistant');
      if (haEl && haEl.hass) {
        stats.haVersion = haEl.hass.config?.version || 'unknown';
      }
    } catch (e) {
      stats.haVersion = 'unknown';
    }

    if (this._current(token)) this._stats = stats;
    } finally {
      if (this._current(token)) {
        this._loading = false;
        this._updateDisplay();
        // Service Workers and caches are not user data: the question may start naming them without asking twice.
        const summary = this._refreshPurgeConfirm();
        if (summary) this._confirmKind.holds = [...new Set([...this._confirmKind.holds, ...summary.holds.filter(store => store === 'sw' || store === 'cs')])];
      }
    }
  }



  _esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  _showLoadingState() {
    const root = this.shadowRoot;
    if (!root) return;
    const placeholder = `<span style="opacity:0.45">&#x23F3; ${this._lang === 'pl' ? 'Wczytywanie…' : 'Loading…'}</span>`;
    ['#stat-ls','#stat-ss','#stat-sw','#stat-cs','#stat-ts'].forEach(id => {
      const el = root.querySelector(id);
      if (el) el.innerHTML = placeholder;
    });
  }

  _updateDisplay() {
    const root = this.shadowRoot;
    if (!root) return;

    const setMarkup = (node, html) => {
      node.removeAttribute('data-selected-scope');
      if (node._overviewHtml === html && node._overviewRendered === node.innerHTML) return;
      const template = document.createElement('template');
      template.innerHTML = html;
      const patch = (oldNode, newNode) => {
        if (oldNode.nodeType !== newNode.nodeType || oldNode.nodeName !== newNode.nodeName) { oldNode.replaceWith(newNode.cloneNode(true)); return; }
        if (oldNode.nodeType === 3) { if (oldNode.data !== newNode.data) oldNode.data = newNode.data; return; }
        for (const attr of [...oldNode.attributes]) if (!newNode.hasAttribute(attr.name)) oldNode.removeAttribute(attr.name);
        for (const attr of [...newNode.attributes]) if (oldNode.getAttribute(attr.name) !== attr.value) oldNode.setAttribute(attr.name, attr.value);
        while (oldNode.childNodes.length > newNode.childNodes.length) oldNode.lastChild.remove();
        for (let i = 0; i < newNode.childNodes.length; i++) {
          if (!oldNode.childNodes[i]) oldNode.append(newNode.childNodes[i].cloneNode(true));
          else patch(oldNode.childNodes[i], newNode.childNodes[i]);
        }
      };
      const wrapper = document.createElement('div'); wrapper.append(template.content);
      while (node.childNodes.length > wrapper.childNodes.length) node.lastChild.remove();
      for (let i = 0; i < wrapper.childNodes.length; i++) {
        if (!node.childNodes[i]) node.append(wrapper.childNodes[i].cloneNode(true));
        else patch(node.childNodes[i], wrapper.childNodes[i]);
      }
      node._overviewHtml = html;
      node._overviewRendered = node.innerHTML;
    };
    const t = this._t;
    const s = this._stats, pl = this._lang === 'pl';
    if (!this._authorized()) return;

    // Update stat cards
    const lsEl = root.querySelector('#stat-ls');
    if (lsEl && s.localStorage) {
      setMarkup(lsEl, s.localStorage.error
        ? `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`
        : `<span class="stat-num">${s.localStorage.count}</span> ${_pcWordHtml(s.localStorage.count, 'key', pl)}${s.localStorage.sizeKB == null ? '' : ` <span class="stat-sub">(${_pcSizeHtml(s.localStorage.sizeKB, pl)})</span>`}`);
    }

    const ssEl = root.querySelector('#stat-ss');
    if (ssEl && s.sessionStorage) {
      setMarkup(ssEl, s.sessionStorage.error
        ? `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`
        : `<span class="stat-num">${s.sessionStorage.count}</span> ${_pcWordHtml(s.sessionStorage.count, 'key', pl)}${s.sessionStorage.sizeKB == null ? '' : ` <span class="stat-sub">(${_pcSizeHtml(s.sessionStorage.sizeKB, pl)})</span>`}`);
    }

    const swEl = root.querySelector('#stat-sw');
    if (swEl && s.serviceWorkers) {
      if (s.serviceWorkers.error) {
        setMarkup(swEl, `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`);
      } else if (s.serviceWorkers.unavailable) {
        setMarkup(swEl, `<span class="stat-num stat-unavail">\u2014</span> <span class="stat-sub"><span data-locale-text="statUnavailable">${t.statUnavailable}</span></span>`);
      } else {
        setMarkup(swEl, `<span class="stat-num">${s.serviceWorkers.count}</span> ${_pcWordHtml(s.serviceWorkers.count, 'registered', pl)}`);
      }
    }

    const csEl = root.querySelector('#stat-cs');
    if (csEl && s.cacheStorage) {
      if (s.cacheStorage.error) {
        setMarkup(csEl, `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`);
      } else if (s.cacheStorage.unavailable) {
        setMarkup(csEl, `<span class="stat-num stat-unavail">\u2014</span> <span class="stat-sub"><span data-locale-text="statUnavailable">${t.statUnavailable}</span></span>`);
      } else {
      const total = s.cacheStorage.caches.every(c => Number.isInteger(c.entries)) ? s.cacheStorage.caches.reduce((sum, c) => sum + c.entries, 0) : null;
      setMarkup(csEl, `<span class="stat-num">${s.cacheStorage.count}</span> ${_pcWordHtml(s.cacheStorage.count, 'cache', pl)}${total == null ? '' : ` <span class="stat-sub">(${_pcCountHtml(total, 'entry', pl)})</span>`}`);
      }
    }

    const tsEl = root.querySelector('#stat-ts');
    if (tsEl && s.toolScripts) {
      const count = Number.isInteger(s.toolScripts.count) ? s.toolScripts.count : null;
      setMarkup(tsEl, count == null ? '<span class="stat-num stat-unavail">—</span>' : `<span class="stat-num">${count}</span> ${_pcWordHtml(count, 'script', pl)}`);
    }

    // HA version
    const verEl = root.querySelector('#ha-version');
    if (verEl && s.haVersion) {
      verEl.textContent = s.haVersion;
    }

    // localStorage keys detail
    this._renderLsKeys();
  }

  _renderLsKeys(snapshotNames = null) {
    const container = this.shadowRoot?.querySelector('#ls-keys');
    if (!container) return;
    if (!this._authorized() || !this._stats.localStorage) { container.textContent = ''; return; }
    const t = this._t;
    const escapeValue = (value) => this._esc(String(value == null ? '' : value));

    const readFailed = () => { container.innerHTML = `<span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`; };
    if (this._stats.localStorage?.error) { readFailed(); return; }
    const keys = [];
    try {
    if (snapshotNames) {
      keys.push(...snapshotNames.filter(key => !_PURGE_EXCLUSIONS.has(key)).map(key => ({ key, sizeKB: '—' })));
    } else {
    if (localStorage.length > _PURGE_LIMIT) throw new Error('bounded');
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (typeof key !== 'string' || key.length > _PURGE_NAME_LIMIT) throw new Error('bounded');
      const val = localStorage.getItem(key) || '';
      const sizeB = (key.length + val.length) * 2;
      keys.push({ key, sizeKB: (sizeB / 1024).toFixed(1) });
    }
    } } catch (e) { readFailed(); return; }
    keys.sort((a, b) => parseFloat(b.sizeKB) - parseFloat(a.sizeKB));

    const html = keys.filter(k => !_PURGE_EXCLUSIONS.has(k.key)).map(k => `
      <div class="key-row">
        <span class="key-name" title="${escapeValue(k.key)}">${escapeValue(k.key.length > 40 ? k.key.substring(0, 37) + '...' : k.key)}</span>
        <span class="key-size">${k.sizeKB === '—' ? '—' : _pcSizeHtml(k.sizeKB, this._lang === 'pl')}</span>
        <button class="btn-sm btn-danger" data-key="${escapeValue(k.key)}" title="${t.deleteKey}" aria-label="${t.deleteKey}: ${escapeValue(k.key)}">\u2715</button>
      </div>
    `).join('');

    if (container._renderedKeys === html && container.children.length === keys.filter(k => !_PURGE_EXCLUSIONS.has(k.key)).length) return;
    container._renderedKeys = html;
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const child of [...container.children]) if (!child.classList.contains('key-row')) child.remove();
    const existing = new Map([...container.querySelectorAll('.key-row')].map(row => [row.querySelector('button[data-key]')?.dataset.key, row]));
    const wanted = new Set();
    for (const fresh of [...template.content.children]) {
      const freshButton = fresh.querySelector('button[data-key]');
      const key = freshButton.dataset.key;
      wanted.add(key);
      const row = existing.get(key);
      if (row) {
        const size = row.querySelector('.key-size');
        if (size.textContent !== fresh.querySelector('.key-size').textContent) size.textContent = fresh.querySelector('.key-size').textContent;
      } else {
        freshButton.addEventListener('click', () => {
          this._confirmPurge('deleteKey', () => this._runSelected('deleteKey', ['localStorage'], key), key);
        });
        container.append(fresh);
        existing.set(key, fresh);
      }
    }
    for (const [key, row] of existing) if (!wanted.has(key)) row.remove();
    const active = this.shadowRoot.activeElement;
    const ordered = keys.filter(k => !_PURGE_EXCLUSIONS.has(k.key));
    ordered.forEach((entry, index) => {
      const row = existing.get(entry.key);
      if (row && container.children[index] !== row) container.insertBefore(row, container.children[index] || null);
    });
    if (!ordered.length) {
      const empty = document.createElement('p');
      empty.className = 'stat-sub ls-empty';
      empty.dataset.localeText = 'lsEmpty';
      empty.textContent = t.lsEmpty;
      container.append(empty);
    }
    if (active?.isConnected && this.shadowRoot.activeElement !== active) active.focus({preventScroll: true});
  }

  _authorized() {
    const user = this._hass?.user;
    // These are this browser's APIs, usable by household members and offline.
    // There are no privileged HA aggregate reads in Purge Cache.
    return user?.is_active !== false;
  }

  _authoritySignature(hass = this._hass) {
    const user = hass?.user;
    try {
      return JSON.stringify([user?.id ?? null, user?.is_admin === true, user?.is_active !== false,
        (user?.groups || []).map(group => typeof group === 'string' ? group : group?.id ?? null).sort(),
        Array.isArray(user?.group_ids) ? [...user.group_ids].sort() : [], hass?.connection?.connected ?? null,
        // Instance identity only: never serialize the full config (components list).
        ['location_name', 'time_zone', 'version', 'internal_url', 'external_url'].map(field => hass?.config?.[field] ?? null),
        window.location.origin]);
    } catch (_) { return null; }
  }

  _bindContextEvents() {
    const connection = this._hass?.connection || null;
    if (connection !== this._boundConnection) {
      this._boundConnection?.removeEventListener?.('ready', this._contextEvent);
      this._boundConnection?.removeEventListener?.('disconnected', this._contextEvent);
      this._boundConnection = connection; this._connectionBound = false;
    }
    if (this.isConnected && connection?.addEventListener && !this._connectionBound) {
      connection.addEventListener('ready', this._contextEvent);
      connection.addEventListener('disconnected', this._contextEvent);
      this._connectionBound = true;
    }
    if (this.isConnected && !this._browserBound) {
      window.addEventListener('online', this._contextEvent);
      window.addEventListener('offline', this._contextEvent);
      window.addEventListener('storage', this._overviewEvent);
      window.addEventListener('focus', this._overviewEvent);
      document.addEventListener('visibilitychange', this._visibilityEvent);
      this._browserBound = true;
    }
  }

  _operationExpired() {
    return this._operationTimedOut || this._operationDeadline !== null && Date.now() >= this._operationDeadline;
  }

  _token() {
    return { epoch: this._epoch, signature: this._authoritySignature(), connection: this._hass?.connection };
  }

  _current(token) {
    if (token.epoch !== this._epoch) return false;
    if (!this.isConnected || !this._authorized() || token.signature === null ||
        token.signature !== this._authoritySignature() || token.connection !== this._hass?.connection) {
      this._invalidate();
      return false;
    }
    return true;
  }

  _invalidate() {
    this._epoch++;
    if (this._reloadTimer) clearTimeout(this._reloadTimer);
    this._reloadTimer = null;
    this._fetchController?.abort();
    this._closeConfirm(false);
    this._actionResult = null;
    this._stats = {};
    this._loading = false;
    for (const id of ['purge-result', 'ls-keys', 'action-log', 'stat-ls', 'stat-ss', 'stat-sw', 'stat-cs', 'stat-ts', 'ha-version']) {
      const node = this.shadowRoot?.getElementById(id);
      if (node) node.textContent = '';
    }
    this._refreshActionControls();
  }

  _refreshActionControls() {
    const disabled = !this.isConnected || !this._authorized() || !!this._operationPromise || this._effectsPending();
    // Clicks on disabled buttons send no event: a series of clicks can only end after the buttons work again.
    if (this._controlsDisabled && !disabled && this._clickSeries) this._clickSeries.at = performance.now();
    this._controlsDisabled = disabled;
    this.shadowRoot?.querySelectorAll('.action-btn, button[data-key]').forEach(button => {
      button.disabled = disabled || (button.id === 'btn-hard-reload' && this._actionResult && !['success', 'no_data'].includes(this._actionResult.status));
    });
  }

  // The overview opens a cache only to count its entries. An action waits for that instead of being ignored.
  _effectsPending() {
    return [...this._pendingEffects].some(effect => effect !== this._cacheOpening);
  }

  async _bounded(promise, mayWrite = false) {
    const raw = Promise.resolve(promise);
    const pending = this._operationPromise || mayWrite ? this._pendingEffects : this._pendingStats;
    pending.add(raw);
    const settled = () => { pending.delete(raw); this._refreshActionControls(); };
    raw.then(settled, settled);
    let timer;
    const remaining = this._operationDeadline === null ? 5000 : Math.max(0, Math.min(5000, this._operationDeadline - Date.now()));
    try {
      return await Promise.race([raw, new Promise((_, reject) => {
        timer = setTimeout(() => {
          if (this._operationPromise) this._operationTimedOut = true;
          reject(new Error('unconfirmed'));
        }, remaining);
      })]);
    } finally { clearTimeout(timer); }
  }

  _emptyComponent(store) {
    const units = { localStorage: 'keys', sessionStorage: 'keys', cacheStorage: 'caches', serviceWorkers: 'registrations', toolScripts: 'refetches' };
    return { store, unit: units[store], status: 'unconfirmed', before: null, after: null,
      removed: null, failed: null, unknown: null, untouched: null,
      beforeNames: [], afterNames: [], removedNames: [], failedNames: [], reason: 'read_unavailable' };
  }

  async _snapshot(store, key, token) {
    if (!this._current(token)) return null;
    if (this._operationExpired()) throw new Error('unconfirmed');
    if (store === 'localStorage' || store === 'sessionStorage') {
      const api = window[store];
      if (key != null) {
        if (typeof key !== 'string' || key.length > _PURGE_NAME_LIMIT) throw new Error('bounded');
        // Read existence only: values never enter a snapshot or result.
        return { api, names: api.getItem(key) === null ? [] : [key], untouched: null };
      }
      const length = api.length;
      if (!Number.isInteger(length) || length < 0 || length > _PURGE_LIMIT) throw new Error('bounded');
      const names = [], excluded = [];
      for (let index = 0; index < length; index++) {
        const name = api.key(index);
        if (typeof name !== 'string' || name.length > _PURGE_NAME_LIMIT) throw new Error('bounded');
        (store === 'localStorage' && _PURGE_EXCLUSIONS.has(name) ? excluded : names).push(name);
      }
      if (api.length !== length || new Set([...names, ...excluded]).size !== length) throw new Error('unstable');
      return { api, names, untouched: excluded.length };
    }
    if (store === 'cacheStorage') {
      const api = window.caches;
      if (!api || typeof api.keys !== 'function' || typeof api.delete !== 'function') throw new Error('unavailable');
      const names = await this._bounded(api.keys());
      if (!this._current(token)) return null;
      if (!Array.isArray(names) || names.length > _PURGE_LIMIT || names.some(name => typeof name !== 'string' || name.length > _PURGE_NAME_LIMIT) || new Set(names).size !== names.length) throw new Error('bounded');
      // Do not open cache names to count entries: opening could recreate a deleted cache.
      return { api, names, untouched: null };
    }
    const api = navigator.serviceWorker;
    if (!api || typeof api.getRegistrations !== 'function') throw new Error('unavailable');
    const registrations = await this._bounded(api.getRegistrations());
    if (!this._current(token)) return null;
    if (!Array.isArray(registrations) || registrations.length > _PURGE_LIMIT) throw new Error('bounded');
    const names = registrations.map(registration => registration.scope);
    if (names.some(name => typeof name !== 'string' || name.length > _PURGE_NAME_LIMIT) || new Set(names).size !== names.length) throw new Error('bounded');
    return { api, registrations, names, untouched: null };
  }

  async _produce(store, key, token) {
    const row = this._emptyComponent(store);
    // Without https a browser offers no Service Workers or Cache Storage at all: there is nothing
    // to remove, which is a complete answer and must not block the page reload.
    let before;
    try {
      if ((store === 'cacheStorage' && !window.caches) || (store === 'serviceWorkers' && !navigator.serviceWorker)) {
        return Object.assign(row, { status: 'no_data', reason: 'not_offered' });
      }
    } catch (_) { return row; }
    try { before = await this._snapshot(store, key, token); }
    catch (_) { return row; }
    if (!before || !this._current(token)) return null;
    row.before = before.names.length;
    if (store !== 'serviceWorkers') row.beforeNames = [...before.names];
    row.untouched = before.untouched;
    row.removed = 0; row.failed = 0; row.unknown = 0;
    row.reason = null;
    if (store === 'cacheStorage') row.entries = { before: null, after: null, reason: 'not_measured' };
    const outcomes = new Map();
    const uncertain = () => {
      row.after = null; row.removed = null; row.failed = null;
      row.unknown = before.names.length; row.status = 'unconfirmed'; row.reason = 'pending_effect';
      return row;
    };
    for (let index = 0; index < before.names.length; index++) {
      if (!this._current(token)) return null;
      if (this._operationExpired()) return uncertain();
      const name = before.names[index];
      // UI-owned dismissal persistence cannot be deleted via a direct per-key call either.
      if (store === 'localStorage' && _PURGE_EXCLUSIONS.has(name)) {
        outcomes.set(name, 'untouched'); continue;
      }
      try {
        let acknowledged;
        if (store === 'localStorage' || store === 'sessionStorage') {
          before.api.removeItem(name); acknowledged = true;
        } else if (store === 'cacheStorage') {
          acknowledged = (await this._bounded(before.api.delete(name))) === true;
        } else {
          acknowledged = (await this._bounded(before.registrations[index].unregister())) === true;
        }
        if (!this._current(token)) return null;
        outcomes.set(name, acknowledged ? 'ack' : 'not_acknowledged');
      } catch (_) {
        if (!this._current(token)) return null;
        // A rejection/timeout may follow an unknown side effect. Readback decides below.
        outcomes.set(name, 'not_acknowledged');
        if (this._operationExpired() || this._pendingEffects.size) return uncertain();
      }
    }
    let after;
    try { after = await this._snapshot(store, key, token); }
    catch (_) {
      if (!this._current(token)) return null;
      row.unknown = before.names.length; row.reason = 'readback_unavailable';
      row.status = 'unconfirmed'; return row;
    }
    if (!after || !this._current(token)) return null;
    row.after = after.names.length;
    row.untouchedAfter = after.untouched;
    if (store !== 'serviceWorkers') row.afterNames = [...after.names];
    const remaining = new Set(after.names);
    for (const name of before.names) {
      const outcome = outcomes.get(name);
      if (outcome === 'untouched') { row.untouched = (row.untouched ?? 0) + 1; continue; }
      if (outcome === 'ack' && !remaining.has(name)) {
        row.removed++; if (store !== 'serviceWorkers') row.removedNames.push(name);
      } else if (remaining.has(name)) {
        row.failed++; if (store !== 'serviceWorkers') row.failedNames.push(name);
      } else { row.unknown++; }
    }
    // New entries are independent observed survivors, never attributed removals.
    row.newEntries = after.names.filter(name => !before.names.includes(name)).length;
    if (row.before === 0) {
      row.status = row.newEntries ? 'unconfirmed' : 'no_data';
      row.reason = row.newEntries ? 'concurrent_add' : 'empty_scope';
      return row;
    }
    const incomplete = row.failed > 0 || row.unknown > 0 || row.newEntries > 0 || outcomes.has(key) && outcomes.get(key) === 'untouched';
    row.status = !incomplete ? 'success' : row.removed > 0 ? 'partial' : row.failed > 0 ? 'error' : 'unconfirmed';
    if (incomplete) row.reason = 'incomplete';
    return row;
  }

  async _consumeRefetch(response) {
    // Consume only same-origin script bytes, discard immediately; never retain payloads.
    const byteLimit = 8 * 1024 * 1024;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      let size = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) return;
          size += chunk.value?.byteLength ?? 0;
          if (size > byteLimit) throw new Error('bounded');
        }
      } finally { await reader.cancel().catch(() => {}); }
    }
    if (typeof response.arrayBuffer !== 'function') throw new Error('unconfirmed');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > byteLimit) throw new Error('bounded');
  }

  _observedToolScriptCount() {
    // Same discovery rule as _refetchScripts, synchronous and bounded.
    const seen = new Set();
    const resources = typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('resource') : [];
    const values = [...[...document.head.querySelectorAll('script[src]')].map(tag => tag.src), ...resources.map(entry => entry.name)];
    for (const value of values) {
      try {
        const url = new URL(value, window.location.href);
        if (url.origin !== window.location.origin || !/^\/(?:local\/community|hacsfiles)\/.+\.js$/.test(url.pathname)) continue;
        url.searchParams.delete('_force');
        seen.add(url.toString());
        if (seen.size > _PURGE_LIMIT) break;
      } catch (_) { /* Ignore resources that are not usable script URLs. */ }
    }
    return seen.size;
  }

  async _refetchScripts(token) {
    const row = this._emptyComponent('toolScripts');
    row.reason = 'refetch_unavailable';
    try {
      // Bound selected work, not unrelated HA resources. Yield during discovery so
      // the context/deadline can still invalidate a large host resource list.
      const candidates = new Set();
      const resources = typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('resource') : [];
      function* observed() {
        for (const tag of document.head.querySelectorAll('script[src]')) yield tag.src;
        for (const entry of resources) yield entry.name;
      }
      let inspected = 0;
      for (const value of observed()) {
        if (++inspected % 128 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        if (!this._current(token)) return null;
        if (this._operationExpired()) return row;
        try {
          const url = new URL(value, window.location.href);
          if (url.origin !== window.location.origin || !/^\/(?:local\/community|hacsfiles)\/.+\.js$/.test(url.pathname)) continue;
          url.searchParams.delete('_force');
          candidates.add(url.toString());
          if (candidates.size > _PURGE_LIMIT) return row;
        } catch (_) { /* Ignore resources that are not usable script URLs. */ }
      }
      const urls = [...candidates];
      row.before = urls.length; row.after = null; row.refetched = 0; row.failed = 0; row.unknown = 0;
      if (!urls.length) { row.after = 0; row.status = 'no_data'; row.reason = 'no_scripts_found'; return row; }
      const completed = [];
      this._fetchController = new AbortController();
      for (const value of urls) {
        if (!this._current(token)) return null;
        if (this._operationExpired()) break;
        // Same URL the page loads (incl. ?hacstag=), so the refreshed response
        // replaces the stale HTTP cache entry used by the next normal reload.
        const url = new URL(value, window.location.href);
        try {
          const response = await this._bounded(fetch(url.toString(), { cache: 'reload', signal: this._fetchController.signal }));
          if (!this._current(token)) return null;
          if (response.ok === true) {
            await this._bounded(this._consumeRefetch(response));
            if (!this._current(token)) return null;
            if (this._operationExpired()) break;
            completed.push(url.toString());
          } else row.failed++;
        } catch (_) {
          if (!this._current(token)) return null;
          this._fetchController.abort();
          break;
        }
      }
      if (!this._current(token)) return null;
      // Fetch resolves on response headers; fully consuming the body is a
      // separate completion check. Refetch has no persistent deletion effect to
      // read back: this confirms downloaded bytes, never execution or HTTP purge.
      // Resource Timing is discovery only, so a full/disabled global buffer cannot
      // hide a completed body. Rejection, partial body and deadline stay unknown.
      row.refetched = completed.length;
      row.after = row.refetched;
      row.unknown = urls.length - row.refetched - row.failed;
      row.status = row.failed === 0 && row.unknown === 0 ? 'success' : row.refetched > 0 ? 'partial' : row.failed > 0 ? 'error' : 'unconfirmed';
      row.reason = row.status === 'success' ? 'refetched_not_executed' : 'refetch_incomplete';
      return row;
    } catch (_) { return row; }
    finally { this._fetchController?.abort(); this._fetchController = null; }
  }

  _applySelectedReadback(row, key) {
    const ids = { localStorage: 'stat-ls', sessionStorage: 'stat-ss', serviceWorkers: 'stat-sw', cacheStorage: 'stat-cs', toolScripts: 'stat-ts' };
    const node = this.shadowRoot.querySelector('#' + ids[row.store]);
    if (!node) return;
    const t = this._t;
    node.removeAttribute('data-selected-scope');
    if (key != null || row.store === 'toolScripts') {
      // Exact-key and script-refetch scopes cannot infer the whole-store/registry statistic.
      node.setAttribute('data-selected-scope', '');
      node.textContent = this._lang === 'pl' ? 'Wybrany zakres: wynik poniżej' : 'Selected scope: result below';
      return;
    }
    if (row.reason === 'not_offered') {
      this._stats[row.store] = { count: null, scopes: [], caches: [], unavailable: true };
      node.innerHTML = `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statUnavailable">${t.statUnavailable}</span></span>`;
      return;
    }
    if (row.after == null) {
      this._stats[row.store] = { count: null, error: 'read_failed' };
      node.innerHTML = `<span class="stat-num stat-unavail">—</span> <span data-locale-text="statReadFailed">${t.statReadFailed}</span>`;
      if (row.store === 'localStorage') this.shadowRoot.querySelector('#ls-keys').textContent = t.statReadFailed;
      return;
    }
    const count = row.after + (row.store === 'localStorage' ? row.untouchedAfter ?? 0 : 0);
    const word = row.store === 'serviceWorkers' ? 'registered' : row.store === 'cacheStorage' ? 'cache' : 'key';
    this._stats[row.store] = row.store === 'cacheStorage'
      ? { count, caches: row.afterNames.map(name => ({ name, entries: null })) }
      : { count, sizeKB: null, removable: row.after, scopes: [] };
    node.innerHTML = `<span class="stat-num">${count}</span> ${_pcWordHtml(count, word, this._lang === 'pl')}`;
    if (row.store === 'localStorage') this._renderLsKeys(row.afterNames);
  }

  _runSelected(action, stores, key = null) {
    if (!this.isConnected || !this._authorized()) return Promise.resolve(null);
    if (this._operationPromise) return this._operationPromise;
    if (this._effectsPending()) return Promise.resolve(this._actionResult);
    const opening = this._pendingEffects.has(this._cacheOpening) ? this._cacheOpening : null;
    this._operationTimedOut = false; this._operationDeadline = Date.now() + 15000;
    this._epoch++; // In-flight overview reads cannot overwrite the action's newer evidence.
    const token = this._token();
    this._closeConfirm(false);
    this._actionResult = null;
    this._renderResult();
    // Yield once so the coalescing slot is installed before any producer runs.
    const operation = Promise.resolve().then(async () => {
      // An open that ends later could bring a deleted cache back.
      if (opening) await this._bounded(opening.catch(() => {}));
      const components = [];
      for (const store of stores) {
        if (!this._current(token)) return null;
        if (this._operationExpired()) { components.push(this._emptyComponent(store)); continue; }
        const row = store === 'toolScripts' ? await this._refetchScripts(token) : await this._produce(store, key, token);
        if (!row || !this._current(token)) return null;
        components.push(row);
      }
      if (!this._current(token)) return null;
      const allEmpty = components.every(row => row.status === 'no_data');
      const allComplete = components.every(row => row.status === 'success' || row.status === 'no_data');
      const status = allEmpty ? 'no_data' : allComplete ? 'success' : components.some(row => row.status === 'success' || row.status === 'partial') ? 'partial' : components.some(row => row.status === 'error') ? 'error' : 'unconfirmed';
      this._actionResult = { action, status, components, epoch: token.epoch,
        httpCache: { status: 'unconfirmed', before: null, after: null, removed: null, reason: 'not_verifiable_by_browser_js' } };
      for (const row of components) this._applySelectedReadback(row, key);
      this._renderResult();
      this._addLog(allComplete ? (this._lang === 'pl' ? 'Wynik akcji jest gotowy do przeglądu.' : 'Action result is ready for review.') : (this._lang === 'pl' ? 'Błąd akcji: wynik niedostępny lub niepełny.' : 'Action error: result unavailable or incomplete.'), allComplete ? 'info' : 'error');
      if (key != null) {
        const button = [...this.shadowRoot.querySelectorAll('button[data-key]')].find(node => node.dataset.key === key);
        if (components[0]?.removed === 1) button?.closest('.key-row')?.remove();
        this.shadowRoot.querySelector('#keys-toggle')?.focus();
      }
      return this._actionResult;
    }).catch(() => {
      if (!this._current(token)) return null;
      this._actionResult = { action, status: 'unconfirmed', components: stores.map(store => this._emptyComponent(store)), epoch: token.epoch,
        httpCache: { status: 'unconfirmed', before: null, after: null, removed: null, reason: 'not_verifiable_by_browser_js' } };
      this._renderResult();
      this._addLog(this._lang === 'pl' ? 'Nie można potwierdzić wyniku.' : 'Result could not be confirmed.', 'error');
      return this._actionResult;
    }).finally(() => {
      if (this._operationPromise === operation) { this._operationPromise = null; this._operationDeadline = null; }
      if (key != null && this._current(token)) {
        this._stats.localStorage = this._readLocalStats();
        this.shadowRoot.querySelector('#stat-ls')?.removeAttribute('data-selected-scope');
        this._updateDisplay();
      }
      this._refreshActionControls();
    });
    this._operationPromise = operation;
    this._refreshActionControls();
    return operation;
  }

  _purgeLocalStorage() { return this._runSelected('localStorage', ['localStorage']); }
  _purgeSessionStorage() { return this._runSelected('sessionStorage', ['sessionStorage']); }
  _purgeServiceWorkers() { return this._runSelected('serviceWorkers', ['serviceWorkers']); }
  _purgeCacheStorage() { return this._runSelected('cacheStorage', ['cacheStorage']); }
  _forceReloadTools() { return this._runSelected('refetchScripts', ['toolScripts']); }
  _purgeAll() { return this._runSelected('all', ['localStorage', 'sessionStorage', 'serviceWorkers', 'cacheStorage', 'toolScripts']); }
  _purgeCachesOnly() { return this._runSelected('cachesOnly', ['serviceWorkers', 'cacheStorage']); }

  _renderResult() {
    const container = this.shadowRoot?.querySelector('#purge-result');
    if (!container) return;
    if (!this._authorized() || !this._actionResult) { container.textContent = ''; return; }
    const pl = this._lang === 'pl';
    const ui = createUiV3({ language: this._lang });
    const labels = pl
      ? { before: 'Przed', after: 'Po', removed: 'Usunięte', failed: 'Nieusunięte', unknown: 'Nieznane', untouched: 'Wyłączone z usuwania (odczytane)', refetched: 'Pobrane ponownie' }
      : { before: 'Before', after: 'After', removed: 'Removed', failed: 'Failed', unknown: 'Unknown', untouched: 'Excluded (observed)', refetched: 'Refetched' };
    const units = { keys: 'key', caches: 'cache', registrations: 'registration', refetches: 'script' };
    const count = value => value == null ? (pl ? 'nieznane' : 'unknown') : String(value);
    const storeNames = pl
      ? { localStorage: 'localStorage', sessionStorage: 'sessionStorage', cacheStorage: 'Cache Storage', serviceWorkers: 'Service Workers', toolScripts: 'Skrypty narzędzi HA Tools' }
      : { localStorage: 'localStorage', sessionStorage: 'sessionStorage', cacheStorage: 'Cache Storage', serviceWorkers: 'Service Workers', toolScripts: 'HA Tools scripts' };
    const emptyMessages = pl
      ? { empty_scope: 'Brak elementów do usunięcia w wybranym magazynie.', no_scripts_found: 'Nie znaleziono pasujących skryptów HACS. Niczego nie pobrano.', not_offered: `Ta przeglądarka nie udostępnia tego magazynu pod tym adresem${_pcHttps(true)}. Nie ma tu czego usuwać.` }
      : { empty_scope: 'There was nothing to remove from the selected store.', no_scripts_found: 'No eligible HACS scripts were found. Nothing was fetched.', not_offered: `This browser does not offer this storage at this address${_pcHttps(false)}. There is nothing to remove here.` };
    container.innerHTML = `<h3>${pl ? 'Wynik wybranej akcji' : 'Selected action result'}</h3>${ui.statusHtml(this._actionResult.status)}` + this._actionResult.components.map(row => {
      if (row.reason === 'not_offered') return `<section class="purge-component"><h4>${this._esc(storeNames[row.store] || row.store)}</h4>${ui.statusHtml(row.status)}<p>${emptyMessages.not_offered}</p></section>`;
      const measured = value => Number.isSafeInteger(value) && value >= 0;
      const scale = Math.max(1, ...[row.before, row.after].filter(measured));
      const comparison = ['before', 'after'].map(field => {
        const value = row[field];
        const text = measured(value) ? _pcCount(value, units[row.unit], pl) : count(null);
        const bar = measured(value) ? `<div class="comparison-track" aria-hidden="true"><div class="comparison-fill" style="width:${value / scale * 100}%"></div></div>` : '';
        return `<div class="comparison-row"><span>${labels[field]}: ${text}</span>${bar}</div>`;
      }).join('');
      const fields = row.store === 'toolScripts' ? ['refetched', 'failed', 'unknown'] : ['removed', 'failed', 'unknown'];
      if (row.untouched != null) fields.push('untouched');
      return `<section class="purge-component"><h4>${this._esc(storeNames[row.store] || row.store)}</h4>${ui.statusHtml(row.status)}<div class="comparison">${comparison}</div><dl>${fields.map(field => `<div><dt>${labels[field]}</dt><dd>${count(row[field])}</dd></div>`).join('')}</dl>` +
        (row.removedNames.length ? `<p>${labels.removed}: ${row.removedNames.map(name => `<code>${this._esc(name)}</code>`).join(', ')}</p>` : '') +
        (row.failedNames.length ? `<p>${labels.failed}: ${row.failedNames.map(name => `<code>${this._esc(name)}</code>`).join(', ')}</p>` : '') +
        (row.status === 'no_data' && emptyMessages[row.reason] ? `<p>${emptyMessages[row.reason]}</p>` : '') +
        (row.store === 'toolScripts' ? `<p>${pl ? 'Pobranie nie oznacza wykonania skryptów.' : 'Refetch does not execute scripts.'}</p>` : '') +
        (row.store === 'serviceWorkers' ? `<p>${pl ? 'Usunięcie rejestracji nie kończy kontroli aktywnej strony; po przeglądzie wyniku potwierdź przeładowanie.' : 'Unregistration does not stop control of the active page; review the result before confirming reload.'}</p>` : '') +
        (row.store === 'cacheStorage' ? `<p>${pl ? 'Liczba wpisów cache: nieznana (nie odczytano).' : 'Cache entry counts: unknown (not read).'}</p>` : '') +
        (row.newEntries ? `<p>${pl ? 'Nowe wpisy po akcji' : 'New entries after action'}: ${row.newEntries}</p>` : '') + '</section>';
    }).join('') + (this._actionResult.action === 'all' ? '' : `<p>${pl ? 'Pozostałe magazyny: nie wybrano, nie sprawdzono.' : 'Other stores: not selected, not checked.'}</p>`) + `<p>${ui.statusHtml('unconfirmed')} ${pl ? 'Cache HTTP: nieznany; JavaScript przeglądarki nie może potwierdzić usunięcia.' : 'HTTP cache: unknown; browser JavaScript cannot verify deletion.'}</p><p>${['success', 'no_data'].includes(this._actionResult.status) ? (pl ? 'Przejrzyj wynik, a potem wybierz „Przeładuj stronę”.' : 'Review this result, then confirm Hard Reload separately.') : (pl ? 'Niepełny wynik pozostaje widoczny. Przeładowanie jest zablokowane do pomyślnego zakończenia wybranej akcji.' : 'Incomplete result remains visible. Reload is blocked until the selected action succeeds.')}</p>`;
    this._refreshActionControls();
  }

  _hardReload(reviewed = false) {
    if (reviewed !== true) return;
    if (!this.isConnected || !this._authorized() || this._operationPromise || this._effectsPending() || this._reloadTimer ||
        this._actionResult && !['success', 'no_data'].includes(this._actionResult.status)) return;
    const token = this._token();
    this._actionResult = { action: 'hardReload', status: 'unconfirmed', components: [], epoch: token.epoch,
      httpCache: { status: 'unconfirmed', before: null, after: null, removed: null, reason: 'not_verifiable_by_browser_js' } };
    this._renderResult();
    this._addLog(this._t.logHardReload, 'info');
    this._reloadTimer = setTimeout(() => {
      this._reloadTimer = null;
      if (!this._current(token)) return;
      window.location.reload();
    }, 1000);
  }

  // Log time in the user's Home Assistant clock: a 12-hour clock shows the hour like Home Assistant
  // ("9:00:05 PM"), a 24-hour clock keeps two digits ("09:00:05").
  _logTime(date = new Date()) {
    const language = this._lang === 'pl' ? 'pl-PL' : 'en-US', format = this._hass?.locale?.time_format;
    let cycle = format === '12' ? 'h12' : format === '24' ? 'h23' : undefined;
    if (!cycle) try { cycle = new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hourCycle; } catch (_) { cycle = 'h23'; }
    const twelve = cycle === 'h11' || cycle === 'h12';
    try { return new Intl.DateTimeFormat(language, { hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', second: '2-digit', hourCycle: twelve ? 'h12' : 'h23' }).format(date); }
    catch (_) { return date.toLocaleTimeString(language); }
  }

  _addLog(msg, type = 'info') {
    const logEl = this.shadowRoot?.querySelector('#action-log');
    if (!logEl || !this._authorized()) return;
    const time = this._logTime();
    const typeClass = type === 'success' ? 'log-success' : type === 'error' ? 'log-error' : 'log-info';
    const entry = document.createElement('div');
    entry.className = `log-entry ${typeClass}`;
    entry.innerHTML = `<span class="log-time">${time}</span> ${this._esc(msg)}`;
    logEl.prepend(entry);
    while (logEl.children.length > 30) logEl.lastElementChild.remove();
  }

  _render() {
    if (!this._hass) return;
    const t = this._t;
    const previousLog = this.shadowRoot.querySelector("#action-log")?.innerHTML;
    this._rendered = true;
    this.shadowRoot.innerHTML = `
      <style>${HA_PURGE_CACHE_BENTO_CSS}
${createUiV3({ language: this._lang }).css}
/* === HA Tools split — premium banners (donate / intro / prereq) === */

/* Donation footer — diamond top */
.donate-section {  margin: 24px 0 4px; padding: 20px 24px; position: relative; overflow: hidden;  background: linear-gradient(135deg, rgba(99,102,241,0.06), rgba(236,72,153,0.06));  border: 1px solid rgba(99,102,241,0.18); border-radius: var(--bento-radius-md, 18px);  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px;  font-family: 'Inter', -apple-system, sans-serif;}
.donate-section:not([data-source="own-card"])::before {  content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px;  background: linear-gradient(90deg, #6366f1, #8b5cf6, #ec4899);}
.donate-section .donate-text { flex: 1; min-width: 240px; }
.donate-section h3 {  margin: 0 0 6px; font-size: 16px; font-weight: 700; letter-spacing: -0.02em;  background: linear-gradient(135deg, #6366f1, #ec4899);  -webkit-background-clip: text; background-clip: text; color: transparent;}
.donate-section p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--bento-text-secondary, #57534e); letter-spacing: -0.005em; }
:host(.bento-dark) .donate-section { background: linear-gradient(135deg, rgba(129,140,248,0.10), rgba(244,114,182,0.10)); border-color: rgba(129,140,248,0.25); }
:host(.bento-dark) .donate-section h3 { background: linear-gradient(135deg, #a5b4fc, #f9a8d4); -webkit-background-clip: text; background-clip: text; color: transparent; }
:host(.bento-dark) .donate-section p { color: #d6d3d1; }
@media (max-width: 600px) {  .donate-section { flex-direction: column; text-align: center; padding: 18px; }  .donate-buttons { justify-content: center; width: 100%; } }

/* Prereq banner — premium */

/* First-run intro banner — premium */



        
/* ===== BENTO DESIGN SYSTEM (local fallback) ===== */

:host {
  --bento-primary: var(--primary-color, #3B82F6);
  --bento-primary-hover: color-mix(in srgb, var(--primary-color, #3B82F6) 85%, #000);
  --bento-primary-light: color-mix(in srgb, var(--primary-color, #3B82F6) 8%, transparent);
  --bento-success: var(--success-color, #10B981);
  --bento-success-light: color-mix(in srgb, var(--success-color, #10B981) 8%, transparent);
  --bento-error: var(--error-color, #EF4444);
  --bento-error-light: color-mix(in srgb, var(--error-color, #EF4444) 8%, transparent);
  --bento-warning: var(--warning-color, #F59E0B);
  --bento-warning-light: color-mix(in srgb, var(--warning-color, #F59E0B) 8%, transparent);
  --bento-bg: var(--primary-background-color, #F8FAFC);
  --bento-card: var(--card-background-color, #FFFFFF);
  --bento-border: var(--divider-color, #E2E8F0);
  --bento-text: var(--primary-text-color, #1E293B);
  --bento-text-secondary: var(--secondary-text-color, #64748B);
  --bento-text-muted: var(--disabled-text-color, #94A3B8);
  --bento-radius-xs: 6px;
  --bento-radius-sm: 10px;
  --bento-radius-md: 16px;
  --bento-shadow-sm: 0 1px 3px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.06);
  --bento-shadow-md: 0 4px 12px rgba(0,0,0,0.05), 0 2px 4px rgba(0,0,0,0.04);
  --bento-shadow-lg: 0 8px 25px rgba(0,0,0,0.06), 0 4px 10px rgba(0,0,0,0.04);
  --bento-transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

:host {
          display: block;
          font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
          color: var(--primary-text-color, #1a1a2e);
          --pc-primary: var(--bento-primary);
          --pc-primary-hover: var(--bento-primary-hover);
          --pc-danger: var(--bento-error);
          --pc-danger-hover: #DC2626;
          --pc-success: var(--bento-success);
          --pc-warning: var(--bento-warning);
          --pc-bg: var(--bento-card);
          --pc-border: var(--bento-border);
          --pc-text: var(--bento-text);
          --pc-text-sec: var(--bento-text-secondary);
          --pc-radius: var(--bento-radius-sm);
        }

        * { box-sizing: border-box; }
        .card { max-width: 900px; margin: 0 auto; padding: 16px; box-sizing: border-box; max-width: 100%; overflow: hidden;
  background: var(--bento-card) !important;
  border: 1px solid var(--bento-border) !important;
  border-radius: var(--bento-radius-md) !important;
  box-shadow: var(--bento-shadow-sm);
}
        h2 { font-size: 20px; font-weight: 700; margin: 0 0 4px; }
        .subtitle { color: var(--bento-text-secondary); font-size: 13px; margin-bottom: 20px; }
        .ha-ver { font-size: 12px; color: var(--bento-text-secondary); font-weight: 400; }

        /* Stats Grid */
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
          gap: 12px;
          margin-bottom: 20px;
          box-sizing: border-box;
          max-width: 100%;
          overflow: hidden;
        }
        .stat-card {
          background: var(--bento-bg);
          border: 1.5px solid var(--bento-border);
          border-radius: var(--bento-radius-sm);
          padding: 14px;
          box-sizing: border-box;
          min-width: 0;
        }
        .stat-label { font-size: 12px; font-weight: 600; color: var(--bento-text-secondary); letter-spacing: 0.04em; margin-bottom: 6px; word-break: normal; }
        .stat-value { font-size: 13px; font-weight: 500; word-break: break-word; overflow: hidden; }
        .stat-sub [data-count-text], .stat-sub [data-size-kb] { white-space: nowrap; }
        /* Reserve space for counts plus optional storage details during background reads. */
        #stat-ls, #stat-ss, #stat-cs { min-block-size: 48px; }
        .stat-num { font-size: 22px; font-weight: 700; color: var(--bento-primary); }
        .stat-sub { font-size: 12px; color: var(--bento-text-secondary); }

        /* Actions */
        .actions-grid {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 20px;
          box-sizing: border-box;
          max-width: 100%;
          overflow: hidden;
        }
        .action-btn {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 14px 16px;
          border: 1.5px solid var(--bento-border);
          border-radius: var(--bento-radius-sm);
          background: var(--bento-bg);
          cursor: pointer;
          text-align: left;
          font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, system-ui, sans-serif));
          font-size: 14px;
          font-weight: 500;
          color: var(--bento-text);
          transition: all 0.15s ease;
          box-sizing: border-box;
          min-width: 0;
          word-break: break-word;
          overflow: hidden;
        }
        .action-btn:hover { border-color: var(--bento-primary); background: rgba(59, 130, 246, 0.04); }
        .action-btn .action-icon { font-size: 20px; flex-shrink: 0; }
        .action-btn .action-label { line-height: 1.3; word-break: break-word; overflow: hidden; }
        .action-btn .action-desc { font-size: 12px; color: var(--bento-text-secondary); font-weight: 400; word-break: break-word; overflow: hidden; }

        .action-btn.danger { border-color: var(--bento-error, #dc2626); }
        .action-group-title { margin: 8px 0 0; font-size: 14px; }
        .help-details { margin-top: 20px; }
        .help-details summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
        .action-btn.danger:hover { border-color: var(--bento-error); background: rgba(239, 68, 68, 0.04); }

        .action-btn.primary { border-color: var(--bento-primary); background: rgba(59, 130, 246, 0.06); }
        .action-btn.primary:hover { background: var(--bento-bg); color: var(--bento-text); box-shadow: 0 0 0 1px var(--bento-primary); }

        /* Log */
        .log-section {
          border: 1.5px solid var(--bento-border);
          border-radius: var(--bento-radius-sm);
          overflow: hidden;
          margin-bottom: 20px;
        }
        .log-header {
          padding: 10px 14px;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--bento-text-secondary);
          border-bottom: 1px solid var(--bento-border);
          background: rgba(0,0,0,0.02);
        }
        .log-section:has(#action-log:empty) { display: none; }
        #action-log {
          max-height: 200px;
          overflow-y: auto;
          padding: 8px;
        }
        .log-entry {
          padding: 6px 10px;
          font-size: 12px;
          border-radius: 6px;
          margin-bottom: 4px;
        }
        .log-success { background: var(--bento-success-light); color: color-mix(in srgb, var(--bento-success) 55%, var(--primary-text-color, #1c1917)); }
        .log-error { background: var(--bento-error-light); color: color-mix(in srgb, var(--bento-error) 55%, var(--primary-text-color, #1c1917)); }
        .log-info { background: var(--bento-primary-light); color: color-mix(in srgb, var(--bento-primary) 55%, var(--primary-text-color, #1c1917)); }
        .log-time { font-weight: 600; margin-right: 8px; color: var(--bento-text-secondary); opacity: 1; }

        /* LS Keys */
        .keys-section {
          border: 1.5px solid var(--bento-border);
          border-radius: var(--bento-radius-sm);
          overflow: hidden;
        }
        .card-title { min-width: 0; overflow-wrap: anywhere; }
        .keys-header { width: 100%; border: 0; text-align: left; font-family: inherit;
          padding: 10px 14px;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--bento-text-secondary);
          border-bottom: 1px solid var(--bento-border);
          background: rgba(0,0,0,0.02);
          display: flex;
          justify-content: space-between;
          align-items: center;
          cursor: pointer;
        }
        .keys-header .chevron { transition: transform 0.2s; }
        .keys-header.collapsed .chevron { transform: rotate(-90deg); }
        #ls-keys {
          height: 176px;
          box-sizing: border-box;
          overflow-y: auto;
          padding: 6px;
        }
        #ls-keys.hidden { display: none; }
        .ls-empty { margin: 0; padding: 12px 16px; }
        .key-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 8px;
          border-radius: 6px;
          font-size: 12px;
        }
        .key-row:hover { background: rgba(0,0,0,0.03); }
        .key-name { flex: 1; font-family: 'Menlo', 'Consolas', monospace; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .key-size { font-weight: 600; color: var(--bento-text-secondary); min-width: 50px; text-align: right; }
        .btn-sm {
          padding: 2px 6px;
          border: 1px solid var(--bento-border);
          border-radius: 4px;
          background: var(--card-background-color, white);
          cursor: pointer;
          font-size: 12px;
          line-height: 1;
        }
        .btn-sm.btn-danger { color: var(--bento-error); border-color: rgba(239, 68, 68, 0.3); }
        .btn-sm.btn-danger:hover { background: var(--bento-error); color: white; }

        /* 2-column layout */
        .cache-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
          gap: 16px;
          box-sizing: border-box;
          max-width: 100%;
          overflow: hidden;
        }
        .cache-col {
          min-width: 0;
          box-sizing: border-box;
          overflow: hidden;
        }
        
        .tabs, .tab-bar { scrollbar-width: thin; scrollbar-color: var(--bento-border, #E2E8F0) transparent; }
        .tabs::-webkit-scrollbar, .tab-bar::-webkit-scrollbar { height: 4px; }
        .tabs::-webkit-scrollbar-track, .tab-bar::-webkit-scrollbar-track { background: transparent; }
        .tabs::-webkit-scrollbar-thumb, .tab-bar::-webkit-scrollbar-thumb { background: var(--bento-border, #E2E8F0); border-radius: 4px; }
@media (max-width: 768px) {
          .cache-grid { grid-template-columns: 1fr; gap: 12px; }
          .cache-col:nth-child(2) { order: -1; }
        }
        @media (max-width: 600px) {
          .cache-grid { grid-template-columns: 1fr; gap: 10px; }
          .stats-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; }
          .stat-card { padding: 10px 8px; }
        }
        @media (max-width: 480px) {
          .cache-grid { grid-template-columns: 1fr; gap: 8px; }
          .stats-grid { grid-template-columns: 1fr; gap: 8px; }
          .stat-card { padding: 10px 8px; }
          .actions-grid { grid-template-columns: 1fr; gap: 8px; }
          .action-btn { padding: 12px 14px; }
        }
        @media (max-width: 360px) {
          .stats-grid { grid-template-columns: 1fr; gap: 6px; }
          .stat-card { padding: 8px 6px; }
          .action-btn { padding: 10px 12px; gap: 6px; }
          .action-btn .action-icon { font-size: 18px; }
        }

        /* Confirm overlay */
        .confirm-overlay { outline: none; position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 999; display: none; align-items: center; justify-content: center; }
        .confirm-dialog { box-sizing: border-box; max-height: 90vh; overflow-y: auto; background: var(--bento-card); padding: 24px; border-radius: var(--bento-radius-md); max-width: 420px; width: 90%; box-shadow: var(--bento-shadow-lg); }
        .confirm-dialog h3 { margin: 0 0 12px; font-size: 16px; color: var(--bento-text); }
        .confirm-dialog p { overflow-wrap: anywhere; margin: 0 0 20px; font-size: 13px; color: var(--bento-text-secondary); line-height: 1.6; white-space: pre-wrap; }
        .action-btn, .btn-sm, .btn-cancel, .btn-confirm-ok { min-width: 44px; min-height: 44px; }
        .action-btn:disabled, .btn-sm:disabled { opacity: .55; cursor: default; }
        .purge-result { min-width: 0; overflow-wrap: anywhere; color: var(--bento-text); }
        .purge-result h3 { font-size: 16px; }
        .purge-component { padding: 12px 0; border-bottom: 1px solid var(--bento-border); }
        .purge-component h4 { margin: 0 0 8px; overflow-wrap: anywhere; }
        .comparison { display: grid; gap: 8px; margin: 10px 0; }
        .comparison-row { display: grid; gap: 4px; font-size: 13px; }
        .comparison-track { height: 8px; border-radius: 4px; background: var(--bento-border); overflow: hidden; }
        .comparison-fill { height: 100%; background: var(--bento-primary); }
        .purge-component dl { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 10px 0; }
        .purge-component dl div { min-width: 0; }
        .purge-component dt, .purge-result p { font-size: 12px; line-height: 1.6; }
        .purge-component dd { margin: 0; font-weight: 600; }
        .purge-component code { white-space: normal; overflow-wrap: anywhere; }
        .key-name { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
        .key-row { flex-wrap: wrap; min-width: 0; }
        .confirm-dialog-btns { display: flex; gap: 8px; justify-content: flex-end; }
        .btn-cancel { padding: 8px 18px; border: 1px solid var(--bento-border); border-radius: var(--bento-radius-xs); background: var(--bento-bg); color: var(--bento-text); font-size: 13px; cursor: pointer; }
        .btn-confirm-ok { padding: 8px 18px; border: none; border-radius: var(--bento-radius-xs); background: var(--bento-error); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
        .btn-confirm-ok[aria-disabled="true"] { opacity: 0.5; cursor: default; }

        /* Dark mode */
        :host(.bento-dark) {
    --bento-bg: var(--primary-background-color, #1a1a2e);
    --bento-card: var(--card-background-color, #16213e);
    --bento-text: var(--primary-text-color, #e2e8f0);
    --bento-text-secondary: var(--secondary-text-color, #94a3b8);
    --bento-border: var(--divider-color, #334155);
    --bento-shadow-sm: 0 1px 3px rgba(0,0,0,0.3);
    --bento-shadow-md: 0 4px 12px rgba(0,0,0,0.4);
  }
:host(.bento-dark) .log-success { background: rgba(16, 185, 129, 0.12); color: #6ee7b7;
}
:host(.bento-dark) .log-error { background: rgba(239, 68, 68, 0.12); color: #fca5a5; }
:host(.bento-dark) .log-info { background: rgba(59, 130, 246, 0.1); color: #93c5fd; }
:host(.bento-dark) .btn-sm { background: #1e1e2e; }
:host(.bento-dark) .key-row:hover { background: rgba(255,255,255,0.04); }
        /* Tips banner */
        .tip-banner {
          background: linear-gradient(135deg, rgba(59,130,246,0.08), rgba(59,130,246,0.03));
          border: 1.5px solid rgba(59,130,246,0.2);
          border-radius: var(--bento-radius-sm);
          padding: 14px 16px;
          margin-bottom: 16px;
          font-size: 13px;
          line-height: 1.6;
          position: relative;
        }
        .tip-banner-title { font-weight: 700; font-size: 14px; margin-bottom: 6px; color: var(--bento-primary); }
        .tip-banner ul { margin: 6px 0 0 16px; padding: 0; }
        .tip-banner li { margin-bottom: 3px; }
        .tip-banner .tip-dismiss {
          position: absolute; top: 8px; right: 10px;
          background: none; border: none; cursor: pointer;
          font-size: 16px; color: var(--bento-text-secondary); opacity: 0.6;
        }
        .tip-banner .tip-dismiss:hover { opacity: 1; }
        .tip-banner.hidden { display: none; }
        /* Mobile responsive */
        @media (max-width: 768px) {
          .card { padding: 12px; }
          .header h2 { font-size: 18px; }
          .actions { flex-wrap: wrap; gap: 8px; }
          .actions button { min-width: 120px; flex: 1; font-size: 13px; }
          .result-grid { grid-template-columns: 1fr; }
          .keys-section { overflow-x: auto; }
          .warning-banner, .tip-banner { padding: 12px; font-size: 13px; }
        }
      
        /* === MOBILE FIX === */
        @media (max-width: 768px) {
          .tabs { flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; gap: 2px; }
          .tab, .tab-btn, .tab-btn { padding: 6px 10px; font-size: 12px; white-space: nowrap; }
          .card, .card-container { padding: 14px; }
          .stats, .stats-grid, .summary-grid, .stat-cards, .kpi-grid, .metrics-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; }
          .stat-val, .kpi-val, .metric-val { font-size: 18px; }
          .stat-lbl, .kpi-lbl, .metric-lbl { font-size: 10px; }
          .panels, .board { flex-direction: column; }
          .column { min-width: unset; }
          h2 { font-size: 18px; }
          h3 { font-size: 15px; }
        }
        @media (max-width: 480px) {
          .tabs { gap: 1px; }
          .tab, .tab-btn, .tab-btn { padding: 5px 8px; font-size: 11px; }
          .stats, .stats-grid, .summary-grid, .stat-cards, .kpi-grid, .metrics-grid { grid-template-columns: 1fr 1fr; }
          .stat-val, .kpi-val, .metric-val { font-size: 16px; }
        }
      

        .keys-header, .tip-banner .tip-dismiss { min-width: 44px; min-height: 44px; }
        .tip-banner-title { padding-right: 48px; }
        @media (max-width: 360px) { .stats-grid { grid-template-columns: 1fr; } }

</style>

      <ha-card class="card">
        <h2><ha-icon icon="mdi:broom" aria-hidden="true"${PC_CARD_LAYOUT.showTitle(this._config) ? '' : ' hidden'}></ha-icon> <span class="card-title" ${this._config?.title ? '' : 'data-locale-text="title"'}${PC_CARD_LAYOUT.showTitle(this._config) ? '' : ' hidden'}>${this._esc(this._config?.title || t.title)}</span> <span class="ha-ver">HA <span id="ha-version">...</span></span></h2>
        <div class="subtitle" data-locale-text="subtitle">${t.subtitle}</div>

        <div class="cache-grid">
          <div class="cache-col">
            <div class="stats-grid">
              <div class="stat-card">
                <div class="stat-label">local<wbr>Storage</div>
                <div class="stat-value" id="stat-ls">\u2022\u2022\u2022</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">session<wbr>Storage</div>
                <div class="stat-value" id="stat-ss">\u2022\u2022\u2022</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Service Workers</div>
                <div class="stat-value" id="stat-sw">\u2022\u2022\u2022</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Cache Storage</div>
                <div class="stat-value" id="stat-cs">\u2022\u2022\u2022</div>
              </div>
              <div class="stat-card">
                <div class="stat-label" data-locale-text="statScripts">${t.statScripts}</div>
                <div class="stat-value" id="stat-ts">\u2022\u2022\u2022</div>
              </div>
            </div>

            <div class="keys-section">
              <button type="button" aria-expanded="true" aria-controls="ls-keys" class="keys-header" id="keys-toggle">
                <span data-locale-text="lsKeysHeader">${t.lsKeysHeader}</span>
                <span class="chevron">\u25BE</span>
              </button>
              <div id="ls-keys"></div>
            </div>
          </div>

          <div class="cache-col">
            <div class="actions-grid">
              <h3 class="action-group-title" data-locale-text="safeGroup">${t.safeGroup}</h3>
              <button class="action-btn primary" id="btn-purge-caches" aria-label="${t.btnPurgeCaches}" data-locale-aria="btnPurgeCaches">
                <span class="action-icon">\u{1F9F9}</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeCaches">${t.btnPurgeCaches}</div>
                  <div class="action-desc" data-locale-text="btnPurgeCachesDesc">${t.btnPurgeCachesDesc}</div>
                </div>
              </button>
              <button class="action-btn" id="btn-purge-sw" aria-label="${t.btnPurgeSW}" data-locale-aria="btnPurgeSW">
                <span class="action-icon">\u2699\uFE0F</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeSW">${t.btnPurgeSW}</div>
                  <div class="action-desc" data-locale-text="btnPurgeSWDesc">${t.btnPurgeSWDesc}</div>
                </div>
              </button>
              <button class="action-btn" id="btn-purge-cs" aria-label="${t.btnPurgeCS}" data-locale-aria="btnPurgeCS">
                <span class="action-icon">\u{1F4E6}</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeCS">${t.btnPurgeCS}</div>
                  <div class="action-desc" data-locale-text="btnPurgeCSDesc">${t.btnPurgeCSDesc}</div>
                </div>
              </button>
              <button class="action-btn" id="btn-reload-tools" aria-label="${t.btnReloadTools}" data-locale-aria="btnReloadTools">
                <span class="action-icon">\u{1F504}</span>
                <div>
                  <div class="action-label" data-locale-text="btnReloadTools">${t.btnReloadTools}</div>
                  <div class="action-desc" data-locale-text="btnReloadToolsDesc">${t.btnReloadToolsDesc}</div>
                </div>
              </button>
              <button class="action-btn" id="btn-hard-reload" aria-label="${t.btnHardReload}" data-locale-aria="btnHardReload">
                <span class="action-icon">\u26A1</span>
                <div>
                  <div class="action-label" data-locale-text="btnHardReload">${t.btnHardReload}</div>
                  <div class="action-desc" data-locale-text="btnHardReloadDesc">${t.btnHardReloadDesc}</div>
                </div>
              </button>
              <h3 class="action-group-title" data-locale-text="dangerGroup">${t.dangerGroup}</h3>
              <button class="action-btn danger" id="btn-purge-ls" aria-label="${t.btnPurgeLS}" data-locale-aria="btnPurgeLS">
                <span class="action-icon">\u{1F5D1}\uFE0F</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeLS">${t.btnPurgeLS}</div>
                  <div class="action-desc" data-locale-text="btnPurgeLSDesc">${t.btnPurgeLSDesc}</div>
                </div>
              </button>
              <button class="action-btn danger" id="btn-purge-ss" aria-label="${t.btnPurgeSS}" data-locale-aria="btnPurgeSS">
                <span class="action-icon">\u{1F4CB}</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeSS">${t.btnPurgeSS}</div>
                  <div class="action-desc" data-locale-text="btnPurgeSSDesc">${t.btnPurgeSSDesc}</div>
                </div>
              </button>
              <button class="action-btn danger" id="btn-purge-all" aria-label="${t.btnPurgeAll}" data-locale-aria="btnPurgeAll">
                <span class="action-icon">\u{1F9F9}</span>
                <div>
                  <div class="action-label" data-locale-text="btnPurgeAll">${t.btnPurgeAll}</div>
                  <div class="action-desc" data-locale-text="btnPurgeAllDesc">${t.btnPurgeAllDesc}</div>
                </div>
              </button>
            </div>

            <div id="purge-result" class="purge-result" role="status" aria-live="polite"></div>
            <div class="log-section">
              <div class="log-header" data-locale-text="logHeader">${t.logHeader}</div>
              <div id="action-log">
                <div class="log-entry log-info"><span class="log-time">${this._logTime()}</span> ${t.logReady}</div>
              </div>
            </div>
          </div>
        </div>

        <details class="help-details" id="help-details" ${((this._config?.show_help ?? this._config?.show_tips) !== false) ? "" : "hidden"}>
          <summary data-locale-text="helpSummary">${t.helpSummary}</summary>
        <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:10px;padding:12px 14px;margin:8px 0;font-size:12px;line-height:1.6;color:var(--bento-text,#1e293b)">
          <strong data-locale-text="warningTitle">${t.warningTitle}</strong> <span data-locale-rich="warningText">${t.warningText}</span>
        </div>

        <div class="tip-banner" id="tip-banner">
          <button class="tip-dismiss" id="tip-dismiss" aria-label="${t.tipDismiss}" data-locale-aria="tipDismiss">\u2715</button>
          <div class="tip-banner-title" data-locale-text="tipTitle">${t.tipTitle}</div>
          <ul>
            <li data-locale-rich="tip1">${t.tip1}</li>
            <li data-locale-rich="tip2">${t.tip2}</li>
            <li data-locale-rich="tip3">${t.tip3}</li>
            <li data-locale-rich="tip4">${t.tip4}</li>
            <li data-locale-rich="tip5">${t.tip5}</li>
            <li data-locale-rich="tip6">${t.tip6}</li>
          </ul>
        </div>

        </details>

        <div class="confirm-overlay" id="confirm-overlay" tabindex="-1">
          <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
            <h3 id="confirm-title">${this._lang === 'pl' ? 'Potwierdzenie' : 'Confirm'}</h3>
            <p id="confirm-msg"></p>
            <div class="confirm-dialog-btns">
              <button class="btn-cancel" id="confirm-cancel">${this._lang === 'pl' ? 'Anuluj' : 'Cancel'}</button>
              <button class="btn-confirm-ok" id="confirm-ok">${this._lang === 'pl' ? 'Prze\u0142aduj' : 'Reload'}</button>
            </div>
          </div>
        </div>

        ${this._hass?.user?.is_admin && this._config?.show_support !== false && !_localSupportDismissed() ? (this._lang === 'pl' ? _LOCAL_DONATE_HTML.replace('Optional support for HA Tools', 'Opcjonalne wsparcie HA Tools').replace('Dismiss support link', 'Ukryj link wsparcia') : _LOCAL_DONATE_HTML) : ''}
        </ha-card>
    `

    _bindLocalSupportDismiss(this.shadowRoot);
    const help = this.shadowRoot.querySelector('#help-details');
    const helpKey = 'purge-cache-help-open-v1';
    try {
      const saved = localStorage.getItem(helpKey);
      const narrow = window.matchMedia?.('(max-width: 499px)').matches;
      help.open = saved === '1' || (saved === null && !narrow);
    } catch (_) { help.open = false; }
    let lastHelpState = help.open;
    help.addEventListener('toggle', () => {
      if (help.open === lastHelpState) return;
      lastHelpState = help.open;
      try { localStorage.setItem(helpKey, help.open ? '1' : '0'); } catch (_) {}
    });
    // Tip banner dismiss
    const tipBanner = this.shadowRoot.querySelector('#tip-banner');
    const tipVersion = 'purge-cache-tips-v1.0.0';
    try {
      if (localStorage.getItem(tipVersion) === 'dismissed') tipBanner.classList.add('hidden');
    } catch (_) { /* Storage denial must not prevent card initialization. */ }
    this.shadowRoot.querySelector('#tip-dismiss').addEventListener('click', (e) => {
      e.stopPropagation();
      tipBanner.classList.add('hidden');
      try { localStorage.setItem(tipVersion, 'dismissed'); } catch (_) { /* Dismiss remains usable for this card session. */ }
    });

    // Confirm overlay wiring
    const overlay = this.shadowRoot.querySelector('#confirm-overlay');
    this.shadowRoot.querySelector('#confirm-cancel').addEventListener('click', () => this._closeConfirm());
    const paused = () => this.shadowRoot.querySelector('#confirm-ok').getAttribute('aria-disabled') === 'true';
    // The changed question is taller: the second click of a double click lands on its text and must not move the focus.
    overlay.addEventListener('mousedown', event => { if (paused()) event.preventDefault(); });
    this.shadowRoot.querySelector('#confirm-ok').addEventListener('click', async () => {
      if (paused()) { this._pauseConfirm(); return; }
      if (this._purgeQuestionOutdated()) return;
      const action = this._pendingConfirm;
      const token = this._confirmToken;
      this._closeConfirm();
      try { if (action && token && this._current(token)) await action(); }
      catch (_) { this._addLog(this._lang === 'pl' ? 'Nie można potwierdzić akcji.' : 'Action could not be confirmed.', 'error'); }
    });
    overlay.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && ['confirm-ok', 'confirm-cancel'].includes(this.shadowRoot.activeElement?.id)) {
        e.preventDefault(); e.stopPropagation(); this.shadowRoot.activeElement.click();
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this._clickSeries = null; this._closeConfirm(); }
      if (e.key === 'Tab') {
        e.preventDefault();
        const cancel = this.shadowRoot.querySelector('#confirm-cancel');
        const ok = this.shadowRoot.querySelector('#confirm-ok');
        (this.shadowRoot.activeElement === cancel ? ok : cancel).focus();
      }
    });

    // Bind events (with custom confirmation for destructive actions)
    this.shadowRoot.querySelector('#btn-purge-ls').addEventListener('click', () => this._confirmPurge('localStorage', () => this._purgeLocalStorage()));
    this.shadowRoot.querySelector('#btn-purge-ss').addEventListener('click', () => this._confirmPurge('sessionStorage', () => this._purgeSessionStorage()));
    this.shadowRoot.querySelector('#btn-purge-sw').addEventListener('click', () => this._confirmPurge('serviceWorkers', () => this._purgeServiceWorkers()));
    this.shadowRoot.querySelector('#btn-purge-cs').addEventListener('click', () => this._confirmPurge('cacheStorage', () => this._purgeCacheStorage()));
    this.shadowRoot.querySelector('#btn-reload-tools').addEventListener('click', () => this._forceReloadTools());
    this.shadowRoot.querySelector('#btn-purge-all').addEventListener('click', () => this._confirmPurge('all', () => this._purgeAll()));
    this.shadowRoot.querySelector('#btn-purge-caches').addEventListener('click', () => this._confirmPurge('cachesOnly', () => this._purgeCachesOnly()));
    this.shadowRoot.querySelector('#btn-hard-reload').addEventListener('click', () => this._confirm(this._actionResult ? this._reviewedReloadMessage() : this._t.confirmHardReload, () => this._hardReload(true)));

    // Toggle LS keys
    const toggle = this.shadowRoot.querySelector('#keys-toggle');
    const keysDiv = this.shadowRoot.querySelector('#ls-keys');
    toggle.addEventListener('click', () => {
      toggle.classList.toggle('collapsed');
      keysDiv.classList.toggle('hidden');
      toggle.setAttribute('aria-expanded', String(!keysDiv.classList.contains('hidden')));
    });
    if (previousLog != null) this.shadowRoot.querySelector('#action-log').innerHTML = previousLog;
    this._updateDisplay();
    this._renderResult();
    this._refreshActionControls();
  }

  disconnectedCallback() {
    this._invalidate();
    this._boundConnection?.removeEventListener?.('ready', this._contextEvent);
    this._boundConnection?.removeEventListener?.('disconnected', this._contextEvent);
    this._connectionBound = false; this._boundConnection = null;
    window.removeEventListener('online', this._contextEvent);
    window.removeEventListener('offline', this._contextEvent);
    window.removeEventListener('storage', this._overviewEvent);
    window.removeEventListener('focus', this._overviewEvent);
    document.removeEventListener('visibilitychange', this._visibilityEvent);
    this._browserBound = false;
  }

}

if (!customElements.get('ha-purge-cache')) {
  customElements.define('ha-purge-cache', HAPurgeCache);
  console.info(
    '%c  HA-PURGE-CACHE  %c v4.4.1 ',
    'background: #1976d2; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px 0 0 4px;',
    'background: #e3f2fd; color: #1976d2; font-weight: bold; padding: 2px 6px; border-radius: 0 4px 4px 0;'
  );
}
// HA Purge Cache registered

class HaPurgeCacheEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {};
  }
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    this._lang = String(hass?.locale?.language || hass?.language || navigator.language || '').startsWith('pl') ? 'pl' : 'en';
    this._render();
  }
  _dispatch() {
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
  }
  _syncFields() {
    this.shadowRoot.querySelector('label[for="cf_title"]').textContent=this._lang==='pl'?'Tytuł':'Title';
    const values = { title: this._config.title ?? (this._lang === 'pl' ? 'Wyczyść Cache' : 'Purge Cache') };
    for (const [key, value] of Object.entries(values)) {
      const field = this.shadowRoot.getElementById('cf_' + key);
      const next = String(value);
      if (field.value === next) continue;
      // Keep the node and selection when HA echoes or replaces the configuration.
      const selection = this.shadowRoot.activeElement === field
        ? [field.selectionStart, field.selectionEnd, field.selectionDirection] : null;
      field.value = next;
      if (selection) field.setSelectionRange(...selection);
    }
    this.shadowRoot.getElementById('cf_show_help').checked = (this._config.show_help ?? this._config.show_tips) !== false;
    this.shadowRoot.getElementById('cf_show_help_label').textContent = this._lang === 'pl' ? 'Pokaż pomoc' : 'Show help';
    this.shadowRoot.getElementById('cf_show_support').checked = this._config.show_support !== false;
    this.shadowRoot.getElementById('cf_show_support_label').textContent = this._lang === 'pl' ? 'Pokaż opcjonalne wsparcie administratorowi' : 'Show optional support to administrators';
    this.shadowRoot.getElementById('cf_inspect_cache_entries').checked = this._config.inspect_cache_entries !== false;
    this.shadowRoot.getElementById('cf_inspect_label').textContent = this._lang === 'pl' ? 'Sprawdzaj liczbę wpisów w cache' : 'Inspect cache entry counts';
    this.shadowRoot.getElementById('cf_inspect_hint').textContent = this._lang === 'pl' ? 'Kontrola otwiera istniejące cache. Cache usunięty równolegle może zostać utworzony ponownie. Wyłącz, aby odczytywać wyłącznie liczbę cache.' : 'Inspection opens existing caches. A cache deleted concurrently may be created again. Turn off to read cache counts only.';
    this._syncLayoutForm();
  }
  // 4.4.0: card size, its look and tap/hold actions on Home Assistant's ha-form
  // (shared card layout schema). mergeEditorValue keeps the YAML minimal.
  _layoutSchema(language) {
    const config = this._config, size = PC_SMALL_VARIANTS.includes(config.variant) ? config.variant : 'full', out = [];
    for (const item of PC_CARD_LAYOUT.editorSchema(PC_LAYOUT_SPEC, { language, config })) {
      if (item.name === 'variant') out.push(item);
      else if (item.name === 'appearance_group' && size !== 'full') out.push(item);
      else if (item.name === 'interactions_group' && size !== 'full') {
        const fields = item.schema.filter(field => field.name === 'tap_target' || ['tap_entity', 'navigation_path'].includes(field.name) || size === 'button' && ['hold_action', 'double_tap_action'].includes(field.name));
        if (fields.length) out.push({ ...item, schema: fields });
      }
    }
    return out;
  }
  _syncLayoutForm() {
    const host = this.shadowRoot.querySelector('[data-pc-layout]');
    if (!host) return;
    const language = this._lang === 'pl' ? 'pl' : 'en';
    let form = host.querySelector('ha-form'), error = host.querySelector('[data-pc-layout-error]');
    if (!form) {
      form = document.createElement('ha-form'); form.dataset.pcLayoutForm = '';
      error = document.createElement('p'); error.dataset.pcLayoutError = ''; error.setAttribute('role', 'alert'); error.style.margin = '0';
      form.addEventListener('value-changed', event => {
        event.stopPropagation();
        const candidate = PC_CARD_LAYOUT.mergeEditorValue(this._config, event.detail?.value || {}, PC_LAYOUT_SPEC);
        if (candidate.variant === 'full') delete candidate.variant;
        try { PC_CARD_LAYOUT.normalizeCardLayoutConfig(candidate, PC_LAYOUT_SPEC); }
        catch (problem) { error.textContent = problem.message; this._syncLayoutForm(); return; }
        error.textContent = '';
        const sizeChanged = (candidate.variant || 'full') !== (this._config.variant || 'full');
        this._config = candidate; this._dispatch();
        if (sizeChanged) this._syncLayoutForm();
      });
      host.append(form, error);
    }
    let normalized = {};
    try { normalized = PC_CARD_LAYOUT.normalizeCardLayoutConfig(this._config, PC_LAYOUT_SPEC); } catch (_) { /* Invalid YAML keeps its own message. */ }
    const data = { ...this._config, variant: PC_SMALL_VARIANTS.includes(this._config.variant) ? this._config.variant : 'full' };
    for (const key of ['show_icon', 'show_name', 'show_state', 'appearance', 'accent', 'tap_target', 'hold_action', 'double_tap_action']) if (data[key] === undefined && normalized[key] !== undefined && typeof normalized[key] !== 'object') data[key] = normalized[key];
    const labels = PC_CARD_LAYOUT.editorLabels(language);
    form.hass = this._hass; form.data = data; form.schema = this._layoutSchema(language); form.computeLabel = item => labels[item.name] ?? item.name;
  }
  _render() {
    if (this.shadowRoot.getElementById('cf_title')) {
      this._syncFields();
      return;
    }
    this.shadowRoot.innerHTML = `
      <style>
            :host { display:block; padding:16px; }
            h3 { margin:0 0 16px; font-size:15px; font-weight:600; color:var(--bento-text, var(--primary-text-color,#1e293b)); }
            input { min-height:44px; box-sizing:border-box; outline:none; transition:border-color .2s; }
            input:focus-visible { outline:3px solid var(--primary-color,#3b82f6); outline-offset:2px; }
              input[type="checkbox"] { flex:0 0 44px; }
              input:focus { border-color:var(--bento-primary, var(--primary-color,#3b82f6)); }
        </style>
      <h3>Purge Cache</h3>
            <div style="margin-bottom:12px;">
              <label for="cf_title" style="display:block;font-weight:500;margin-bottom:4px;font-size:13px;">Title</label>
              <input type="text" id="cf_title" value="${_esc(this._config?.title ?? 'Purge Cache')}"
                style="width:100%;padding:8px 12px;border:1px solid var(--divider-color,#e2e8f0);border-radius:8px;background:var(--card-background-color,#fff);color:var(--primary-text-color,#1e293b);font-size:14px;box-sizing:border-box;">
            </div>
      <label style="display:flex;gap:8px;align-items:center;min-height:44px;font-size:13px"><input id="cf_show_help" type="checkbox"><span id="cf_show_help_label"></span></label>
      <label style="display:flex;gap:8px;align-items:center;min-height:44px;font-size:13px"><input id="cf_show_support" type="checkbox"><span id="cf_show_support_label"></span></label>
      <label style="display:flex;gap:8px;align-items:center;min-height:44px;font-size:13px"><input id="cf_inspect_cache_entries" aria-describedby="cf_inspect_hint" type="checkbox" style="width:44px;height:44px" ${this._config.inspect_cache_entries !== false ? 'checked' : ''}><span id="cf_inspect_label">${this._lang === 'pl' ? 'Sprawdzaj liczbę wpisów w cache' : 'Inspect cache entry counts'}</span></label>
      <p id="cf_inspect_hint" style="font-size:12px;line-height:1.5">${this._lang === 'pl' ? 'Kontrola otwiera istniejące cache. Cache usunięty równolegle może zostać utworzony ponownie. Wyłącz, aby odczytywać wyłącznie liczbę cache.' : 'Inspection opens existing caches. A cache deleted concurrently may be created again. Turn off to read cache counts only.'}</p>
      <div data-pc-layout></div>
    `;
        for (const key of ['show_help', 'show_support']) this.shadowRoot.getElementById('cf_' + key).addEventListener('change', event => { this._config = {...this._config, [key]: event.target.checked}; this._dispatch(); });
        this.shadowRoot.querySelector('#cf_inspect_cache_entries').addEventListener('change', event => { this._config = {...this._config, inspect_cache_entries:event.target.checked}; this._dispatch(); });
        const f_title = this.shadowRoot.querySelector('#cf_title');
        if (f_title) f_title.addEventListener('input', (e) => {
          this._config = { ...this._config, title: e.target.value };
          this._dispatch();
        });
    this._syncFields();
  }
  connectedCallback() { this._render(); }
}
if (!customElements.get('ha-purge-cache-editor')) { customElements.define('ha-purge-cache-editor', HaPurgeCacheEditor); }

})();

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c && c.type === 'ha-purge-cache')) {
  window.customCards.push({ type: 'ha-purge-cache', name: 'Purge Cache', description: 'Clear browser cache, service workers and stale HA Tools scripts', preview: false, documentationURL: 'https://github.com/MacSiem/ha-purge-cache' });
}
