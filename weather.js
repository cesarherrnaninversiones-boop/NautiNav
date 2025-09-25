// Lógica del Clima
// Maneja la obtención de datos del clima, las capas de OpenWeatherMap y la animación de viento.

import { OPENWEATHER_API_KEY } from './config.js';

let windLayer = null;
let activeWeatherTileLayer = null;
let cityTempLayer = L.layerGroup();
let fetchTimeout = null;

export function initWeather(map) {
    const weatherLayersPanel = document.getElementById('weather-layers-panel');
    weatherLayersPanel.style.display = 'block';

    fetch('https://onaci.github.io/leaflet-velocity/wind-global.json')
        .then(response => response.json())
        .then(data => {
            windLayer = L.velocityLayer({
                displayValues: true,
                displayOptions: { velocityType: 'Wind', position: 'bottomleft', emptyString: 'No wind data', angleConvention: 'bearing', speedUnit: 'k/h' },
                data: data,
                maxVelocity: 15,
                colorScale: ["#000033", "#0000ff", "#00ffff", "#00ff00", "#ffff00", "#ff0000"]
            });
            // Activar por defecto la capa de viento al cargar
            document.querySelector('.weather-layer-btn[data-layer="wind"]').click();
        }).catch(err => console.error("Error fetching wind data:", err));

    document.querySelectorAll('.weather-layer-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const button = e.currentTarget;
            const layerType = button.dataset.layer;
            const isActive = button.classList.contains('active');

            // Limpiar todas las capas activas antes de poner una nueva
            if(activeWeatherTileLayer) map.removeLayer(activeWeatherTileLayer);
            if(windLayer && map.hasLayer(windLayer)) map.removeLayer(windLayer);
            if(map.hasLayer(cityTempLayer)) {
                cityTempLayer.clearLayers();
                map.removeLayer(cityTempLayer);
            }
            document.querySelectorAll('.weather-layer-btn').forEach(b => b.classList.remove('active'));

            if (isActive) { // Si el botón ya estaba activo, lo desactivamos y salimos
                activeWeatherTileLayer = null;
                return;
            }

            button.classList.add('active'); // Activamos el botón presionado

            if (layerType === 'wind') {
                if (windLayer && !map.hasLayer(windLayer)) map.addLayer(windLayer);
            } else if (layerType === 'temp') {
                // Combina el mapa de calor y los marcadores de texto
                activeWeatherTileLayer = L.tileLayer(`https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`, { opacity: 0.7 });
                map.addLayer(activeWeatherTileLayer);
                map.addLayer(cityTempLayer);
                updateCityTemperatures(map);
            } else {
                let layerCode = '';
                switch(layerType) {
                    case 'rain': layerCode = 'precipitation_new'; break;
                    case 'clouds': layerCode = 'clouds_new'; break;
                }
                if(layerCode) {
                    activeWeatherTileLayer = L.tileLayer(`https://tile.openweathermap.org/map/${layerCode}/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`, { opacity: 0.7 });
                    map.addLayer(activeWeatherTileLayer);
                }
            }
        });
    });

    map.on('moveend', () => updateCityTemperatures(map));
    map.on('zoomend', () => updateCityTemperatures(map));
}

export async function updateMainWeatherData(lat, lon) {
    const infoWidget = document.getElementById('info-widget');
    const windInfo = document.getElementById('wind-info');
    const tempInfo = document.getElementById('temp-info');
    const pressureInfo = document.getElementById('pressure-info');
    
    if (!OPENWEATHER_API_KEY) return;
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=metric&lang=es`;
    try {
        const response = await fetch(url);
        const data = await response.json();
        if (data.cod === 200) {
            const windSpeedKmh = (data.wind.speed * 3.6).toFixed(1);
            windInfo.textContent = `Viento: ${windSpeedKmh} km/h (${data.wind.deg}°)`;
            tempInfo.textContent = `Temp: ${data.main.temp.toFixed(1)}°C`;
            pressureInfo.textContent = `Presión: ${data.main.pressure} hPa`;
            infoWidget.style.display = 'block';
        }
    } catch (error) { console.error("No se pudo obtener el clima:", error); }
}

async function updateCityTemperatures(map) {
    if (!map.hasLayer(cityTempLayer)) return;
    
    const bounds = map.getBounds();
    const zoom = map.getZoom();

    if (zoom < 7) {
        cityTempLayer.clearLayers();
        return;
    }
    
    clearTimeout(fetchTimeout);
    fetchTimeout = setTimeout(async () => {
        const bbox = `${bounds.getWest()},${bounds.getSouth()},${bounds.getEast()},${bounds.getNorth()}`;
        const url = `https://api.openweathermap.org/data/2.5/box/city?bbox=${bbox}&appid=${OPENWEATHER_API_KEY}&units=metric`;

        try {
            const response = await fetch(url);
            const data = await response.json();
            cityTempLayer.clearLayers();
            if (data.list) {
                data.list.forEach(city => {
                    if (city && city.main && typeof city.main.temp !== 'undefined') {
                        const tempIcon = L.divIcon({
                            className: 'city-temp-marker',
                            html: `${city.name} <strong>${Math.round(city.main.temp)}°</strong>`
                        });
                        L.marker([city.coord.Lat, city.coord.Lon], { icon: tempIcon }).addTo(cityTempLayer);
                    }
                });
            }
        } catch (error) {
            console.error("Error fetching city temperatures:", error);
        }
    }, 500);
}

