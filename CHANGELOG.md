# Changelog — Purge Cache

## 4.4.1 (2026-12-22)

- Every clean-up asks first with a plain summary: what will be removed, with the number of keys, Service Workers, caches or entries and the size when the browser reports them, what is not affected, and that it cannot be undone. The confirm button names the action, for example **Remove 1,240 entries** or **Usuń 1 240 wpisów**. When a number is not known, the summary says so in words.
- **Clear caches only** now asks for confirmation too, like the other clean-up actions.
- localStorage and sessionStorage are read right before the question, so the count and the warning about your login and saved data match what is there. If new data appears in a store the question called empty, the card asks again instead of removing it.
- A double tap on the confirm button runs the clean-up once, and further quick taps in the same place do nothing, so they cannot open or confirm another question under your finger; Cancel and Esc close the question, change nothing and return focus to the button you pressed.
- Household members keep using the card as before: it only acts on their own browser, so no action is reserved for administrators.
- The minimum Home Assistant version is now 2024.4.1, the oldest one that current HACS supports and this card is tested on.

**Fixed**

- Service Workers and Cache Storage that the browser does not offer show **No data** (Polish: **Brak danych**) instead of a raw "unavailable".
- On an http address the browser offers no Service Workers or Cache Storage. The question and the result now say so plainly, and **Clear EVERYTHING** no longer ends as incomplete with the page reload blocked.
- The number of localStorage keys in the question leaves out the card's own display settings, which stay. An empty store says that there is nothing to remove. The key list then says **No keys to remove** instead of showing an empty frame.
- A clean-up or a page reload chosen while the card is still counting cache entries is no longer ignored; the clean-up waits for the count to end.
- Esc still closes the question after you click its text.
- After **Clear EVERYTHING** the result no longer mentions other stores that were "not selected".
- The page reload has its own button label (**Reload**, Polish: **Przeładuj**) and is translated in Polish; a long question opens at its first line.
- Times in the action log follow the Home Assistant clock: "9:00:05 PM" on a 12-hour clock, "09:00:05" on a 24-hour clock, also in English with a 24-hour setting.
- Numbers on the card and in the result read correctly in both languages: "1 cache", "2 klucze", "1 skrypt", and sizes use a decimal comma in Polish ("10,1 KB"). The "Tool Scripts" heading is translated and long Polish words are no longer split in narrow columns.
- A name that is cut off on a Button or Tile shows in full when you point at it.

## 4.4.0 (2026-12-07)

- New card sizes: `variant: button`, `tile` or `compact` shows a small card with the number of Cache Storage caches, localStorage keys and Service Workers in this browser. A tap opens the full Purge Cache in a dialog with the same settings; all clean-up actions and their confirmations stay there. Tap, hold and double tap can instead open entity details or another view.
- Without `variant` (or with `variant: full`) the card looks and sizes exactly as before. `compact: true` was never a Purge Cache option and keeps the full card.
- Small sizes work right after installation, also when Home Assistant connects after the card appears, and the numbers change in place without redrawing the card. They count caches without opening them and never poll.
- The visual editor sets the size, style and tap actions on Home Assistant's own form.
- Card sizes come from the shared HA Tools card layout 1.0.3; CI checks that the embedded copy matches the reviewed source.
- The card picker links the documentation, and the browser console shows the loaded version.
- README: card sizes with synthetic screenshots; existing screenshots re-encoded to about a third of their size.

## 4.3.2 (2026-12-05)

- Action results name each store plainly (Service Workers, Cache Storage) instead of internal API names.
- The actions log is hidden until there is something in it, so no empty frame is shown.
- New screenshots from Home Assistant 2026.12.0.

- Result log lines (success, error and info) stay readable in light and dark themes.
- The card shows once in the card picker even if the script is loaded twice, with a clearer description.
- README: the card has no entities or actions by design, because caches live in each browser.
- The card follows your Home Assistant theme: primary, success, warning and error colours and the body font come from the theme, in light and dark mode.
- The card is a standard Home Assistant card (`ha-card`), and its title uses a Material icon instead of an emoji.
- A new card's title follows your language; set `title` to keep your own.
- Removed unused styles; the script is about 5 KB smaller.
- README: how to add the resource to dashboards in YAML mode.

## 4.3.1 (2026-12-04)

- Reload tool scripts now refreshes the browser's HTTP cache for the exact script URLs the dashboard loads, so a normal page reload picks up the new HACS version. Hard Reload reloads the page without adding a parameter to its address.
- Stop the 15-second background refresh. Counts update when the card appears, when you return to the tab or window, after actions and when another tab changes storage.
- Lighter Home Assistant updates: no style recalculation or full configuration comparison on every state change.
- Keep the optional support link inside the card frame.
- Tool Scripts now counts the same loaded HACS scripts that Reload tool scripts refreshes. Translate the loading placeholder.

## 4.3.0 (2026-11-30)

- Group actions by effect and emphasize operations that remove browser data.
- Put optional help after actions, add `show_help` with legacy `show_tips` compatibility, and preserve the help preference.
- Refresh browser counts in place on relevant activity and when switching dashboard layouts. Preserve confirmation dialogs, focus and the position of neighboring cards.
- Compare before and after counts on the same scale for each selected storage area when both measurements are available.
- Report verified empty stores as No data. A combined action finishes successfully when all selected stores were either cleared or verified empty.
- Keep storage labels, action descriptions and keyboard focus readable in narrow Sections and Masonry layouts.

## 4.2.0 (2026-10-13)

- Filter and deduplicate eligible HACS scripts before applying the refetch bound. Confirm completed response bodies even when Resource Timing stops recording; show No data for empty discovery.
- Keep reviewed-reload confirmations and selected-scope labels in the current language without moving keyboard focus.

- Show a persistent result for the selected action: before/after counts, confirmed removals, failures, unknown outcomes and removed key/cache names. Keep storage units separate and leave unselected areas explicitly unchecked.
- Require deletion acknowledgement and independent readback before reporting success. Keep API denial, missing APIs, concurrent new entries and incomplete results distinct from an empty store.
- Capture bounded exact keys and preserve Purge Cache's dismissal preferences. Keep values out of action results and stop remaining work when the account, connection or card context changes.
- Leave results visible after cleanup. Hard Reload now requires its own confirmation and stays blocked while the selected result is incomplete or unconfirmed. Cache-only still preserves localStorage and sessionStorage.
- Add an editor option to disable cache-entry inspection. Deletion results never reopen caches; script refetch reports downloaded files without claiming execution or HTTP-cache deletion.
- Use shared Polish/English result labels, larger touch controls and visible keyboard focus. Keep action timestamps readable in both themes and wrap storage labels at word boundaries. Preserve editor selection and unknown configuration fields during Home Assistant updates.

## 4.1.15 (2026-10-06)

- Add Clear caches only: unregister Service Workers and delete Cache Storage while preserving login and all localStorage/sessionStorage data.
- Require confirmation for every data-deleting action, including a single key. Warn about Baby Tracker, Trace Viewer and Sentence Manager data; default focus to Cancel and support Tab/Escape with focus restoration.
- Count confirmed removals and preserve a readable report when an action fails. Catch denied API getters, distinguish unavailable APIs from read failures, and allow retry without an automatic reload hiding errors.
- Refetch detected dynamic HACS scripts with their existing version query and cache: no-store. Do not execute refetched code or claim to clear the HTTP cache.
- Refresh Polish and English labels in place, preserving focus, expanded sections, pending confirmation and literal history. Make key disclosure keyboard accessible.
- Render configured titles safely and wrap long text. Preserve collected statistics and action history when the card renders after initialization or a configuration change.
- Keep the natural height in Home Assistant Sections. Verify light/dark, narrow/wide and native Chrome 200% layouts; refresh synthetic screenshots.

## 4.1.14 (2026-09-01)

- Fixed the card crossing its Home Assistant Sections row boundary when the help panel or dynamic content makes it taller than six grid rows.
- Sections now use the card's natural content height while retaining full-width and half-width resize options.
- Added a regression check that rejects fixed row constraints for this dynamic card.

## 4.1.13 (2026-08-28)

- Isolation: Bento CSS is component-local and cannot be captured from `window.HAToolsBentoCSS` by load order.
- Security: remove the suite-wide DOM/shadow-root injector; the support footer now renders only inside this card.
- Security: normalize localStorage keys and editor values before inherited escaping; restore the editor's scoped escape helper.
- Layout/lifecycle: make the action grid respect narrow card boundaries and cancel delayed reload on disconnect.
- Accuracy: report the public card registry exactly, or N/A when unavailable; remove the fabricated minimum and document scan.
- Test: add foreign-card isolation, no-document-observer and hostile-array runtime checks.

## 4.1.12 (2026-07-18)

- Fix: "Clear EVERYTHING" now hard-reloads the page, as the README documents. Previously the reload only happened via the separate Hard reload button.

## 4.1.11 (2026-07-18)

- Fix (UI): the small accent dot before section titles no longer detaches from the title text (it was pushed to the opposite edge by the header's flex space-between); it is now pinned next to the title.


## [4.1.8] - 2026-06-15

- Theme: dark/light now follows the active Home Assistant theme (luminance of --card-background-color) instead of OS prefers-color-scheme.


## [4.1.7] - 2026-06-15

- Theme: dark/light now follows the active Home Assistant theme (luminance of --card-background-color) instead of OS prefers-color-scheme.


## [4.1.6] - 2026-06-15

- Theme: dark/light now follows the active Home Assistant theme (luminance of --card-background-color) instead of OS prefers-color-scheme.


## [4.1.3] - 2026-05-12

### Fixed
- Removed Google Fonts CDN @import (1 occurrence(s)); now uses system font stack with Inter as the preferred locally-installed face.
- Normalized bare `font-family: "Inter", sans-serif` declarations to a complete cross-platform system stack.
- Privacy section in README: claim now matches behaviour (no CDN dependencies).

All notable changes to **Purge Cache** are documented here.

## [4.0.0] - 2026-05-10

### Major
- **Split from `MacSiem/ha-tools` monorepo** into a dedicated standalone HACS plugin.
- Bundled Bento Design System CSS inline — no shared dependency required.
- Inlined `_haToolsEsc` XSS sanitizer.
- Persistence keys migrated to per-tool namespace `ha-purge-cache-…` (clean break — old data under `ha-tools-…` is **not** migrated automatically).
- Donation/support footer added to the panel.
- Cross-tool discovery banner removed; each tool stands on its own.

### Compatibility

- Home Assistant ≥ 2024.1.0
