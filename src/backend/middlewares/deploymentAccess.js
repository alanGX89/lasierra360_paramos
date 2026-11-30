const { mapsOnly } = require('../config/deployment');

function deploymentAccess(req, res, next) {
    if (!mapsOnly) return next();
    let pathname;
    try { pathname = require('path').posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/')).replace(/\/+$/, '') || '/'; }
    catch (_) { return res.status(400).json({ error: 'Ruta inválida' }); }
    const lower = pathname.toLowerCase();
    const within = prefix => lower === prefix || lower.startsWith(prefix + '/');
    const blocked = () => res.status(403).json({
        error: 'Este módulo no está habilitado en AgroParamo.', code: 'MODULE_DISABLED'
    });
    if (within('/public/uploads') || within('/erp/public/uploads')) return blocked();
    if (within('/api')) {
        if (within('/api/mapas') || within('/api/sentinel')) {
            if (!req.session?.userId) return res.status(401).json({ error: 'Inicie sesión.' });
            const permission = ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? 'mapas:ver' : 'mapas:editar';
            if (!require('../config/roles').tienePermiso(req.session.rol, permission)) {
                return res.status(403).json({ error: 'Sin permisos para esta operación de mapas.' });
            }
            return next();
        }
        if (['/api/session', '/api/health', '/api/logout', '/api/auth/login',
                '/api/auth/logout', '/api/auth/check', '/api/auth/me',
                '/api/auth/cambiar-password'].includes(lower)) return next();
        return blocked();
    }
    // Only the map shell and its partials may be opened as HTML.
    const frontend = lower.replace(/^\/erp\/frontend/, '/frontend');
    if (frontend.startsWith('/frontend/views/')) {
        if (!['/frontend/views/login.html', '/frontend/views/erp.html',
            '/frontend/views/erp/mapas/mapas.html',
            '/frontend/views/erp/mapas/mapas-editor.html'].includes(frontend)) return blocked();
    } else if (!['/', '/login', '/erp', '/deployment.js', '/sw.js', '/favicon.ico'].includes(lower) &&
        !['/frontend', '/erp/frontend', '/public', '/erp/public', '/mapas', '/rasters', '/tiles', '/static']
            .some(within)) return blocked();
    // Uploaded cartography is private, including direct file requests.
    if (['/mapas', '/rasters', '/tiles', '/static'].some(within)) {
        if (!req.session?.userId) return res.status(401).json({ error: 'Inicie sesión para acceder a los mapas.' });
        if (!require('../config/roles').tienePermiso(req.session.rol, 'mapas:ver')) {
            return res.status(403).json({ error: 'Sin permisos para consultar mapas.' });
        }
    }
    return next();
}
module.exports = deploymentAccess;
