if (window.APP_DEPLOYMENT?.mapsOnly) {
    document.title = 'AgroParamo · Mapas';
    const title = document.querySelector('.login-header h1');
    const description = document.querySelector('.login-header p');
    if (title) title.textContent = 'AgroParamo';
    if (description) description.textContent = 'Mapas de Lotes';
}
