// Lógica de Firebase
// Maneja la conexión con la base de datos para reportes y usuarios en tiempo real.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, serverTimestamp, query, where, doc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from './config.js';

let db;
const reportMarkers = {};
const otherUserMarkers = {};
const otherUserIconSvg = `<svg class="other-user-icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#555" stroke="white" stroke-width="2"/></svg>`;

export function initFirebase(map, userId) {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    listenForReports(map);
    listenForOtherUsers(map, userId);
}

export async function createReport(type, currentUserPosition) {
    if (!currentUserPosition) return;
    try {
        await addDoc(collection(db, "reports"), { 
            type: type, 
            location: { 
                latitude: currentUserPosition.latitude, 
                longitude: currentUserPosition.longitude 
            }, 
            createdAt: serverTimestamp()
        });
    } catch (e) { console.error("Error al añadir el reporte: ", e); }
}

async function deleteReport(reportId, map) {
    try {
        await deleteDoc(doc(db, 'reports', reportId));
        map.closePopup();
    } catch (error) {
        console.error("Error al eliminar el reporte:", error);
    }
}

function listenForReports(map) {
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
            if (change.type === "removed" && reportMarkers[reportId]) {
                map.removeLayer(reportMarkers[reportId]);
                delete reportMarkers[reportId];
            }
        });
    });

    map.on('popupopen', function (e) {
        const btn = e.popup.getElement().querySelector('.delete-report-btn');
        if (btn) {
            btn.addEventListener('click', function () {
                const reportId = this.getAttribute('data-report-id');
                deleteReport(reportId, map);
            });
        }
    });
}

function listenForOtherUsers(map, userId) {
    const USER_TIMEOUT_MS = 2 * 60 * 1000;
    const q = query(collection(db, "user_locations"));
    onSnapshot(q, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            const otherUserId = change.doc.id;
            if (otherUserId === userId) return;
            const userData = change.doc.data();
            const marker = otherUserMarkers[otherUserId];
            // CORRECCIÓN: Chequeo de timestamp más robusto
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

export async function updateUserPositionInFirebase(userId, position) {
    try {
        const userLocationRef = doc(db, 'user_locations', userId);
        await setDoc(userLocationRef, {
            location: {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
            },
            timestamp: serverTimestamp()
        });
    } catch (error) {
        console.error("Error al actualizar la ubicación en Firebase:", error);
    }
}

