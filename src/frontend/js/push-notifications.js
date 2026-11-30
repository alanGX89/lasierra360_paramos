/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENTE PUSH NOTIFICATIONS
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const PushManagerApp = {
    checkSupport() {
        if (!('serviceWorker' in navigator)) {
            console.warn('Los Service Workers no estan soportados en este navegador.');
            return false;
        }
        if (!('PushManager' in window)) {
            console.warn('Push Notifications no estan soportados en este navegador.');
            return false;
        }
        return true;
    },

    async init() {
        if (!this.checkSupport()) return;

        try {
            // Verificar si el usuario ya dio permiso
            if (Notification.permission === 'granted') {
                // Si la sesion cambio, igual intentamos re-enviar la suscripcion en background
                // para mantener la DB sincronizada (opcional)
                console.log('Permiso de notificaciones push ya concedido.');
            } else {
                this.crearBotonSuscripcionUI();
            }
        } catch (error) {
            console.error('Error inicializando push notifications:', error);
        }
    },

    crearBotonSuscripcionUI() {
        // Obtenemos el contenedor del boton en la UI superior
        const container = document.querySelector('.header-actions');
        if (!container) return;

        const btn = document.createElement('button');
        btn.id = 'push-toggle-btn';
        btn.className = 'icon-btn';
        btn.title = 'Activar Notificaciones';
        btn.innerHTML = '<i class="far fa-bell" style="color:#d32f2f;"></i>'; // Rojo indicando apagado

        btn.onclick = () => this.solicitarPermisoYSuscribir();

        // Insertar al lado del dark mode o el dropdown
        container.insertBefore(btn, container.firstChild);
    },

    async solicitarPermisoYSuscribir() {
        try {
            const permiso = await Notification.requestPermission();

            if (permiso !== 'granted') {
                showToast && showToast('Permiso de notificaciones denegado', 'error');
                return;
            }

            showToast && showToast('Configurando notificaciones...', 'info');

            // 1. Obtener Public Key del servidor
            const responseKey = await fetch('/api/notificaciones/public-key');
            if (!responseKey.ok) throw new Error('No se pudo obtener la llave publica');

            const resData = await responseKey.json();
            if (!resData.success) throw new Error(resData.error);

            const publicVapidKey = resData.data.publicKey;

            // 2. Registrar Service Worker
            const register = await navigator.serviceWorker.register('/sw.js');
            console.log('Service Worker registrado:', register);

            // 3. Suscribirse
            const subscription = await register.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: this.urlBase64ToUint8Array(publicVapidKey)
            });

            // 4. Enviar Suscripcion al Backend
            const responseSub = await fetch('/api/notificaciones/suscribir', {
                method: 'POST',
                body: JSON.stringify(subscription),
                headers: { 'content-type': 'application/json' }
            });

            const resultSub = await responseSub.json();

            if (responseSub.ok && resultSub.success) {
                showToast && showToast('Notificaciones activadas con exito', 'success');
                // Quitar boton porque ya esta activado
                const btn = document.getElementById('push-toggle-btn');
                if (btn) btn.remove();
            } else {
                throw new Error(resultSub.error || 'Error al guardar la suscripcion en el servidor');
            }

        } catch (error) {
            console.error('Error general suscribiendo:', error);
            showToast && showToast('Fallo al activar notificaciones', 'error');
        }
    },

    urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// RECEPTOR EN TIEMPO REAL
// El Service Worker llama postMessage() después de mostrar la notificación OS.
// Aquí actualizamos la UI (toast + badge) sin recargar la página.
// ─────────────────────────────────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (event) {
        if (!event.data || event.data.type !== 'PUSH_RECEIVED') return;

        const data = event.data.data || {};

        // 1. Toast en pantalla
        if (typeof showToast === 'function') {
            showToast(data.body || data.title || 'Nueva notificación', 'info');
        }

        // 2. Badge numérico en el ícono de campana del header
        PushManagerApp._incrementarBadge();
    });
}

// Manejo del badge de notificaciones no leídas
Object.assign(PushManagerApp, {
    _badgeCount: 0,

    _incrementarBadge() {
        this._badgeCount++;
        this._renderBadge();
    },

    _renderBadge() {
        // Busca el botón de campana existente en el header
        let bell = document.getElementById('push-bell-btn');
        if (!bell) {
            // Crear ícono de campana permanente si no existe
            const container = document.querySelector('.header-actions');
            if (!container) return;
            bell = document.createElement('button');
            bell.id = 'push-bell-btn';
            bell.className = 'icon-btn';
            bell.title = 'Notificaciones';
            bell.style.position = 'relative';
            bell.innerHTML = '<i class="fas fa-bell"></i>';
            bell.onclick = () => this._limpiarBadge();
            container.insertBefore(bell, container.firstChild);
        }

        // Eliminar badge anterior
        const old = bell.querySelector('.push-badge');
        if (old) old.remove();

        if (this._badgeCount > 0) {
            const badge = document.createElement('span');
            badge.className = 'push-badge';
            badge.textContent = this._badgeCount > 99 ? '99+' : this._badgeCount;
            badge.style.cssText = [
                'position:absolute', 'top:-4px', 'right:-4px',
                'background:#d32f2f', 'color:#fff', 'border-radius:999px',
                'font-size:10px', 'font-weight:700', 'min-width:16px',
                'height:16px', 'display:flex', 'align-items:center',
                'justify-content:center', 'padding:0 3px', 'pointer-events:none'
            ].join(';');
            bell.appendChild(badge);
        }
    },

    _limpiarBadge() {
        this._badgeCount = 0;
        const badge = document.querySelector('#push-bell-btn .push-badge');
        if (badge) badge.remove();
    }
});

// Autoiniciar
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { if (!window.APP_DEPLOYMENT?.mapsOnly) PushManagerApp.init(); });
} else {
    if (!window.APP_DEPLOYMENT?.mapsOnly) PushManagerApp.init();
}
