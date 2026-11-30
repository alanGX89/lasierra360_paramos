// A deployment profile restricts access independently of user roles.
const profile = process.env.APP_PROFILE || 'full';
if (!['full', 'mapas'].includes(profile)) {
    throw new Error('APP_PROFILE debe ser full o mapas');
}
module.exports = {
    mapsOnly: profile === 'mapas',
    profile,
    appName: profile === 'mapas' ? 'AgroParamo' : 'LaSierra360',
};
