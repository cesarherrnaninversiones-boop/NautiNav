import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, serverTimestamp, query, where, doc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = { apiKey: "AIzaSyA9qyyj4R-Im45irySFM7PBgyeDzoypPIE", authDomain: "nautinav-9291f.firebaseapp.com", projectId: "nautinav-9291f", storageBucket: "nautinav-9291f.appspot.com", messagingSenderId: "319744493794", appId: "1:319744493794:web:e9e00754772bd8a5d6f6bb", measurementId: "G-XNQJHE96N7" };
const OPENWEATHER_API_KEY = "65bed6a169b3b6bd1296d0d1190488da";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const userId = 'user_' + Math.random().toString(36).substr(2, 9);

// --- REFERENCIAS AL DOM ---
const reportModal = document.getElementById('report-modal');
const routeModal = document.getElementById('route-modal');
const infoWidget = document.getElementById('info-widget');
const coordsInfo = document.getElementById('coords-info');
const windInfo = document.getElementById('wind-info');
const tempInfo = document.getElementById('temp-info');
const pressureInfo = document.getElementById('pressure-info');
const clearRouteFabWrapper = document.getElementById('clear-route-fab-wrapper');
const routeInfoPanel = document.getElementById('route-info-panel');
const routeSummary = document.getElementById('route-summary');
const weatherLayersPanel = document.getElementById('weather-layers-panel');

// --- VARIABLES GLOBALES ---
let map = null, boatMarker = null, locationCircle = null;
let currentUserPosition = null, reportMarkers = {};
let routeLine = null;
let otherUserMarkers = {};
let aisMarkers = {};
let windLayer = null;
let activeWeatherTileLayer = null;
let cityTempLayer = L.layerGroup();
let fetchTimeout = null;

// --- ICONOS ---
const boatIconSvg = `<svg class="boat-icon-svg" viewBox="0 0 512 512"><path fill="#0052FF" d="M256 512c141.4 0 256-93.1 256-208S397.4 96 256 96 0 189.1 0 304s114.6 208 256 208zM128 288c0-17.7 14.3-32 32-32s32 14.3 32 32-14.3 32-32 32-32-14.3-32-32zm192 0c0-17.7 14.3-32 32-32s32 14.3 32 32-14.3 32-32 32-32-14.3-32-32zM256 0c-20.6 0-38.4 12.5-45.3 30.1l-1.3 3.4L138.7 240H373.3L299.9 33.5 298.6 30.1C291.6 12.5 273.8 0 256 0z"/></svg>`;
const otherUserIconSvg = `<svg class="other-user-icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#555" stroke="white" stroke-width="2"/></svg>`;
const aisBoatIconSvg = `<svg class="ais-boat-icon-svg" viewBox="0 0 24 24" fill="#F97316"><path d="M21.4,12.9l-5.7-9.2C15.4,3.1,14.7,2.8,14,2.8H5C4.4,2.8,4,3.2,4,3.8v11.5C4,15.6,4.4,16,5,16h9c0.7,0,1.4-0.3,1.7-0.9 l5.7-9.2C21.6,12.5,21.6,12.1,21.4,12.9z"/></svg>`;
        
async function updateWeatherData(lat, lon) {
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
async function createReport(type) {
    if (!currentUserPosition) return;
    try { await addDoc(collection(db, "reports"), { type: type, location: { latitude: currentUserPosition.latitude, longitude: currentUserPosition.longitude }, createdAt: serverTimestamp(), creatorId: userId }); }
    catch (e) { console.error("Error al añadir el reporte: ", e); }
}
async function deleteReport(reportId) {
    try { await deleteDoc(doc(db, 'reports', reportId)); map.closePopup(); }
    catch (error) { console.error("Error al eliminar el reporte:", error); }
}
function listenForReports() {
    const REPORT_LIFESPAN_MS = 3 * 60 * 60 * 1000;
    const expirationDate = new Date(Date.now() - REPORT_LIFESPAN_MS);
    const q = query(collection(db, "reports"), where("createdAt", ">", expirationDate));
    onSnapshot(q, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            const report = change.doc.data();
            const reportId = change.doc.id;
            if (change.type === "added" && report.createdAt) {
                if (reportMarkers[reportId]) return;
                const iconHtml = document.querySelector(`.report-category-btn[data-type="${report.type}"] svg`).outerHTML;
                const reportIcon = L.divIcon({ html: iconHtml, className: 'report-icon', iconSize: [40, 40], iconAnchor: [20, 40] });
                const popupContent = `<div class="report-popup-content"><h4>Reporte: ${report.type.charAt(0).toUpperCase() + report.type.slice(1)}</h4><button class="delete-report-btn" data-report-id="${reportId}">Ya no está aquí</button></div>`;
                const marker = L.marker([report.location.latitude, report.location.longitude], { icon: reportIcon }).addTo(map).bindPopup(popupContent);
                reportMarkers[reportId] = marker;
            }
            if (change.type === "removed" && reportMarkers[reportId]) { map.removeLayer(reportMarkers[reportId]); delete reportMarkers[reportId]; }
        });
    });
}
function listenForOtherUsers() {
    const USER_TIMEOUT_MS = 2 * 60 * 1000;
    const q = query(collection(db, "user_locations"));
    onSnapshot(q, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            const otherUserId = change.doc.id;
            if (otherUserId === userId) return;
            const userData = change.doc.data();
            const marker = otherUserMarkers[otherUserId];
            if (!userData.timestamp || typeof userData.timestamp.toDate !== 'function') return;
            const isExpired = (Date.now() - userData.timestamp.toDate().getTime()) > USER_TIMEOUT_MS;
            if (change.type === "removed" || isExpired) {
                if (marker) { map.removeLayer(marker); delete otherUserMarkers[otherUserId]; }
                return;
            }
            if (change.type === "added" || change.type === "modified") {
                const newLatLng = [userData.location.latitude, userData.location.longitude];
                if (marker) marker.setLatLng(newLatLng);
                else {
                    const icon = L.divIcon({ html: otherUserIconSvg, className: '', iconSize: [24, 24], iconAnchor: [12, 12] });
                    otherUserMarkers[otherUserId] = L.marker(newLatLng, { icon: icon, zIndexOffset: -100 }).addTo(map);
                }
            }
        });
    }, (error) => { console.error("Error en listenForOtherUsers:", error); });
}

function initializeAISLayer() {
    const simulatedAisData = [
        { mmsi: 228003700, name: 'Cargo King', lat: -33.0, lon: -71.7, speed: 12, heading: 45 },
        { mmsi: 227048000, name: 'Ocean Voyager', lat: -33.2, lon: -71.6, speed: 15, heading: 210 },
        { mmsi: 311000634, name: 'Sea Serpent', lat: -32.9, lon: -71.5, speed: 10, heading: 320 }
    ];
    simulatedAisData.forEach(boat => {
        const icon = L.divIcon({ html: `<div style="transform: rotate(${boat.heading-45}deg);">${aisBoatIconSvg}</div>`, className: '', iconSize: [32, 32], iconAnchor: [16, 16] });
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
        const distanceKm = (speedKnots * 1.852) * (5 / 3600);
        const latRad = data.lat * Math.PI / 180;
        const newLat = data.lat + (distanceKm / 111.32) * Math.cos(headingRad);
        const newLon = data.lon + (distanceKm / (111.32 * Math.cos(latRad))) * Math.sin(headingRad);
        data.lat = newLat;
        data.lon = newLon;
        marker.setLatLng([newLat, newLon]);
    });
}

async function updateCityTemperatures() {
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


document.addEventListener('DOMContentLoaded', () => {
    const messageContainer = document.getElementById('message-container');
    const plotRouteBtn = document.getElementById('plot-route-btn');
    const latInput = document.getElementById('lat-input');
    const lonInput = document.getElementById('lon-input');
    const coordError = document.getElementById('coord-error');

    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
         messageContainer.innerHTML = `<p id="message">Conexión no segura</p><p id="message-details">Intenta acceder desde http://localhost:8080</p>`;
        return;
     }
    if (!navigator.geolocation) {
        messageContainer.innerHTML = `<p id="message">Geolocalización no soportada</p>`;
        return;
    };
    
    messageContainer.innerHTML = `<p id="message">Solicitando permisos de ubicación...</p>`;
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    
    document.getElementById('report-fab').addEventListener('click', () => reportModal.classList.add('show'));
    document.getElementById('plan-route-fab').addEventListener('click', () => routeModal.classList.add('show'));
    
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
        btn.addEventListener('click', (e) => e.target.closest('.modal').classList.remove('show'));
    });
    document.querySelectorAll('.report-category-btn').forEach(button => {
        button.addEventListener('click', () => { createReport(button.dataset.type); reportModal.classList.remove('show'); });
    });
    
    document.getElementById('clear-route-fab').addEventListener('click', () => {
        if (routeLine) {
            map.removeLayer(routeLine);
            routeLine = null;
            clearRouteFabWrapper.style.display = 'none';
            routeInfoPanel.classList.remove('show');
        }
    });

    document.querySelectorAll('.weather-layer-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const button = e.currentTarget;
            const layerType = button.dataset.layer;
            const isActive = button.classList.contains('active');

            if(activeWeatherTileLayer) map.removeLayer(activeWeatherTileLayer);
            if(windLayer && map.hasLayer(windLayer)) map.removeLayer(windLayer);
            if(map.hasLayer(cityTempLayer)) {
                cityTempLayer.clearLayers();
                map.removeLayer(cityTempLayer);
            }
            document.querySelectorAll('.weather-layer-btn').forEach(b => b.classList.remove('active'));

            if (isActive) {
                activeWeatherTileLayer = null;
                return;
            }

            button.classList.add('active');

            if (layerType === 'wind') {
                if (windLayer && !map.hasLayer(windLayer)) map.addLayer(windLayer);
            } else if (layerType === 'temp') {
                activeWeatherTileLayer = L.tileLayer(`https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${OPENWEATHER_API_KEY}`, { opacity: 0.7 });
                map.addLayer(activeWeatherTileLayer);
                map.addLayer(cityTempLayer);
                updateCityTemperatures();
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

        const latlngs = [ [currentUserPosition.latitude, currentUserPosition.longitude], destination ];
        routeLine = L.polyline(latlngs, { color: '#c53929', weight: 5, opacity: 0.8 }).addTo(map);
        map.fitBounds(routeLine.getBounds().pad(0.1));

        const distanceMeters = map.distance(latlngs[0], latlngs[1]);
        const distanceKm = (distanceMeters / 1000).toFixed(2);
        const AVG_SPEED_KMPH = 28;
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
    
    function handleSuccess(initialPosition) {
        messageContainer.style.opacity = '0';
        setTimeout(() => { messageContainer.style.display = 'none'; }, 500);
        
        document.querySelectorAll('.fab-wrapper').forEach(w => w.style.display = 'flex');
        weatherLayersPanel.style.display = 'block';

        const { latitude, longitude, accuracy } = initialPosition.coords;
        currentUserPosition = { latitude, longitude };
        
        map = L.map('map', { 
            zoomControl: false 
        }).setView([latitude, longitude], 5);
        
        L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 19
        }).addTo(map);

        L.control.zoom({ position: 'bottomright' }).addTo(map);
        
        const boatIcon = L.divIcon({ html: boatIconSvg, className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
        boatMarker = L.marker([latitude, longitude], { icon: boatIcon }).addTo(map);
        locationCircle = L.circle([latitude, longitude], { radius: accuracy, color: '#0052FF', fillColor: '#0052FF', fillOpacity: 0.15, weight: 2 }).addTo(map);

        navigator.geolocation.watchPosition(updatePosition, handleError, { enableHighAccuracy: true });
        listenForReports();
        listenForOtherUsers();
        updateWeatherData(latitude, longitude);
        initializeAISLayer();
        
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
                document.querySelector('.weather-layer-btn[data-layer="wind"]').click();
            }).catch(err => console.error("Error fetching wind data:", err));

        map.on('popupopen', function (e) {
            const btn = e.popup.getElement().querySelector('.delete-report-btn');
            if (btn) {
                btn.addEventListener('click', function () {
                    const reportId = this.getAttribute('data-report-id');
                    deleteReport(reportId);
                });
            }
        });

        map.on('moveend', updateCityTemperatures);
        map.on('zoomend', updateCityTemperatures);
    }
    
    async function updatePosition(position) {
        const { latitude, longitude, heading, accuracy } = position.coords;
        currentUserPosition = { latitude, longitude };
        coordsInfo.textContent = `Coords: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
        const newLatLng = new L.LatLng(latitude, longitude);
        if (boatMarker) boatMarker.setLatLng(newLatLng);
        if (locationCircle) { locationCircle.setLatLng(newLatLng); locationCircle.setRadius(accuracy); }
        if (!routeLine && map.getBounds().contains(boatMarker.getLatLng())) map.panTo(newLatLng);
        if (boatMarker?._icon) {
             const iconElement = boatMarker._icon.querySelector('.boat-icon-svg');
             if (heading !== null && iconElement) iconElement.style.transform = `rotate(${heading}deg)`;
        }
        updateWeatherData(latitude, longitude);
        try {
            const userLocationRef = doc(db, 'user_locations', userId);
            await setDoc(userLocationRef, { location: { latitude, longitude }, timestamp: serverTimestamp() });
        } catch (error) { console.error("Error al actualizar la ubicación en Firebase:", error); }
    }
    function handleError(error) {
         messageContainer.innerHTML = `<p id="message">Error de Ubicación</p><p id="message-details">${error.message}</p>`;
    }
});

