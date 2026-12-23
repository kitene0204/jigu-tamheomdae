// 지구 자료 불러오기와 "이 좌표는 어디?" 알려주기

import { findFeature, prop, continentOf, oceanOf, isCaspian, nearest } from './geo.js';
import { PLACES } from './data.js';

const NE = 'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/';

export const world = { borders: [], countries: [], seas: [], cities: [] };

async function load(file) {
  const res = await fetch(NE + file);
  if (!res.ok) throw new Error(`${file} ${res.status}`);
  return (await res.json()).features;
}

export async function loadBorders() {
  world.borders = await load('ne_110m_admin_0_countries.geojson');
}

export async function loadDetail() {
  const [countries, seas, cities] = await Promise.all([
    load('ne_50m_admin_0_countries.geojson'),
    load('ne_50m_geography_marine_polys.geojson'),
    load('ne_50m_populated_places.geojson'),
  ]);
  world.countries = countries;
  // 넓은 바다보다 작은 바다 이름이 먼저 걸리도록 '대양'은 뺀다
  world.seas = seas.filter((f) => prop(f, 'featurecla') !== 'ocean');
  world.cities = cities.map((f) => ({
    name: prop(f, 'name_ko') || prop(f, 'name'),
    country: prop(f, 'adm0_a3'),
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }));
}

export function countryName(f) {
  return prop(f, 'name_ko') || prop(f, 'name');
}

export function describe(lat, lon) {
  const land = findFeature(world.countries, lat, lon);
  const info = { lat, lon, city: nearest(world.cities, lat, lon), place: nearest(PLACES, lat, lon) };
  if (land) {
    info.type = 'land';
    info.country = countryName(land);
    info.korea = ['KOR', 'PRK'].includes(prop(land, 'adm0_a3'));
    info.continent = continentOf(land, lat, lon);
  } else if (isCaspian(lat, lon)) {
    info.type = 'lake';
    info.sea = '카스피해(세계에서 가장 큰 호수)';
    info.continent = '아시아와 유럽 사이';
  } else {
    info.type = 'sea';
    info.ocean = oceanOf(lat, lon);
    info.korea = lat >= 33 && lat <= 39 && lon >= 124 && lon <= 132.5; // 우리 바다
    const sea = findFeature(world.seas, lat, lon);
    const name = sea && (prop(sea, 'name_ko') || prop(sea, 'name'));
    if (name && name !== info.ocean) info.sea = name;
  }
  return info;
}
