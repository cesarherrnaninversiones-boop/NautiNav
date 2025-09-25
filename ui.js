// Lógica de la Interfaz de Usuario
// Maneja todos los botones, modales y elementos visuales.

let routeLine = null;

export function initUI(map, getCurrentUserPosition, createReportCallback) {
    const reportModal = document.getElementById('report-modal');
    const routeModal = document.getElementById('route-modal');
    const plotRouteBtn = document.getElementById('plot-route-btn');
    const latInput = document.getElementById('lat-input');
    const lonInput = document.getElementById('lon-input');
    const coordError = document.getElementById('coord-error');
    const clearRouteFabWrapper = document.getElementById('clear-route-fab-wrapper');
    const routeInfoPanel = document.getElementById('route-info-panel');
    const routeSummary = document.getElementById('route-summary');

    // Eventos para abrir modales
    document.getElementById('report-fab').addEventListener('click', () => reportModal.classList.add('show'));
    document.getElementById('plan-route-fab').addEventListener('click', () => routeModal.classList.add('show'));

    // Eventos para cerrar modales
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
        btn.addEventListener('click', (e) => e.target.closest('.modal').classList.remove('show'));
    });

    // Evento para los botones de categoría de reporte
    document.querySelectorAll('.report-category-btn').forEach(button => {
        button.addEventListener('click', () => {
            const currentUserPosition = getCurrentUserPosition();
            createReportCallback(button.dataset.type, currentUserPosition);
            reportModal.classList.remove('show');
        });
    });

    // Evento para limpiar la ruta
    document.getElementById('clear-route-fab').addEventListener('click', () => {
        if (routeLine) {
            map.removeLayer(routeLine);
            routeLine = null;
            clearRouteFabWrapper.style.display = 'none';
            routeInfoPanel.classList.remove('show');
        }
    });

    // Evento para trazar la ruta
    plotRouteBtn.addEventListener('click', () => {
        const lat = parseFloat(latInput.value);
        const lon = parseFloat(lonInput.value);
        if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            coordError.style.display = 'block';
            return;
        }
        coordError.style.display = 'none';
        
        const destination = L.latLng(lat, lon);
        if (routeLine) map.removeLayer(routeLine);

        const currentUserPosition = getCurrentUserPosition();
        const latlngs = [ [currentUserPosition.coords.latitude, currentUserPosition.coords.longitude], destination ];
        routeLine = L.polyline(latlngs, { color: '#c53929', weight: 5, opacity: 0.8 }).addTo(map);
        map.fitBounds(routeLine.getBounds().pad(0.1));

        const distanceMeters = map.distance(latlngs[0], latlngs[1]);
        const distanceKm = (distanceMeters / 1000).toFixed(2);
        const AVG_SPEED_KMPH = 28; // ~15 nudos
        const timeHours = distanceMeters / (AVG_SPEED_KMPH * 1000);
        const hours = Math.floor(timeHours);
        const minutes = Math.round((timeHours - hours) * 60);
        const time = (hours > 0 ? `${hours} h ` : '') + `${minutes} min`;
        
        routeSummary.innerHTML = `<strong>Distancia:</strong> ${distanceKm} km <br> <strong>Tiempo Estimado:</strong> ${time}`;
        routeInfoPanel.classList.add('show');
        
        clearRouteFabWrapper.style.display = 'flex';
        routeModal.classList.remove('show');
        latInput.value = '';
        lonInput.value = '';
    });
}

// Función para que otros módulos puedan saber si hay una ruta activa
export function getRouteLine() {
    return routeLine;
}

    