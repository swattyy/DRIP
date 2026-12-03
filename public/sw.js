// Minimal service worker so DRIP can be installed to the home screen.
// It never caches API data or photos: every request goes to the server as normal.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
