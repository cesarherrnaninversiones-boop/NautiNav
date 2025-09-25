// Archivo Principal
// Orquesta la inicialización de todos los módulos de la aplicación.

import { initMap, updateUserPositionOnMap } from './map.js';
import { initUI, getRouteLine } from './ui.js';
import { initFirebase, createReport, updateUserPositionInFirebase } from './firebase.js';
import { initWeather, updateMainWeatherData } from './weather.js';
import { initAIS } from './ais.js';

document.addEventListener('DOMContentLoaded', () => {
    const messageContainer = document.getElementById('message-container');
    const fabWrappers = document.querySelectorAll('.fab-wrapper');

    function showMessage(text, details = "") {
        const messageText = document.getElementById('message');
        const messageDetails = document.getElementById('message-details');
        messageText.textContent = text;
        messageDetails.textContent = details;
        messageContainer.style.display = 'flex';
    }

    if (!navigator.geolocation) {
        return showMessage("Geolocalización no soportada por este navegador.");
    }
    
    showMessage("Solicitando permisos de ubicación...");

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, { 
        enableHighAccuracy: true, 
        timeout: 15000, 
        maximumAge: 0 
    });

    function handleSuccess(initialPosition) {
        messageContainer.style.opacity = '0';
        setTimeout(() => { messageContainer.style.display = 'none'; }, 500);
        fabWrappers.forEach(w => w.style.display = 'flex');

        const userId = 'user_' + Math.random().toString(36).substr(2, 9);
        let currentUserPosition = initialPosition;

        // 1. Inicializar el mapa y obtener la instancia
        const map = initMap(initialPosition);

        // 2. Inicializar los otros módulos, pasándoles el mapa y la posición
        initUI(map, () => currentUserPosition, (type, pos) => createReport(type, pos));
        initFirebase(map, userId);
        initWeather(map);
        initAIS(map);

        // 3. Empezar a seguir la posición del usuario
        navigator.geolocation.watchPosition((newPosition) => {
            currentUserPosition = newPosition;
            const routeLine = getRouteLine(); // Obtener estado de la ruta desde ui.js
            updateUserPositionOnMap(newPosition, map, routeLine);
            updateUserPositionInFirebase(userId, newPosition);
            updateMainWeatherData(newPosition.coords.latitude, newPosition.coords.longitude);
            document.getElementById('coords-info').textContent = `Coords: ${newPosition.coords.latitude.toFixed(4)}, ${newPosition.coords.longitude.toFixed(4)}`;
        }, handleError, { enableHighAccuracy: true });
        
        // Carga inicial de datos
        updateMainWeatherData(initialPosition.coords.latitude, initialPosition.coords.longitude);
        document.getElementById('coords-info').textContent = `Coords: ${initialPosition.coords.latitude.toFixed(4)}, ${initialPosition.coords.longitude.toFixed(4)}`;
    }

    function handleError(error) {
         showMessage("Error de Ubicación", error.message);
    }
});

