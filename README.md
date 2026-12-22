# Purge Cache

![Purge Cache — clear browser caches for Home Assistant](banner.png)


<!-- marketing-gallery -->
<p align="center">
  <a href="docs/screenshots/marketing/showcase-01.jpg"><img src="docs/screenshots/marketing/showcase-01-800.jpg" alt="See what your browser keeps" width="400"></a>
  <a href="docs/screenshots/marketing/showcase-02.jpg"><img src="docs/screenshots/marketing/showcase-02-800.jpg" alt="Clear caches, verified" width="400"></a><br>
  <a href="docs/screenshots/marketing/showcase-03.jpg"><img src="docs/screenshots/marketing/showcase-03-800.jpg" alt="Reload tool scripts" width="400"></a>
  <a href="docs/screenshots/marketing/showcase-04.jpg"><img src="docs/screenshots/marketing/showcase-04-800.jpg" alt="Clear localStorage: logs you out, export data first" width="400"></a>
</p>
<!-- /marketing-gallery -->

Inspect and clear this browser's storage from a Home Assistant card. Choose a
storage area, review what was actually removed, and decide when to reload.

[![Version](https://img.shields.io/github/v/release/MacSiem/ha-purge-cache)](https://github.com/MacSiem/ha-purge-cache/releases) [![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

## How it works

1. **Inspect browser storage.** See localStorage and sessionStorage key counts,
   Service Worker registrations and Cache Storage. Expand the localStorage list
   to inspect key names and estimated sizes or delete one selected key.
2. **Choose the scope.** Each storage area has its own action. **Clear caches
   only** removes Service Worker registrations and Cache Storage while retaining
   login and localStorage/sessionStorage data. **Clear EVERYTHING** also removes
   localStorage and sessionStorage and refetches detected tool scripts.
3. **Review the result.** Each selected area reports before, after, confirmed
   removals, failures and unknown outcomes in its own units. Where both counts
   are available, a pair of bars compares them on a common scale for that area.
   Removed key and cache names stay in the current card session. Unselected
   areas are explicitly marked as not checked.
4. **Reload when ready.** Cleanup leaves its result visible. **Hard Reload** is a
   separate confirmed action. An incomplete or unconfirmed selected action
   blocks that button so a reload cannot hide its result.

Success requires both the deletion acknowledgement and an independent readback.
Partial results, failures and unknown outcomes remain distinct. A browser API
that is not offered shows **No data**, as does a verified empty store; a denied
one shows **Read failed**. On an http address browsers offer no Service Workers
or Cache Storage, so there is nothing to clear there. A new entry created during
cleanup is reported separately. The normal HTTP cache remains unconfirmed
because browser JavaScript cannot verify that it was cleared.

Cleanup captures at most 512 entries per storage area, with identifiers up to
2,048 characters. If a reliable bounded snapshot cannot be read, that area is not
mutated and its outcome stays unknown. Purge Cache's two instruction/support
dismissal preferences are preserved and counted as excluded when observed.

Every clean-up action, including **Clear caches only** and deleting one key,
asks for confirmation first. The question says what will be removed (with the
number of keys, Service Workers, caches or entries and the size when the browser
reports them), what is not affected and that it cannot be undone, and the
confirm button names the action, for example **Remove 1,240 entries**.
localStorage and sessionStorage are read right before the question; if new data
appears in a store the question called empty, the card asks again. A double tap
runs the clean-up once. Confirmation starts on Cancel; Cancel and Escape change
nothing and return focus to the button you pressed, and Tab, Enter and Space
work from the keyboard. Cleanup never runs merely because the card is opened or
updated. The card only acts on the browser it is open in, so household members
can use it like administrators.

Storage counts and results update in place. The localStorage list has its own
scroll area, so changes to the number of keys keep the dashboard layout steady.

All operations use the current browser and Home Assistant origin. Household
members can maintain their own browser storage, including while HA is offline.
Changing the active account, connection or card configuration discards private
results and prevents remaining steps of an old request from continuing. Nothing
changes HA server configuration, automations or history.

## Screenshots

| Light, 320 px viewport | Light, 390 px viewport | Dark, 390 px viewport |
|---|---|---|
| ![Compact card at 320 pixels](docs/screenshots/card-320-light.png) | ![Main view in the light theme](docs/screenshots/card-main-light.png) | ![Main view in the dark theme](docs/screenshots/card-main-dark.png) |

![Result of Clear caches only: four caches before, none after](docs/screenshots/cache-result.png)

Home Assistant 2026.12.0 with synthetic browser data. "Clear caches only" removed
all four caches and confirmed it by reading Cache Storage again; Service Workers had
nothing to remove.

## Card sizes

![Purge Cache as buttons, tiles and a compact card on a phone (dark theme)](docs/screenshots/card-sizes-4.4-dark-390.png)

![Purge Cache sizes on a wide screen (light theme)](docs/screenshots/card-sizes-4.4-light-1280.png)

*Captured with version 4.4.0 in a separate test Home Assistant with synthetic
browser data. [Capture details](docs/screenshots/card-sizes-4.4-provenance.json).*

Like the other HA Tools cards, Purge Cache can sit on a dashboard as a small
card. Set **Card size** in the visual editor, or `variant` in YAML:

- `button` and `tile`: one row with the icon, the name and the number of Cache
  Storage caches in this browser; on wider cards also localStorage keys and
  Service Workers.
- `compact`: the name and number of caches on one line, localStorage keys and
  Service Workers below.
- No `variant` (or `full`): the full Purge Cache, exactly as before.

Tap a small card to open the full Purge Cache in a window (a full-screen sheet on
phones) with the same settings. Every clean-up action stays there, with its
confirmation; a small card never deletes anything. Press Esc or Back to close
the window. Household members see the same card for their own browser.

Small cards count caches without opening them and refresh only when the card
appears, when you return to the tab or window, and when another tab changes
storage. Numbers change in place.

```yaml
type: custom:ha-purge-cache
variant: button             # button | tile | compact | full
name: Cache                 # optional label on the small card and the window title
appearance: pill            # card | flat | pill
tap_target: full            # full | more-info (with tap_entity) | navigate (with navigation_path)
hold_action: none           # button only: none | full | more-info | navigate
```

`compact: true` was never a Purge Cache option; a card that has it keeps the
full card. Use `variant: compact` for the compact size.

## Installation

1. Open HACS → Custom repositories.
2. Add `https://github.com/MacSiem/ha-purge-cache` as category **Dashboard**
   (Lovelace plugin).
3. Install **Purge Cache** and reload your browser.

HACS adds the dashboard resource for you. Dashboards in YAML mode need it added by hand:

```yaml
lovelace:
  resources:
    - url: /hacsfiles/ha-purge-cache/ha-purge-cache.js
      type: module
```

## Quick start

```yaml
type: custom:ha-purge-cache
```

No options are required. Optional configuration:

```yaml
type: custom:ha-purge-cache
title: Browser maintenance   # default: the tool name in your language
variant: full                # button | tile | compact | full (see Card sizes)
show_support: false
show_help: false
inspect_cache_entries: false
```

`inspect_cache_entries` defaults to `true` and counts entries by opening existing caches. A cache removed concurrently can be recreated by that inspection. Set it to `false` to read cache counts only. Deletion results never open caches to count their entries. This option is also available in the visual editor.

`show_help` controls the help section; the older `show_tips` option is honored when `show_help` is absent. Help starts collapsed on narrow screens; an explicit expanded or collapsed choice is remembered across visits on every screen size. The visual editor exposes these options.

`title` is shown literally and wraps within the card. `show_support: false` hides the optional administrator-only support link. You can also dismiss the instructions and support link in the card; dismissal persists when browser storage is available.

## Updating from 4.3.x

Update through HACS and reload the page. Existing cards keep their look and size;
the small sizes appear only when you set `variant`.

## Updating from 4.1.x

Update through HACS and reload the frontend so it loads the new JavaScript. The
card type, title and support settings are unchanged; there is no server-side
migration. Browser data is preserved by the update itself. The main behavior
change is that cleanup leaves a measured result on screen instead of reloading
automatically. Review it, then use the separate Hard Reload action if needed.

Purge Cache keeps only its help and dismissal preferences in localStorage. Action results
and their key names are held in memory and disappear on reload or context change.
Export important records from the tool that owns them before choosing a broader
storage deletion. Rolling back the card version cannot restore deleted data.

## FAQ

**When do I need this?**
When a dashboard or HA Tools card won't pick up an update, a panel misbehaves
after an upgrade, or you want to reset frontend state without digging through
browser devtools.

**Will I get logged out?**
Only if you clear **localStorage** (your HA login token lives there) or use
**Clear EVERYTHING**. Both can also erase local Baby Tracker records, saved
Trace Viewer traces, Sentence Manager data and other browser-only data. Use **Clear caches only** to
retain these. Browser Cache Storage is separate from the normal HTTP cache. If a HACS
JavaScript update still appears stale, use **Reload tool scripts** and then
reload the page: the card re-downloads each loaded HACS script at its exact URL,
so the next normal reload uses the new copy.

**Does it change anything on my HA server?**
No. All actions are strictly browser-side; your configuration, automations
and history are untouched.

**Can I use it in automations?**
No, and this is by design. Browser caches and storage live in each browser, not on
the Home Assistant server, so the card adds no entities, actions or events. Open the
card on the device or browser you want to clean.

**Does this send data anywhere?**
Storage keys and values are not uploaded. The card has no telemetry or CDN assets. Reload tool scripts only refetches detected JavaScript from your own HA origin with `cache: reload`, which replaces the browser's HTTP cache entry for that exact URL; it does not execute those copies.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## Support

- [Buy Me a Coffee](https://buymeacoffee.com/macsiem)
- [PayPal](https://www.paypal.com/donate/?hosted_button_id=Y967H4PLRBN8W)

The optional in-card support link is shown only to administrators. Dismiss it in the card or set `show_support: false` in the card configuration.

## License

MIT, see [LICENSE](LICENSE).

## Privacy and data

The card inspects browser storage for this Home Assistant origin. The cache-only action preserves localStorage; broader deletion choices can remove data saved by other cards. Read the confirmation and export important data first. Storage keys and values may contain private household information.

See [SECURITY.md](SECURITY.md) for safe vulnerability reporting and [NOTICE](NOTICE) for licensing notices.
