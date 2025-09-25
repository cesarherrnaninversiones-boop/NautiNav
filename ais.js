// Lógica de AIS
// Maneja la capa simulada de tráfico de barcos AIS.

const aisMarkers = {};
const aisBoatIconSvg = `<svg class="ais-boat-icon-svg" viewBox="0 0 24 24" fill="#F97316"><path d="M21.4,12.9l-5.7-9.2C15.4,3.1,14.7,2.8,14,2.8H5C4.4,2.8,4,3.2,4,3.8v11.5C4,15.6,4.4,16,5,16h9c0.7,0,1.4-0.3,1.7-0.9 l5.7-9.2C21.6,12.5,21.6,12.1,21.4,12.9z"/></svg>`;

export function initAIS(map) {
    const simulatedAisData = [
        { mmsi: 228003700, name: 'Cargo King', lat: -33.0, lon: -71.7, speed: 12, heading: 45 },
        { mmsi: 227048000, name: 'Ocean Voyager', lat: -33.2, lon: -71.6, speed: 15, heading: 210 },
        { mmsi: 311000634, name: 'Sea Serpent', lat: -32.9, lon: -71.5, speed: 10, heading: 320 }
    ];

    simulatedAisData.forEach(boat => {
        const icon = L.divIcon({ 
            html: `<div style="transform: rotate(${boat.heading-45}deg);">${aisBoatIconSvg}</div>`,
            className: '', 
            iconSize: [32, 32], 
            iconAnchor: [16, 16] 
        });
        const popupContent = `<div class="ais-popup-content"><h4>${boat.name}</h4><p>MMSI: ${boat.mmsi}</p><p>Velocidad: ${boat.speed} nudos</p></div>`;
        const marker = L.marker([boat.lat, boat.lon], { icon: icon }).addTo(map).bindPopup(popupContent);
        aisMarkers[boat.mmsi] = { marker: marker, data: boat };
    });

    setInterval(updateAISPositions, 5000);
}

function updateAISPositions() {
    Object.values(aisMarkers).forEach(item => {
        const { marker, data } = item;
        const speedKnots = data.speed;
        const headingRad = data.heading * Math.PI / 180;
        const distanceKm = (speedKnots * 1.852) * (5 / 3600); // Distancia en 5 segundos
        const latRad = data.lat * Math.PI / 180;
        
        const newLat = data.lat + (distanceKm / 111.32) * Math.cos(headingRad);
        const newLon = data.lon + (distanceKm / (111.32 * Math.cos(latRad))) * Math.sin(headingRad);
        
        data.lat = newLat;
        data.lon = newLon;

        marker.setLatLng([newLat, newLon]);
    });
}

