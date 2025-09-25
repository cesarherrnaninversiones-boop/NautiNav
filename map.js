// Lógica del Mapa
// Se encarga de crear el mapa, las capas base y el marcador del usuario.

// --- ICONOS ---
const boatIconSvg = `<svg class="boat-icon-svg" viewBox="0 0 512 512"><path fill="#0052FF" d="M256 512c141.4 0 256-93.1 256-208S397.4 96 256 96 0 189.1 0 304s114.6 208 256 208zM128 288c0-17.7 14.3-32 32-32s32 14.3 32 32-14.3 32-32 32-32-14.3-32-32zm192 0c0-17.7 14.3-32 32-32s32 14.3 32 32-14.3 32-32 32-32-14.3-32-32zM256 0c-20.6 0-38.4 12.5-45.3 30.1l-1.3 3.4L138.7 240H373.3L299.9 33.5 298.6 30.1C291.6 12.5 273.8 0 256 0z"/></svg>`;
let boatMarker = null;
let locationCircle = null;

export function initMap(initialPosition) {
    const { latitude, longitude, accuracy } = initialPosition.coords;

    const baseMap = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19
    });

    const map = L.map('map', { 
        layers: [baseMap], // Cargar el mapa oscuro por defecto
        zoomControl: false 
    }).setView([latitude, longitude], 5);
    
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const boatIcon = L.divIcon({ html: boatIconSvg, className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
    boatMarker = L.marker([latitude, longitude], { icon: boatIcon, zIndexOffset: 1000 }).addTo(map);
    locationCircle = L.circle([latitude, longitude], { radius: accuracy, color: '#0052FF', fillColor: '#0052FF', fillOpacity: 0.15, weight: 2 }).addTo(map);
    
    return map;
}

export function updateUserPositionOnMap(position, map, routeLine) {
    const { latitude, longitude, heading, accuracy } = position.coords;
    const newLatLng = new L.LatLng(latitude, longitude);

    if (boatMarker) boatMarker.setLatLng(newLatLng);
    if (locationCircle) {
        locationCircle.setLatLng(newLatLng);
        locationCircle.setRadius(accuracy);
    }
    
    // Solo centrar el mapa si no hay una ruta activa
    if (!routeLine && map.getBounds().contains(boatMarker.getLatLng())) {
        map.panTo(newLatLng);
    }
    
    if (boatMarker?._icon) {
         const iconElement = boatMarker._icon.querySelector('.boat-icon-svg');
         if (heading !== null && iconElement) {
             iconElement.style.transform = `rotate(${heading}deg)`;
         }
    }
}

