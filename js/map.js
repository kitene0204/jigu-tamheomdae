// 가까이 보는 위성 지도 (Leaflet)

import { formatPos } from './geo.js';

let map;
let marker;

export function openMap(lat, lon) {
  const dialog = document.getElementById('mapbox');
  if (!window.L) {
    alert('지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
    return;
  }
  dialog.showModal();
  if (!map) {
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 17, attribution: '위성사진 © Esri, Maxar, Earthstar Geographics' },
    );
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap 기여자',
    });
    map = L.map('leaflet', { layers: [satellite], worldCopyJump: true });
    L.control.layers({ '위성 사진': satellite, '지도(나라·도시 이름)': street }, null, { collapsed: false }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    document.getElementById('map-close').addEventListener('click', () => dialog.close());
  }
  map.invalidateSize();
  map.setView([lat, lon], 5);
  marker?.remove();
  marker = L.circleMarker([lat, lon], { radius: 10, className: 'here' }).addTo(map).bindTooltip(formatPos(lat, lon), { permanent: true });
}
