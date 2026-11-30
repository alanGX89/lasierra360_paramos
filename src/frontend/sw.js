/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICE WORKER: NOTIFICACIONES PUSH
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

self.addEventListener('push', function (event) {
    if (event.data) {
        let data = {};
        try {
            data = event.data.json();
        } catch (e) {
            data = { title: 'Notificacion', body: event.data.text() };
        }

        const options = {
            body: data.body || 'Tienes una nueva notificacion en LaSierra360',
            icon: '/frontend/img/logo.png', // Logo por defecto
            vibrate: [200, 100, 200, 100, 200, 100, 200],
            data: {
                url: data.url || '/erp/dashboard'
            },
            requireInteraction: true // Se queda en pantalla hasta que se cierre
        };

        event.waitUntil(
            Promise.all([
                self.registration.showNotification(data.title || 'LaSierra360', options),
                clients.matchAll({ includeUncontrolled: true, type: 'window' })
                    .then(function (openTabs) {
                        openTabs.forEach(function (tab) {
                            tab.postMessage({ type: 'PUSH_RECEIVED', data: data });
                        });
                    })
            ])
        );
    }
});

self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    event.waitUntil(
        clients.openWindow(event.notification.data.url)
    );
});
