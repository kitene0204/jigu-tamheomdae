// 좌표 계산 (화면과 상관없는 순수 계산만 모아 둔 곳)

export const clampLat = (v) => Math.max(-90, Math.min(90, v));
export const wrapLon = (v) => ((((v + 180) % 360) + 360) % 360) - 180;

export function formatLat(lat) {
  const a = Math.round(Math.abs(lat) * 10) / 10;
  if (a === 0) return '위도 0° (적도)';
  return `${lat > 0 ? '북위' : '남위'} ${a}°`;
}
export function formatLon(lon) {
  const a = Math.round(Math.abs(lon) * 10) / 10;
  if (a === 0) return '경도 0° (본초자오선)';
  if (a === 180) return '경도 180°';
  return `${lon > 0 ? '동경' : '서경'} ${a}°`;
}
export const formatPos = (lat, lon) => `${formatLat(lat)}, ${formatLon(lon)}`;

export function distanceKm(aLat, aLon, bLat, bLon) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function inRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonsOf(geometry) {
  if (!geometry) return [];
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

export function findFeature(features, lat, lon) {
  return features.find((f) =>
    polygonsOf(f.geometry).some(
      (poly) => inRing(lon, lat, poly[0]) && !poly.slice(1).some((hole) => inRing(lon, lat, hole)),
    ),
  );
}

// 속성 이름의 대문자·소문자를 신경 쓰지 않고 읽기
export function prop(feature, key) {
  const p = feature.properties || {};
  return p[key] ?? p[key.toUpperCase()] ?? p[key.toLowerCase()];
}

const CONTINENT_KO = {
  Asia: '아시아',
  Europe: '유럽',
  Africa: '아프리카',
  'North America': '북아메리카',
  'South America': '남아메리카',
  Oceania: '오세아니아',
  Antarctica: '남극',
};

// 여러 대륙에 걸친 나라는 위치를 보고 대륙을 정한다
export function continentOf(feature, lat, lon) {
  const code = prop(feature, 'adm0_a3');
  if (code === 'RUS') return lon >= 60 || lon < 0 ? '아시아' : '유럽';
  if (code === 'FRA' && lon < -50 && lat < 10) return '남아메리카';
  if (code === 'USA' && lon < -150 && lat < 30) return '오세아니아';
  const raw = prop(feature, 'continent');
  if (CONTINENT_KO[raw]) return CONTINENT_KO[raw];
  // 바다에 흩어진 섬나라
  if (lat < -60) return '남극';
  if (lon > 30 && lon < 80) return '아프리카';
  return '오세아니아';
}

// 바다 위의 점이 5대양 가운데 어디인지
export function oceanOf(lat, lon) {
  if (lat >= 66.5) return '북극해';
  if (lat <= -60) return '남극해';

  // 지중해·흑해·발트해는 대서양에 딸린 바다
  if (lat >= 30 && lat < 66.5 && lon >= -6 && lon <= 42) return '대서양';
  // 홍해·페르시아만은 인도양에 딸린 바다
  if (lat >= 10 && lat < 31 && lon >= 32 && lon <= 57) return '인도양';

  let indianEast = 146;
  if (lat >= 6) indianEast = 99;
  else if (lat >= -8) indianEast = 104;
  else if (lat >= -30) indianEast = 129;
  if (lat < 31 && lon >= 20 && lon <= indianEast) return '인도양';

  let pacificEast; // 태평양과 대서양의 경계(아메리카 대륙)
  if (lat >= 30) pacificEast = -100;
  else if (lat >= 17) pacificEast = -98;
  else if (lat >= 13) pacificEast = -91;
  else if (lat >= 9.2) pacificEast = -82;
  else if (lat >= 7) pacificEast = -79;
  else pacificEast = -70;
  if (lon < pacificEast) return '태평양';
  if (lon <= 20) return '대서양';
  return '태평양';
}

export const isCaspian = (lat, lon) => lat >= 36.5 && lat <= 47 && lon >= 47 && lon <= 55;

export function nearest(list, lat, lon) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const d = distanceKm(lat, lon, item.lat, item.lon);
    if (d < bestD) {
      best = item;
      bestD = d;
    }
  }
  return best ? { ...best, km: bestD } : null;
}

// 세계 표준시 기준: 경도 15°마다 1시간, 우리나라는 동경 135° 기준
export function hoursFromKorea(lon) {
  return Math.round(lon / 15) - 9;
}

export function shuffle(arr, rnd = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 좌표 읽기 문제의 보기 4개: 헷갈리기 쉬운 것(남북·동서 바꾸기, 위선·경선 한 칸)
export function readingChoices(lat, lon, step, rnd = Math.random) {
  const key = (p) => formatPos(p[0], p[1]);
  const pool = [
    [-lat, lon],
    [lat, -lon],
    [-lat, -lon],
    [lat + step <= 90 ? lat + step : lat - step, lon],
    [lat, wrapLon(lon + step)],
    [lat, wrapLon(lon - step)],
    [lat - step >= -90 ? lat - step : lat + step, lon],
  ];
  const seen = new Set([key([lat, lon])]);
  const wrong = [];
  for (const p of shuffle(pool, rnd)) {
    if (wrong.length === 3) break;
    if (!seen.has(key(p))) {
      seen.add(key(p));
      wrong.push(key(p));
    }
  }
  return shuffle([key([lat, lon]), ...wrong], rnd);
}
