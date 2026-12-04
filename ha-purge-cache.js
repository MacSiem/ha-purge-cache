/* HA Tools split — ha-purge-cache v4.3.1 (2026-12-04) — single-tool standalone repo */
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
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif;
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
    --bento-primary:        #818cf8;
    --bento-primary-2:      #a78bfa;
    --bento-primary-3:      #f472b6;
    --bento-primary-light:  rgba(129, 140, 248, 0.12);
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
  font-family: "Inter", -apple-system, BlinkMacSystemFont, sans-serif;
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
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, system-ui, sans-serif !important;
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
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, system-ui, sans-serif;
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
  transition: all var(--bento-trans); font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, system-ui, sans-serif;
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
  cursor: pointer; font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, system-ui, sans-serif;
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
  font-size: 14px; font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, system-ui, sans-serif;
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

class HAPurgeCache extends HTMLElement {
  static getConfigElement() { return document.createElement('ha-purge-cache-editor'); }
  getCardSize() { return 6; }
  // Dynamic sections (tips, keys and actions) must keep their natural height.
  // Omitting rows is the Home Assistant API contract for content-driven height.
  getGridOptions() { return { columns: 12, min_columns: 6 }; }

  static getStubConfig() { return { type: 'custom:ha-purge-cache', title: 'Purge Cache' }; }
  setConfig(config) {
    let signature;
    try { signature = JSON.stringify(config || {}); } catch (_) { signature = null; }
    const changed = signature === null || signature !== this._configSignature;
    if (changed) this._invalidate();
    this._configSignature = signature;
    this._config = { ...(config || {}) };
    if (changed && this._rendered && this._hass) this._render();
    if (changed && this.isConnected && this._hass) this._collectStats();
  }
  constructor() {
    super();
    this._lang = (navigator.language || '').startsWith('pl') ? 'pl' : 'en';
    this.attachShadow({ mode: 'open' });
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
    this._operationDeadline = null;
    this._operationTimedOut = false;
    this._boundConnection = null;
    this._connectionBound = false;
    this._browserBound = false;
    this._contextEvent = () => { this._invalidate(); this._collectStats(); };
    this._overviewEvent = () => { if (!document.hidden) this._collectStats(); };
    this._visibilityEvent = () => this._overviewEvent();
  }

  _confirm(message, onConfirm, keyName = null) {
    if (!this.isConnected || !this._authorized() || this._operationPromise || this._pendingEffects.size || this._reloadTimer) return;
    this._confirmToken = this._token();
    const overlay = this.shadowRoot?.querySelector('#confirm-overlay');
    const msgEl = this.shadowRoot?.querySelector('#confirm-msg');
    if (!overlay || !msgEl) return;
    msgEl.textContent = message;
    overlay.style.display = 'flex';
    this._pendingConfirm = onConfirm;
    this._confirmKeyName = keyName;
    this._confirmReviewedReload = message === this._reviewedReloadMessage();
    this._confirmOrigin = this.shadowRoot.activeElement;
    this.shadowRoot.querySelector('#confirm-cancel').focus();
  }

  _closeConfirm(restoreFocus = true) {
    const overlay = this.shadowRoot?.querySelector('#confirm-overlay');
    if (overlay) overlay.style.display = 'none';
    const origin = this._confirmOrigin;
    this._pendingConfirm = null;
    this._confirmToken = null;
    this._confirmKeyName = null;
    this._confirmReviewedReload = false;
    this._confirmOrigin = null;
    const message = this.shadowRoot?.querySelector('#confirm-msg');
    if (message) message.textContent = '';
    if (restoreFocus && origin?.isConnected && !origin.disabled) origin.focus();
  }

  _reviewedReloadMessage() {
    return `${this._t.confirmHardReload}\n\n${this._lang === 'pl' ? 'Potwierdzam, że przejrzałem wynik wybranej akcji.' : 'I confirm that I reviewed the selected action result.'}`;
  }

  get _t() {
    if (this._tCache?.lang === this._lang) return this._tCache.text;
    const T = {
      pl: {
        safeGroup: 'Bez usuwania danych użytkownika', dangerGroup: 'Usuwa dane przeglądarki', helpSummary: 'ⓘ Jak to działa?',
        title: 'Wyczy\u015B\u0107 Cache',
        subtitle: 'Wyczy\u015B\u0107 cache przegl\u0105darki, Service Workers, localStorage i skrypty narz\u0119dzi.',
        warningTitle: '\u26A0\uFE0F Uwaga:',
        warningText: 'Czyszczenie <strong>localStorage</strong> usunie logowanie i zapisane dane narz\u0119dzi, w tym lokalne rekordy Baby Tracker oraz trace z Trace Viewer oraz dane Sentence Manager. Najpierw wyeksportuj ważne dane z odpowiedniego narzędzia. <strong>Service Workers</strong> i <strong>Cache Storage</strong> nie usuwaj\u0105 tych danych.',
        tipTitle: '\u{1F4A1} Jak korzysta\u0107?',
        tipDismiss: 'Ukryj instrukcj\u0119',
        tip1: '<strong>localStorage</strong> \u2014 ustawienia panelu, HACS, frontend HA. Po czyszczeniu trzeba si\u0119 ponownie zalogowa\u0107.',
        tip2: '<strong>sessionStorage</strong> \u2014 dane bie\u017C\u0105cej sesji. Czyszczenie usuwa dane sesji.',
        tip3: '<strong>Service Workers</strong> \u2014 cache\'uj\u0105 zasoby offline. Wyrejestrowanie usuwa rejestracje; przeładuj stronę, aby zakończyć ich działanie.',
        tip4: '<strong>Cache Storage</strong> \u2014 API cache przegl\u0105darki. Usuni\u0119cie zwalnia miejsce.',
        tip5: '<strong>Prze\u0142aduj skrypty</strong> \u2014 pobiera ponownie wykryte skrypty HACS pod tym samym adresem i odświeża ich kopię w cache HTTP przeglądarki. Nie uruchamia ich; nową wersję wczyta zwykłe przeładowanie strony.',
        tip6: '<strong>\u26A0\uFE0F Wyczy\u015B\u0107 WSZYSTKO</strong> \u2014 uruchamia wszystkie powy\u017Csze; przejrzyj wynik, potem potwierd\u017A hard reload. U\u017Cyj je\u015Bli narz\u0119dzia nie \u0142aduj\u0105 si\u0119 prawid\u0142owo.',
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
        btnHardReload: 'Hard Reload',
        btnHardReloadDesc: 'Przeładuj tę stronę',
        logHeader: 'Akcje',
        logReady: 'Purge Cache gotowy. Wybierz akcj\u0119.',
        lsKeysHeader: 'localStorage \u2014 klucze',
        statKeys: 'kluczy',
        statRegistered: 'zarejestrowanych',
        statCaches: 'cache\'y',
        statEntries: 'wpis\u00F3w',
        statScripts: 'skrypt\u00F3w',
        deleteKey: 'Usu\u0144 ten klucz',
        confirmLS: 'Wyczy\u015Bci\u0107 localStorage?\n\n\u26A0\uFE0F Utracisz token logowania, ustawienia oraz lokalne rekordy Baby Tracker i zapisane trace z Trace Viewer oraz dane Sentence Manager. Dane bez kopii w HA mog\u0105 przepa\u015B\u0107.\n\nWybierz „Wyczy\u015B\u0107 tylko cache”, aby je zachowa\u0107. Kontynuowa\u0107?',
        confirmSS: 'Wyczy\u015Bci\u0107 sessionStorage?\n\n\u{1F4CB} Utracone dane:\n\u2022 Dane bie\u017C\u0105cej sesji (formularze, stany tymczasowe)\n\u2022 Logowanie HA zwykle pozostaje\n\nCzy kontynuowa\u0107?',
        confirmSW: 'Wyrejestrowa\u0107 Service Workers?\n\n\u2699\uFE0F Efekt:\n\u2022 Usuwa rejestracje; przeładuj stronę, aby zakończyć działanie workerów\n\u2022 Logowanie i zapisane dane przeglądarki pozostają\n\u2022 Mo\u017Ce spowolni\u0107 pierwsze \u0142adowanie\n\nCzy kontynuowa\u0107?',
        confirmCS: 'Usun\u0105\u0107 Cache Storage?\n\n\u{1F4E6} Efekt:\n\u2022 Usuni\u0119cie cache API przegl\u0105darki\n\u2022 Logowanie i zapisane dane przeglądarki pozostają\n\u2022 Zwolni miejsce\n\nCzy kontynuowa\u0107?',
        confirmAll: '\u{1F9F9} Wyczy\u015Bci\u0107 WSZYSTKO?\n\n\u26A0\uFE0F Nieodwracalnie usuniesz lokalne dane, w tym zapisy Baby Tracker, zapisane trace z Trace Viewer, dane Sentence Manager, ustawienia i token logowania HA. Dane, kt\u00F3re istniej\u0105 tylko w tej przegl\u0105darce, mog\u0105 przepa\u015B\u0107.\n\nZamiast tego wybierz „Wyczy\u015B\u0107 tylko cache”, aby zachowa\u0107 dane.\n\nKontynuowa\u0107 pe\u0142ny reset?',
        confirmHardReload: 'Wykona\u0107 Hard Reload?\n\nStrona zostanie ca\u0142kowicie prze\u0142adowana.\nNiezapisane dane mog\u0105 zosta\u0107 utracone.\n\nCzy kontynuowa\u0107?',
        logLsCleared: (n) => `\u2705 localStorage wyczyszczony (${n} kluczy usuni\u0119tych)`,
        logLsFailed: (n) => `\u26A0\uFE0F localStorage nie zosta\u0142 w pe\u0142ni wyczyszczony (${n} kluczy pozosta\u0142o)`,
        logSsCleared: (n) => `\u2705 sessionStorage wyczyszczony (${n} kluczy usuni\u0119tych)`,
        logSsFailed: '\u26A0\uFE0F sessionStorage nie zosta\u0142 w pe\u0142ni wyczyszczony',
        logSwUnregistered: (n) => `\u2705 ${n} Service Worker(s) wyrejestrowanych`,
        logSwError: (msg) => `\u274C B\u0142\u0105d SW: ${msg}`,
        logCsDeleted: (n) => `\u2705 ${n} Cache Storage usuni\u0119tych`,
        logCsError: (msg) => `\u274C B\u0142\u0105d Cache: ${msg}`,
        logSwUnavailable: '\u2139\uFE0F Service Workers niedost\u0119pne (wymaga obsługi w przeglądarce oraz HTTPS/localhost). Pomini\u0119to.',
        logCsUnavailable: '\u2139\uFE0F Cache Storage API niedost\u0119pne (wymaga obsługi w przeglądarce oraz HTTPS/localhost). Pomini\u0119to.',
        statUnavailable: 'niedostępne',
        statReadFailed: 'Błąd odczytu',
        logNoPanel: 'Nie znaleziono załadowanych skryptów HA Tools',
        logToolsReloaded: (n, t) => `${n === t ? '\u2705' : '\u26A0'} Pobrano ponownie ${n}/${t} skrypt\u00F3w narz\u0119dzi (cache: reload)`,
        logStorageError: (msg) => `Błąd pamięci przeglądarki: ${msg}`,
        logPurgeIncomplete: 'Czyszczenie niepełne. Błędy pozostają widoczne; ponów akcję lub przeładuj ręcznie.',
        confirmKey: (key) => `Usunąć klucz ${key}? Zapisane dane lub logowanie mogą przepaść. Anuluj, aby je zachować.`,
        logPurgeStart: '\u{1F9F9} Rozpoczynam pe\u0142ne czyszczenie...',
        logPurgeDone: '\u{1F389} Gotowe! Przejrzyj wynik.',
        logHardReload: '\u{1F504} Hard reload za 1s...',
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
        statKeys: 'keys',
        statRegistered: 'registered',
        statCaches: 'caches',
        statEntries: 'entries',
        statScripts: 'scripts',
        deleteKey: 'Delete this key',
        confirmLS: 'Clear localStorage?\n\n\u26A0\uFE0F You will lose your login token, settings, local Baby Tracker records, saved Trace Viewer traces and Sentence Manager data. Data without a copy in HA may be lost.\n\nChoose “Clear caches only” to keep them. Continue?',
        confirmSS: 'Clear sessionStorage?\n\n\u{1F4CB} Data that will be lost:\n\u2022 Current session data (forms, temporary states)\n\u2022 HA login normally remains; other session data is deleted\n\nContinue?',
        confirmSW: 'Unregister Service Workers?\n\n\u2699\uFE0F Effect:\n\u2022 Removes worker registrations; reload the page to stop active control\n\u2022 Login and saved browser data remain\n\u2022 May slow down first load\n\nContinue?',
        confirmCS: 'Delete Cache Storage?\n\n\u{1F4E6} Effect:\n\u2022 Removes entries stored in Cache Storage\n\u2022 Login and saved browser data remain\n\u2022 Frees up space\n\nContinue?',
        confirmAll: '\u{1F9F9} Clear EVERYTHING?\n\n\u26A0\uFE0F This permanently removes browser-local data, including Baby Tracker records, saved Trace Viewer traces, Sentence Manager data, settings and your HA login token. Data stored only in this browser may be lost.\n\nChoose “Clear caches only” instead to keep that data.\n\nContinue with a full reset?',
        confirmHardReload: 'Perform Hard Reload?\n\nThe page will be fully reloaded.\nUnsaved data may be lost.\n\nContinue?',
        logLsCleared: (n) => `\u2705 localStorage cleared (${n} keys deleted)`,
        logLsFailed: (n) => `\u26A0\uFE0F localStorage not fully cleared (${n} keys remain)`,
        logSsCleared: (n) => `\u2705 sessionStorage cleared (${n} keys deleted)`,
        logSsFailed: '\u26A0\uFE0F sessionStorage not fully cleared',
        logSwUnregistered: (n) => `\u2705 ${n} Service Worker(s) unregistered`,
        logSwError: (msg) => `\u274C SW error: ${msg}`,
        logCsDeleted: (n) => `\u2705 ${n} Cache Storage(s) deleted`,
        logCsError: (msg) => `\u274C Cache error: ${msg}`,
        logSwUnavailable: '\u2139\uFE0F Service Workers unavailable (requires browser support and HTTPS/localhost). Skipped.',
        logCsUnavailable: '\u2139\uFE0F Cache Storage API unavailable (requires browser support and HTTPS/localhost). Skipped.',
        statUnavailable: 'unavailable',
        statReadFailed: 'Read failed',
        logNoPanel: 'No loaded HA Tools scripts found',
        logToolsReloaded: (n, t) => `${n === t ? '\u2705' : '\u26A0'} Refetched ${n}/${t} tool scripts (cache: reload)`,
        logStorageError: (msg) => `Browser storage error: ${msg}`,
        logPurgeIncomplete: 'Cleanup incomplete. Errors remain visible; retry the action or reload manually.',
        confirmKey: (key) => `Delete key ${key}? Saved data or login may be lost. Cancel to keep it.`,
        logPurgeStart: '\u{1F9F9} Starting full purge...',
        logPurgeDone: '\u{1F389} Done! Review the result.',
        logHardReload: '\u{1F504} Hard reload in 1s...',
      }
    };
    this._tCache = { lang: this._lang, text: T[this._lang] || T.en };
    return this._tCache.text;
  }

  set hass(val) {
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
    root.querySelector("#confirm-ok").textContent = polish ? "Wyczyść" : "Confirm";
    const message = root.querySelector("#confirm-msg");
    const key = ["confirmLS", "confirmSS", "confirmSW", "confirmCS", "confirmAll", "confirmHardReload"]
      .find(key => message.textContent === previousText[key]);
    if (key) message.textContent = t[key];
    if (this._confirmReviewedReload) message.textContent = this._reviewedReloadMessage();
    root.querySelectorAll("[data-selected-scope]").forEach(node => { node.textContent = polish ? "Wybrany zakres: wynik poniżej" : "Selected scope: result below"; });
    if (this._confirmKeyName != null) message.textContent = t.confirmKey(this._confirmKeyName);
    this._renderResult();
  }

  connectedCallback() {
    this._bindContextEvents();
    this._invalidate();
    if (!this._rendered) this._render();
    this._refreshActionControls();
    this._collectStats();
  }

  _collectStats() {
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
      let size = 0;
      const count = localStorage.length;
      if (count > _PURGE_LIMIT) throw new Error('bounded');
      for (let i = 0; i < count; i++) {
        const key = localStorage.key(i);
        size += (key.length + (localStorage.getItem(key) || '').length) * 2;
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
    try {
      let ssSize = 0;
      let ssCount = sessionStorage.length;
      if (ssCount > _PURGE_LIMIT) throw new Error('bounded');
      for (let i = 0; i < ssCount; i++) {
        const key = sessionStorage.key(i);
        ssSize += (key.length + (sessionStorage.getItem(key) || '').length) * 2;
      }
      stats.sessionStorage = { count: ssCount, sizeKB: (ssSize / 1024).toFixed(1) };
    } catch (e) {
      stats.sessionStorage = { count: null, sizeKB: null, error: 'read_failed' };
    }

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
            const cache = await this._bounded(cacheApi.open(name), true);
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
      }
    }
  }



  _sanitize(str) {
    if (!str) return str;
    try { return decodeURIComponent(escape(str)); } catch(e) { return str; }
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
    const s = this._stats;
    if (!this._authorized()) return;

    // Update stat cards
    const lsEl = root.querySelector('#stat-ls');
    if (lsEl && s.localStorage) {
      setMarkup(lsEl, s.localStorage.error
        ? `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`
        : `<span class="stat-num">${s.localStorage.count}</span> <span data-locale-text="statKeys">${t.statKeys}</span> <span class="stat-sub">(${s.localStorage.sizeKB} KB)</span>`);
    }

    const ssEl = root.querySelector('#stat-ss');
    if (ssEl && s.sessionStorage) {
      setMarkup(ssEl, s.sessionStorage.error
        ? `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`
        : `<span class="stat-num">${s.sessionStorage.count}</span> <span data-locale-text="statKeys">${t.statKeys}</span> <span class="stat-sub">(${s.sessionStorage.sizeKB} KB)</span>`);
    }

    const swEl = root.querySelector('#stat-sw');
    if (swEl && s.serviceWorkers) {
      if (s.serviceWorkers.error) {
        setMarkup(swEl, `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`);
      } else if (s.serviceWorkers.unavailable) {
        setMarkup(swEl, `<span class="stat-num stat-unavail">\u2014</span> <span class="stat-sub"><span data-locale-text="statUnavailable">${t.statUnavailable}</span></span>`);
      } else {
        setMarkup(swEl, `<span class="stat-num">${s.serviceWorkers.count}</span> <span data-locale-text="statRegistered">${t.statRegistered}</span>`);
      }
    }

    const csEl = root.querySelector('#stat-cs');
    if (csEl && s.cacheStorage) {
      if (s.cacheStorage.error) {
        setMarkup(csEl, `<span class="stat-num stat-unavail">—</span> <span class="stat-sub"><span data-locale-text="statReadFailed">${t.statReadFailed}</span></span>`);
      } else if (s.cacheStorage.unavailable) {
        setMarkup(csEl, `<span class="stat-num stat-unavail">\u2014</span> <span class="stat-sub"><span data-locale-text="statUnavailable">${t.statUnavailable}</span></span>`);
      } else {
      const total = s.cacheStorage.caches.every(c => Number.isInteger(c.entries)) ? s.cacheStorage.caches.reduce((sum, c) => sum + c.entries, 0) : '—';
      setMarkup(csEl, `<span class="stat-num">${s.cacheStorage.count}</span> <span data-locale-text="statCaches">${t.statCaches}</span> <span class="stat-sub">(${total} <span data-locale-text="statEntries">${t.statEntries}</span>)</span>`);
      }
    }

    const tsEl = root.querySelector('#stat-ts');
    if (tsEl && s.toolScripts) {
      const count = Number.isInteger(s.toolScripts.count) ? s.toolScripts.count : 'N/A';
      setMarkup(tsEl, `<span class="stat-num">${count}</span> <span data-locale-text="statScripts">${t.statScripts}</span>`);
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
        <span class="key-size">${k.sizeKB} KB</span>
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
          this._confirm(this._t.confirmKey(key), () => this._runSelected('deleteKey', ['localStorage'], key), key);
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
    const disabled = !this.isConnected || !this._authorized() || !!this._operationPromise || this._pendingEffects.size > 0;
    this.shadowRoot?.querySelectorAll('.action-btn, button[data-key]').forEach(button => {
      button.disabled = disabled || (button.id === 'btn-hard-reload' && this._actionResult && !['success', 'no_data'].includes(this._actionResult.status));
    });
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
    let before;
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
    if (row.after == null) {
      this._stats[row.store] = { count: null, error: 'read_failed' };
      node.innerHTML = `<span class="stat-num stat-unavail">—</span> <span data-locale-text="statReadFailed">${t.statReadFailed}</span>`;
      if (row.store === 'localStorage') this.shadowRoot.querySelector('#ls-keys').textContent = t.statReadFailed;
      return;
    }
    const count = row.after + (row.store === 'localStorage' ? row.untouchedAfter ?? 0 : 0);
    const label = row.store === 'serviceWorkers' ? 'statRegistered' : row.store === 'cacheStorage' ? 'statCaches' : 'statKeys';
    this._stats[row.store] = row.store === 'cacheStorage'
      ? { count, caches: row.afterNames.map(name => ({ name, entries: null })) }
      : { count, sizeKB: null, scopes: [] };
    node.innerHTML = `<span class="stat-num">${count}</span> <span data-locale-text="${label}">${t[label]}</span>`;
    if (row.store === 'localStorage') this._renderLsKeys(row.afterNames);
  }

  _runSelected(action, stores, key = null) {
    if (!this.isConnected || !this._authorized()) return Promise.resolve(null);
    if (this._operationPromise) return this._operationPromise;
    if (this._pendingEffects.size) return Promise.resolve(this._actionResult);
    this._operationTimedOut = false; this._operationDeadline = Date.now() + 15000;
    this._epoch++; // In-flight overview reads cannot overwrite the action's newer evidence.
    const token = this._token();
    this._closeConfirm(false);
    this._actionResult = null;
    this._renderResult();
    // Yield once so the coalescing slot is installed before any producer runs.
    const operation = Promise.resolve().then(async () => {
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
      ? { before: 'Przed', after: 'Po', removed: 'Usunięte', failed: 'Nieusunięte', unknown: 'Nieznane', untouched: 'Wyłączone z usuwania (odczytane)', refetched: 'Pobrane ponownie', keys: 'klucze', caches: 'cache', registrations: 'rejestracje', refetches: 'skrypty' }
      : { before: 'Before', after: 'After', removed: 'Removed', failed: 'Failed', unknown: 'Unknown', untouched: 'Excluded (observed)', refetched: 'Refetched', keys: 'keys', caches: 'caches', registrations: 'registrations', refetches: 'scripts' };
    const count = value => value == null ? (pl ? 'nieznane' : 'unknown') : String(value);
    const emptyMessages = pl
      ? { empty_scope: 'Brak elementów do usunięcia w wybranym magazynie.', no_scripts_found: 'Nie znaleziono pasujących skryptów HACS. Niczego nie pobrano.' }
      : { empty_scope: 'There was nothing to remove from the selected store.', no_scripts_found: 'No eligible HACS scripts were found. Nothing was fetched.' };
    container.innerHTML = `<h3>${pl ? 'Wynik wybranej akcji' : 'Selected action result'}</h3>${ui.statusHtml(this._actionResult.status)}` + this._actionResult.components.map(row => {
      const measured = value => Number.isSafeInteger(value) && value >= 0;
      const scale = Math.max(1, ...[row.before, row.after].filter(measured));
      const comparison = ['before', 'after'].map(field => {
        const value = row[field];
        const text = measured(value) ? `${value} ${labels[row.unit]}` : count(null);
        const bar = measured(value) ? `<div class="comparison-track" aria-hidden="true"><div class="comparison-fill" style="width:${value / scale * 100}%"></div></div>` : '';
        return `<div class="comparison-row"><span>${labels[field]}: ${text}</span>${bar}</div>`;
      }).join('');
      const fields = row.store === 'toolScripts' ? ['refetched', 'failed', 'unknown'] : ['removed', 'failed', 'unknown'];
      if (row.untouched != null) fields.push('untouched');
      return `<section class="purge-component"><h4>${this._esc(row.store)} · ${labels[row.unit]}</h4>${ui.statusHtml(row.status)}<div class="comparison">${comparison}</div><dl>${fields.map(field => `<div><dt>${labels[field]}</dt><dd>${count(row[field])}</dd></div>`).join('')}</dl>` +
        (row.removedNames.length ? `<p>${labels.removed}: ${row.removedNames.map(name => `<code>${this._esc(name)}</code>`).join(', ')}</p>` : '') +
        (row.failedNames.length ? `<p>${labels.failed}: ${row.failedNames.map(name => `<code>${this._esc(name)}</code>`).join(', ')}</p>` : '') +
        (row.status === 'no_data' && emptyMessages[row.reason] ? `<p>${emptyMessages[row.reason]}</p>` : '') +
        (row.store === 'toolScripts' ? `<p>${pl ? 'Pobranie nie oznacza wykonania skryptów.' : 'Refetch does not execute scripts.'}</p>` : '') +
        (row.store === 'serviceWorkers' ? `<p>${pl ? 'Usunięcie rejestracji nie kończy kontroli aktywnej strony; po przeglądzie wyniku potwierdź przeładowanie.' : 'Unregistration does not stop control of the active page; review the result before confirming reload.'}</p>` : '') +
        (row.store === 'cacheStorage' ? `<p>${pl ? 'Liczba wpisów cache: nieznana (nie odczytano).' : 'Cache entry counts: unknown (not read).'}</p>` : '') +
        (row.newEntries ? `<p>${pl ? 'Nowe wpisy po akcji' : 'New entries after action'}: ${row.newEntries}</p>` : '') + '</section>';
    }).join('') + `<p>${pl ? 'Pozostałe magazyny: nie wybrano, nie sprawdzono.' : 'Other stores: not selected, not checked.'}</p><p>${ui.statusHtml('unconfirmed')} ${pl ? 'Cache HTTP: nieznany; JavaScript przeglądarki nie może potwierdzić usunięcia.' : 'HTTP cache: unknown; browser JavaScript cannot verify deletion.'}</p><p>${['success', 'no_data'].includes(this._actionResult.status) ? (pl ? 'Przejrzyj wynik, następnie osobno potwierdź Hard Reload.' : 'Review this result, then confirm Hard Reload separately.') : (pl ? 'Niepełny wynik pozostaje widoczny. Przeładowanie jest zablokowane do pomyślnego zakończenia wybranej akcji.' : 'Incomplete result remains visible. Reload is blocked until the selected action succeeds.')}</p>`;
    this._refreshActionControls();
  }

  _hardReload(reviewed = false) {
    if (reviewed !== true) return;
    if (!this.isConnected || !this._authorized() || this._operationPromise || this._pendingEffects.size || this._reloadTimer ||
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

  _addLog(msg, type = 'info') {
    const logEl = this.shadowRoot?.querySelector('#action-log');
    if (!logEl || !this._authorized()) return;
    const time = new Date().toLocaleTimeString(this._lang === 'pl' ? 'pl-PL' : 'en-US');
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
.donate-buttons { display: flex; gap: 10px; flex-wrap: wrap; }
.donate-btn {  display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px;  border-radius: 12px; font-weight: 700; font-size: 13px; letter-spacing: -0.005em;  text-decoration: none; transition: transform 0.2s cubic-bezier(0.4,0,0.2,1), box-shadow 0.2s, filter 0.2s;  border: 1px solid transparent;}
.donate-btn:hover { transform: translateY(-2px); filter: brightness(1.05); }
.donate-btn.coffee {  background: linear-gradient(135deg, #FFDD00, #FFC700); color: #000;  box-shadow: 0 4px 14px -2px rgba(255, 221, 0, 0.4);}
.donate-btn.coffee:hover { box-shadow: 0 8px 24px -4px rgba(255, 221, 0, 0.55); }
.donate-btn.paypal {  background: linear-gradient(135deg, #0070ba, #005ea6); color: #fff;  box-shadow: 0 4px 14px -2px rgba(0, 112, 186, 0.45);}
.donate-btn.paypal:hover { box-shadow: 0 8px 24px -4px rgba(0, 112, 186, 0.6); }
:host(.bento-dark) .donate-section { background: linear-gradient(135deg, rgba(129,140,248,0.10), rgba(244,114,182,0.10)); border-color: rgba(129,140,248,0.25); }
:host(.bento-dark) .donate-section h3 { background: linear-gradient(135deg, #a5b4fc, #f9a8d4); -webkit-background-clip: text; background-clip: text; color: transparent; }
:host(.bento-dark) .donate-section p { color: #d6d3d1; }
@media (max-width: 600px) {  .donate-section { flex-direction: column; text-align: center; padding: 18px; }  .donate-buttons { justify-content: center; width: 100%; } }

/* Prereq banner — premium */
.prereq-banner {  display: flex; align-items: flex-start; gap: 14px; padding: 16px 20px;  border-radius: var(--bento-radius-sm, 12px); margin: 0 0 16px;  font-size: 13px; line-height: 1.55; border: 1px solid;  font-family: 'Inter', sans-serif; letter-spacing: -0.005em;  position: relative; overflow: hidden;}
.prereq-banner::before {  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px;}
.prereq-banner.prereq-error { background: rgba(239,68,68,0.06); border-color: rgba(239,68,68,0.25); color: #991b1b; }
.prereq-banner.prereq-error::before { background: linear-gradient(180deg, #ef4444, #f87171); }
.prereq-banner.prereq-info  { background: rgba(99,102,241,0.06); border-color: rgba(99,102,241,0.25); color: #4338ca; }
.prereq-banner.prereq-info::before  { background: linear-gradient(180deg, #6366f1, #8b5cf6); }
.prereq-banner .prereq-icon { font-size: 22px; line-height: 1; padding-top: 2px; flex-shrink: 0; }
.prereq-banner .prereq-text { flex: 1; min-width: 0; }
.prereq-banner .prereq-text strong { font-weight: 700; letter-spacing: -0.01em; }
.prereq-banner code {  background: rgba(0,0,0,0.06); padding: 1px 7px; border-radius: 5px;  font-size: 12px; font-family: 'JetBrains Mono', ui-monospace, monospace;  border: 1px solid rgba(0,0,0,0.08);}
.prereq-banner .prereq-cta {  display: inline-flex; align-items: center; padding: 8px 16px; border-radius: 10px;  background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff !important;  text-decoration: none; font-weight: 700; font-size: 12.5px; flex-shrink: 0;  letter-spacing: -0.005em;  box-shadow: 0 4px 14px -2px rgba(99,102,241,0.45);  transition: all 0.2s cubic-bezier(0.4,0,0.2,1);}
.prereq-banner .prereq-cta:hover { transform: translateY(-1px); box-shadow: 0 8px 24px -4px rgba(99,102,241,0.6); }
:host(.bento-dark) .prereq-banner.prereq-error { background: rgba(248,113,113,0.10); border-color: rgba(248,113,113,0.30); color: #fca5a5; }
:host(.bento-dark) .prereq-banner.prereq-info { background: rgba(129,140,248,0.10); border-color: rgba(129,140,248,0.30); color: #c7d2fe; }
:host(.bento-dark) .prereq-banner code { background: rgba(255,255,255,0.06); border-color: rgba(255,255,255,0.10); }
@media (max-width: 600px) {  .prereq-banner { flex-direction: column; align-items: stretch; padding-left: 20px; }  .prereq-banner .prereq-cta { align-self: flex-start; } }

/* First-run intro banner — premium */
.intro-banner {  position: relative; padding: 18px 52px 18px 22px; margin: 0 0 18px;  background: linear-gradient(135deg, rgba(99,102,241,0.08), rgba(236,72,153,0.06));  border: 1px solid rgba(99,102,241,0.20);  border-radius: var(--bento-radius-sm, 12px);  font-size: 13px; line-height: 1.55; overflow: hidden;  font-family: 'Inter', sans-serif; letter-spacing: -0.005em;  animation: bentoSlideIn 0.4s cubic-bezier(0.4, 0, 0.2, 1);}
.intro-banner::before {  content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px;  background: linear-gradient(90deg, #6366f1, #8b5cf6, #ec4899);}
.intro-banner .intro-headline {  font-weight: 700; font-size: 14.5px; margin-bottom: 10px; letter-spacing: -0.02em;  background: linear-gradient(135deg, #6366f1, #ec4899);  -webkit-background-clip: text; background-clip: text; color: transparent;  display: flex; align-items: center; gap: 8px;}
.intro-banner .intro-steps {  margin: 8px 0 0; padding: 0; list-style: none; counter-reset: introstep;}
.intro-banner .intro-steps li {  margin-bottom: 8px; line-height: 1.55; color: var(--bento-text, #0c0a09);  padding-left: 32px; position: relative; counter-increment: introstep;  font-size: 12.5px;}
.intro-banner .intro-steps li::before {  content: counter(introstep); position: absolute; left: 0; top: -1px;  width: 22px; height: 22px; border-radius: 50%;  background: var(--bento-card, #fff); border: 1px solid rgba(99,102,241,0.25);  display: flex; align-items: center; justify-content: center;  font-size: 11px; font-weight: 800; color: #6366f1;  font-family: 'JetBrains Mono', ui-monospace, monospace;  font-feature-settings: 'tnum' 1;}
.intro-banner .intro-dismiss {  position: absolute; top: 12px; right: 14px;  background: var(--bento-card, transparent); border: 1px solid var(--bento-border, transparent);  cursor: pointer; font-size: 14px; line-height: 1;  color: var(--bento-text-secondary, #64748B);  padding: 4px 8px; border-radius: 999px;  transition: all 0.15s ease;}
.intro-banner .intro-dismiss:hover {  background: var(--bento-bg-2, #e7e5e4); color: var(--bento-text, #0c0a09);  transform: rotate(90deg);}
:host(.bento-dark) .intro-banner { background: linear-gradient(135deg, rgba(129,140,248,0.14), rgba(244,114,182,0.10)); border-color: rgba(129,140,248,0.30); }
:host(.bento-dark) .intro-banner .intro-headline { background: linear-gradient(135deg, #a5b4fc, #f9a8d4); -webkit-background-clip: text; background-clip: text; color: transparent; }
:host(.bento-dark) .intro-banner .intro-steps li { color: #fafaf9; }
:host(.bento-dark) .intro-banner .intro-steps li::before { background: #16161f; border-color: rgba(129,140,248,0.35); color: #a5b4fc; }
:host(.bento-dark) .intro-banner .intro-dismiss { background: #16161f; border-color: #27272f; color: #d6d3d1; }
:host(.bento-dark) .intro-banner .intro-dismiss:hover { background: #27272f; color: #fafaf9; }


        /* Inter font loaded by ha-tools-loader.js - no @import needed */

        
/* ===== BENTO DESIGN SYSTEM (local fallback) ===== */

:host {
  --bento-primary: #3B82F6;
  --bento-primary-hover: #2563EB;
  --bento-primary-light: rgba(59, 130, 246, 0.08);
  --bento-success: #10B981;
  --bento-success-light: rgba(16, 185, 129, 0.08);
  --bento-error: #EF4444;
  --bento-error-light: rgba(239, 68, 68, 0.08);
  --bento-warning: #F59E0B;
  --bento-warning-light: rgba(245, 158, 11, 0.08);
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
          font-family: 'Inter', sans-serif;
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
          grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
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
        .stat-value { font-size: 14px; font-weight: 500; word-break: break-word; overflow: hidden; }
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
          font-family: 'Inter', sans-serif;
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
        .log-success { background: rgba(16, 185, 129, 0.08); color: #065f46; }
        .log-error { background: rgba(239, 68, 68, 0.08); color: #991b1b; }
        .log-info { background: rgba(59, 130, 246, 0.06); color: #1e40af; }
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
        .confirm-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 999; display: none; align-items: center; justify-content: center; }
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

      <div class="card">
        <h2>\u{1F9F9} <span class="card-title" ${this._config?.title ? '' : 'data-locale-text="title"'}>${this._esc(this._config?.title || t.title)}</span> <span class="ha-ver">HA <span id="ha-version">...</span></span></h2>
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
                <div class="stat-label">Tool Scripts</div>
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
                <div class="log-entry log-info"><span class="log-time">${new Date().toLocaleTimeString(this._lang === 'pl' ? 'pl-PL' : 'en-US')}</span> ${t.logReady}</div>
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

        <div class="confirm-overlay" id="confirm-overlay">
          <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
            <h3 id="confirm-title">${this._lang === 'pl' ? 'Potwierdzenie' : 'Confirm'}</h3>
            <p id="confirm-msg"></p>
            <div class="confirm-dialog-btns">
              <button class="btn-cancel" id="confirm-cancel">${this._lang === 'pl' ? 'Anuluj' : 'Cancel'}</button>
              <button class="btn-confirm-ok" id="confirm-ok">${this._lang === 'pl' ? 'Wyczy\u015B\u0107' : 'Confirm'}</button>
            </div>
          </div>
        </div>

        ${this._hass?.user?.is_admin && this._config?.show_support !== false && !_localSupportDismissed() ? (this._lang === 'pl' ? _LOCAL_DONATE_HTML.replace('Optional support for HA Tools', 'Opcjonalne wsparcie HA Tools').replace('Dismiss support link', 'Ukryj link wsparcia') : _LOCAL_DONATE_HTML) : ''}
        </div>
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
    this.shadowRoot.querySelector('#confirm-ok').addEventListener('click', async () => {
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
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this._closeConfirm(); }
      if (e.key === 'Tab') {
        e.preventDefault();
        const cancel = this.shadowRoot.querySelector('#confirm-cancel');
        const ok = this.shadowRoot.querySelector('#confirm-ok');
        (this.shadowRoot.activeElement === cancel ? ok : cancel).focus();
      }
    });

    // Bind events (with custom confirmation for destructive actions)
    this.shadowRoot.querySelector('#btn-purge-ls').addEventListener('click', () => this._confirm(this._t.confirmLS, () => this._purgeLocalStorage()));
    this.shadowRoot.querySelector('#btn-purge-ss').addEventListener('click', () => this._confirm(this._t.confirmSS, () => this._purgeSessionStorage()));
    this.shadowRoot.querySelector('#btn-purge-sw').addEventListener('click', () => this._confirm(this._t.confirmSW, () => this._purgeServiceWorkers()));
    this.shadowRoot.querySelector('#btn-purge-cs').addEventListener('click', () => this._confirm(this._t.confirmCS, () => this._purgeCacheStorage()));
    this.shadowRoot.querySelector('#btn-reload-tools').addEventListener('click', () => this._forceReloadTools());
    this.shadowRoot.querySelector('#btn-purge-all').addEventListener('click', () => this._confirm(this._t.confirmAll, () => this._purgeAll()));
    this.shadowRoot.querySelector('#btn-purge-caches').addEventListener('click', () => this._purgeCachesOnly());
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
    const values = { title: this._config.title ?? 'Purge Cache' };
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
window.customCards.push({ type: 'ha-purge-cache', name: 'Purge Cache', description: 'Clear browser cache and scripts', preview: false });
