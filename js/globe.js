// 3D 지구본

import { polygonsOf, wrapLon, formatPos } from './geo.js';
import { world } from './world.js';

const TEX = 'https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/';
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let globe;
let step = 30;
let highlight = { lat: null, lon: null };
let pins = [];
let regionLabels = [];

export function initGlobe(el, onPick) {
  globe = Globe({ animateIn: false })(el)
    .globeImageUrl(TEX + 'earth-blue-marble.jpg')
    .bumpImageUrl(TEX + 'earth-topology.png')
    .backgroundImageUrl(TEX + 'night-sky.png')
    .showAtmosphere(true)
    .atmosphereColor(css('--color-sea'))
    .pathPoints('pts')
    .pathPointLat((p) => p[0])
    .pathPointLng((p) => p[1])
    .pathPointAlt(0.004)
    .pathColor((d) => css(d.color))
    .pathStroke((d) => d.width)
    .pathTransitionDuration(0)
    .htmlLat('lat')
    .htmlLng('lon')
    .htmlAltitude(0.01)
    .htmlTransitionDuration(0)
    .htmlElement(makeLabel)
    .htmlElementVisibilityModifier((node, visible) => {
      node.style.opacity = visible ? 1 : 0;
    })
    .arcColor(() => css('--color-accent'))
    .arcStroke(0.5)
    .arcDashLength(0.4)
    .arcDashGap(0.15)
    .arcDashAnimateTime(1500);

  globe.controls().autoRotateSpeed = 0.5;
  globe.controls().minDistance = 115;
  globe.controls().maxDistance = 500;

  // 끌기(돌리기)와 누르기를 구별한다
  let down = null;
  el.addEventListener('pointerdown', (e) => {
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: Date.now() } : null;
  });
  el.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || Date.now() - down.t > 600) return;
    down = null;
    const r = el.getBoundingClientRect();
    const hit = globe.toGlobeCoords(e.clientX - r.left, e.clientY - r.top);
    if (hit) onPick(hit.lat, wrapLon(hit.lng));
  });

  new ResizeObserver(() => globe.width(el.clientWidth).height(el.clientHeight)).observe(el);
  drawLines();
  drawLabels();
}

function makeLabel(d) {
  const node = document.createElement('div');
  node.className = `mark mark-${d.kind}`;
  node.textContent = d.text;
  return node;
}

const parallel = (lat) => Array.from({ length: 181 }, (_, i) => [lat, -180 + i * 2]);
const meridian = (lon) => Array.from({ length: 91 }, (_, i) => [-90 + i * 2, lon]);

function drawLines() {
  const lines = [];
  for (let lat = -90 + step; lat < 90; lat += step) {
    if (lat) lines.push({ pts: parallel(lat), color: '--color-grid', width: null });
  }
  for (let lon = -180 + step; lon <= 180; lon += step) {
    if (lon) lines.push({ pts: meridian(lon), color: '--color-grid', width: null });
  }
  lines.push({ pts: parallel(0), color: '--color-equator', width: 0.45 });
  lines.push({ pts: meridian(0), color: '--color-accent', width: 0.45 });
  if (highlight.lat !== null) lines.push({ pts: parallel(highlight.lat), color: '--color-good', width: 0.8 });
  if (highlight.lon !== null) lines.push({ pts: meridian(highlight.lon), color: '--color-good', width: 0.8 });
  for (const f of world.borders) {
    for (const poly of polygonsOf(f.geometry)) {
      lines.push({ pts: poly[0].map(([lon, lat]) => [lat, lon]), color: '--color-border', width: null });
    }
  }
  globe.pathsData(lines);
}

function drawLabels() {
  const labels = [];
  const gap = step === 10 ? 30 : step; // 숫자는 너무 빽빽하지 않게
  for (let lat = -90 + gap; lat < 90; lat += gap) {
    const text = lat === 0 ? '0° 적도' : `${lat > 0 ? '북' : '남'}${Math.abs(lat)}°`;
    labels.push({ lat, lon: 0, text, kind: 'deg' });
  }
  for (let lon = -180 + gap; lon <= 180; lon += gap) {
    if (!lon) continue;
    const text = lon === 180 ? '180°' : `${lon > 0 ? '동' : '서'}${Math.abs(lon)}°`;
    labels.push({ lat: 0, lon, text, kind: 'deg' });
  }
  globe.htmlElementsData([...labels, ...regionLabels, ...pins]);
}

export function redraw() {
  drawLines();
  drawLabels();
  globe.atmosphereColor(css('--color-sea'));
}

export function setStep(next) {
  step = next;
  redraw();
}

export function setHighlight(lat = null, lon = null) {
  highlight = { lat, lon };
  drawLines();
}

export function setRegionLabels(list) {
  regionLabels = list;
  drawLabels();
}

export function setPins(list, arc = null) {
  pins = list.map((p) => ({ text: p.text ?? formatPos(p.lat, p.lon), kind: 'pin', ...p }));
  drawLabels();
  globe.arcsData(arc ? [arc] : []);
}

export function flyTo(lat, lon, altitude = 1.8) {
  globe.pointOfView({ lat, lng: lon, altitude }, 1200);
}

export const setSpin = (on) => {
  globe.controls().autoRotate = on;
};
