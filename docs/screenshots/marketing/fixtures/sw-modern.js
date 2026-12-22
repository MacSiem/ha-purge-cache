// Minimal stand-in for the Home Assistant frontend service worker (screenshot fixture only).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
