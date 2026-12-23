// 화면과 놀이 진행

import { formatPos, formatLat, formatLon, distanceKm, hoursFromKorea, shuffle, readingChoices, oceanOf } from './geo.js';
import { LEVELS, PLACES, CONTINENTS, OCEANS, LESSONS } from './data.js';
import { loadBorders, loadDetail, describe } from './world.js';
import * as G from './globe.js';
import { settings, beep, speak, confetti } from './fx.js';
import { openMap } from './map.js';

const $ = (id) => document.getElementById(id);
const panel = $('panel');
const TOTAL = 10;
const REGION_MARKS = [
  ...CONTINENTS.map((c) => ({ ...c, text: c.name, kind: 'land' })),
  ...OCEANS.map((o) => ({ ...o, text: o.name, kind: 'sea' })),
];

let mode = 'search';
let level = 'sprout';
let game = null; // 지금 진행 중인 문제 묶음
let ready = false; // 자세한 지도 자료가 준비됐는지

const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
};
const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
const round = (v, unit) => Math.round(v / unit) * unit;

/* ---------- 좌표 검색 ---------- */

function searchView() {
  const num = (id, max, ph) =>
    h('input', { id, type: 'number', inputmode: 'decimal', min: 0, max, step: 'any', placeholder: ph, required: true });
  const sel = (id, ...opts) => h('select', { id }, opts.map(([v, t]) => h('option', { value: v }, t)));

  const form = h(
    'form',
    {
      class: 'card',
      onsubmit: (e) => {
        e.preventDefault();
        const lat = Number($('lat').value) * Number($('ns').value);
        const lon = Number($('lon').value) * Number($('ew').value);
        showPlace(lat, lon, true);
      },
    },
    h('h2', {}, '좌표를 넣고 날아가 보자!'),
    h('label', { class: 'row' }, h('span', {}, '위도'), sel('ns', [1, '북위'], [-1, '남위']), num('lat', 90, '37'), '°'),
    h('label', { class: 'row' }, h('span', {}, '경도'), sel('ew', [1, '동경'], [-1, '서경']), num('lon', 180, '127'), '°'),
    h('button', { type: 'submit', class: 'btn primary' }, '🚀 날아가기'),
    h('div', { class: 'row wrap' },
      btn('🎲 아무 데나', () => {
        // 지구 겉넓이에 고르게 뽑는다
        const lat = Math.round((Math.asin(Math.random() * 2 - 1) * 180) / Math.PI);
        showPlace(lat, Math.round(Math.random() * 360 - 180), true);
      }),
      btn('📌 우리나라', () => showPlace(37, 127, true)),
    ),
    h('p', { class: 'tip' }, '지구본을 손가락이나 마우스로 눌러도 알려 줘요.'),
  );
  panel.replaceChildren(form, h('div', { id: 'result' }));
}

function showPlace(lat, lon, fly) {
  G.setPins([{ lat, lon }]);
  G.setHighlight(lat, lon);
  if (fly) G.flyTo(lat, lon, 1.5);
  const box = $('result');
  if (!ready) {
    box.replaceChildren(h('p', { class: 'card' }, '지도 자료를 불러오는 중이에요. 잠깐만요!'));
    return;
  }
  const info = describe(lat, lon);
  const title =
    info.type === 'land' ? `📍 ${info.country}` : info.place?.km < 10 ? `📍 ${info.place.name}` : info.type === 'lake' ? `💧 ${info.sea}` : `🌊 ${info.ocean}`;
  const rows = [
    info.type === 'sea' ? ['대양', info.ocean] : ['대륙', info.continent],
    info.sea && info.type === 'sea' ? ['바다 이름', info.sea] : null,
    info.city && ['가까운 도시', `${info.city.name} (약 ${Math.round(info.city.km).toLocaleString()}km)`],
    info.place && info.place.km < 1500 && ['가까운 명소', `${info.place.name} (약 ${Math.round(info.place.km).toLocaleString()}km)`],
    ['반구', `${lat >= 0 ? '북반구' : '남반구'} · ${lon >= 0 ? '동반구' : '서반구'}`],
    ['우리나라와 시차', info.korea ? '우리나라는 시차가 없어요' : timeText(lon)],
  ].filter(Boolean);

  box.replaceChildren(
    h('div', { class: 'card' },
      h('p', { class: 'coord' }, formatPos(lat, lon)),
      h('h2', {}, title),
      h('dl', {}, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { class: 'row wrap' },
        btn('🛰️ 위성 지도로 보기', () => openMap(lat, lon)),
        h('a', {
          class: 'btn',
          target: '_blank',
          rel: 'noopener',
          href: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
        }, '🗺️ 구글 지도에서 보기'),
      ),
    ),
  );
  const where = info.type === 'land' ? `${info.continent}의 ${info.country}` : info.type === 'sea' ? info.ocean : info.sea;
  speak(`${formatPos(lat, lon)}. ${where}입니다.`);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function timeText(lon) {
  const d = hoursFromKorea(lon);
  if (d === 0) return '거의 같아요';
  return `약 ${Math.abs(d)}시간 ${d > 0 ? '빨라요' : '느려요'} (경도로 어림한 값)`;
}

/* ---------- 문제 공통 ---------- */

function levelPicker() {
  return h('div', { class: 'row levels', role: 'group', 'aria-label': '난이도' },
    Object.entries(LEVELS).map(([key, v]) =>
      btn(v.name, () => {
        level = key;
        G.setStep(v.step);
        start(mode);
      }, key === level ? 'on' : ''),
    ),
  );
}

// 눈금선 위의 점 (좌표 읽기용)
function gridPoint() {
  const { step } = LEVELS[level];
  const latMax = Math.floor(75 / step) * step;
  const lat = -latMax + step * Math.floor(Math.random() * ((2 * latMax) / step + 1));
  const lon = -180 + step * (1 + Math.floor(Math.random() * (360 / step - 1)));
  return { lat, lon };
}

function makeQuestions(kind) {
  if (kind === 'hunt') {
    if (level === 'explorer') {
      return shuffle(PLACES).slice(0, TOTAL).map((p) => ({ lat: round(p.lat, 1), lon: round(p.lon, 1), name: p.name }));
    }
    return Array.from({ length: TOTAL }, gridPoint);
  }
  if (kind === 'read') return Array.from({ length: TOTAL }, gridPoint);
  // 대륙·대양: 이름 맞히기와 지구본에서 찾기를 번갈아
  const picks = shuffle([...CONTINENTS.map((c) => ({ ...c, group: '대륙' })), ...OCEANS.map((o) => ({ ...o, group: '대양' }))]);
  return picks.slice(0, TOTAL).map((p, i) => ({ ...p, find: i % 2 === 1 }));
}

function start(kind) {
  game = { kind, list: makeQuestions(kind), i: 0, score: 0, done: false, hints: 0 };
  ask();
}

function ask() {
  const q = game.list[game.i];
  game.done = false;
  game.hints = 0;
  G.setPins([]);
  G.setHighlight();
  G.setRegionLabels([]);

  const card = h('div', { class: 'card' },
    h('p', { class: 'progress' }, `문제 ${game.i + 1} / ${TOTAL} · 점수 ${game.score}`),
  );

  if (game.kind === 'hunt') {
    card.append(
      h('h2', {}, '여기를 지구본에서 눌러 봐!'),
      h('p', { class: 'target' }, formatPos(q.lat, q.lon)),
      btn('💡 힌트', hint),
      h('p', { class: 'tip', id: 'hint' }),
    );
    G.flyTo(15, 127, 2.3);
    speak(`${formatPos(q.lat, q.lon)}를 찾아 보세요`);
  } else if (game.kind === 'read') {
    G.setPins([{ lat: q.lat, lon: q.lon, text: '📍' }]);
    G.flyTo(q.lat, q.lon, 1.7);
    card.append(
      h('h2', {}, '📍의 좌표는 어디일까?'),
      h('div', { class: 'choices' },
        readingChoices(q.lat, q.lon, LEVELS[level].step).map((c) => choice(c, formatPos(q.lat, q.lon))),
      ),
      btn('💡 힌트', hint),
      h('p', { class: 'tip', id: 'hint' }),
    );
    speak('표시한 곳의 좌표를 고르세요');
  } else if (q.find) {
    card.append(h('h2', {}, `지구본에서 ‘${q.name}’을(를) 눌러 봐!`), h('p', { class: 'tip' }, `${q.group}을 찾는 문제예요.`));
    G.flyTo(15, 127, 2.5);
    speak(`${q.name}을 찾아 보세요`);
  } else {
    const names = (q.group === '대륙' ? CONTINENTS : OCEANS).map((x) => x.name).filter((n) => n !== q.name);
    G.setPins([{ lat: q.lat, lon: q.lon, text: '📍' }]);
    G.flyTo(q.lat, q.lon, 2.3);
    card.append(
      h('h2', {}, `📍은 어느 ${q.group}일까?`),
      h('div', { class: 'choices' }, shuffle([q.name, ...shuffle(names).slice(0, 3)]).map((c) => choice(c, q.name))),
    );
    speak(`표시한 곳은 어느 ${q.group}일까요`);
  }
  panel.replaceChildren(levelPicker(), card, h('div', { id: 'result' }));
}

function hint() {
  const q = game.list[game.i];
  if (game.done) return;
  game.hints = Math.min(2, game.hints + 1);
  G.setHighlight(q.lat, game.hints > 1 ? q.lon : null);
  if (game.kind === 'hunt') G.flyTo(q.lat, game.hints > 1 ? q.lon : 127, 2.3);
  $('hint').textContent =
    game.hints === 1
      ? `초록색 가로선이 ${formatLat(q.lat)}예요. 한 번 더 누르면 경선도 보여 줘요.`
      : `초록색 세로선이 ${formatLon(q.lon)}예요. 두 선이 만나는 곳!`;
}

function choice(label, answer) {
  return btn(label, (e) => {
    if (game.done) return;
    const good = label === answer;
    for (const b of e.currentTarget.parentNode.children) {
      if (b.textContent === answer) b.classList.add('good');
    }
    if (!good) e.currentTarget.classList.add('bad');
    const q = game.list[game.i];
    G.setRegionLabels(game.kind === 'region' ? REGION_MARKS : []);
    if (game.kind === 'read') G.setHighlight(q.lat, q.lon);
    finish(good ? 10 : 0, good ? '정답이에요! 🎉' : `아쉬워요. 정답은 ‘${answer}’`, q.fact);
  }, 'choice');
}

// 지구본을 눌렀을 때 (사냥 · 대륙 찾기)
function judgePick(lat, lon) {
  const q = game.list[game.i];
  if (game.kind === 'hunt') {
    const km = distanceKm(lat, lon, q.lat, q.lon);
    const points = Math.max(0, 10 - Math.floor(km / (LEVELS[level].unit * 11)));
    const final = Math.max(0, points - game.hints * 2);
    G.setPins(
      [{ lat, lon, text: '내 선택' }, { lat: q.lat, lon: q.lon, text: `⭐ ${q.name ?? '정답'}` }],
      { startLat: lat, startLng: lon, endLat: q.lat, endLng: q.lon },
    );
    G.setHighlight(q.lat, q.lon);
    G.flyTo(q.lat, q.lon, 1.9);
    const info = ready ? describe(q.lat, q.lon) : null;
    const where = info && (info.type === 'land' ? `${info.continent} · ${info.country}` : info.ocean ?? info.sea);
    finish(
      final,
      `${points >= 8 ? '훌륭해요! 🎯' : points >= 4 ? '가까워요! 👍' : '다시 도전! 💪'} 약 ${Math.round(km).toLocaleString()}km 차이 (+${final}점)`,
      [q.name, where].filter(Boolean).join(' — '),
    );
    return;
  }
  if (!ready) return;
  const info = describe(lat, lon);
  const got = q.group === '대륙' ? (info.type === 'land' ? info.continent : null) : info.type === 'sea' ? oceanOf(lat, lon) : null;
  const good = got === q.name;
  G.setRegionLabels(REGION_MARKS);
  G.setPins([{ lat, lon, text: got ?? (info.type === 'land' ? '땅' : '바다') }]);
  if (!good) G.flyTo(q.lat, q.lon, 2.3);
  finish(good ? 10 : 0, good ? '정답이에요! 🎉' : `아쉬워요. 거기는 ‘${got ?? (info.type === 'land' ? info.country : '바다')}’`, q.fact);
}

function finish(points, message, extra) {
  game.done = true;
  game.score += points;
  beep(points >= 4);
  if (points === 10) confetti();
  speak(message.replace(/[^가-힣0-9a-zA-Z .,!]/g, ''));
  const last = game.i === TOTAL - 1;
  const box = h('div', { class: 'card' },
    h('h3', {}, message),
    extra && h('p', {}, extra),
    btn(last ? '🏁 결과 보기' : '다음 문제 ▶', () => {
      if (last) return showScore();
      game.i++;
      ask();
    }, 'primary'),
  );
  $('result').replaceChildren(box);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showScore() {
  const s = game.score;
  const rank = s >= 90 ? '🏆 지구 탐험 대장' : s >= 70 ? '🧭 길잡이' : s >= 40 ? '⛵ 항해사' : '🌱 새내기 탐험가';
  if (s >= 70) confetti();
  speak(`${s}점입니다`);
  panel.replaceChildren(levelPicker(),
    h('div', { class: 'card center' },
      h('p', { class: 'target' }, `${s}점`),
      h('h2', {}, rank),
      btn('🔁 다시 하기', () => start(game.kind), 'primary'),
    ),
  );
}

/* ---------- 대륙·대양 배우기 ---------- */

function regionView() {
  game = null;
  G.setRegionLabels(REGION_MARKS);
  G.flyTo(15, 100, 2.5);
  const list = (items, cls) =>
    h('div', { class: 'choices' },
      items.map((it) =>
        btn(it.name, () => {
          G.flyTo(it.lat, it.lon, 2);
          $('result').replaceChildren(h('div', { class: 'card' }, h('h3', {}, it.name), h('p', {}, it.fact)));
          speak(`${it.name}. ${it.fact}`);
          $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, cls),
      ),
    );
  panel.replaceChildren(
    h('div', { class: 'card' },
      h('h2', {}, '6대륙 (+남극)'), list(CONTINENTS, 'land'),
      h('h2', {}, '5대양'), list(OCEANS, 'sea'),
      btn('✏️ 대륙·대양 퀴즈 시작', () => start('region'), 'primary'),
    ),
    h('div', { id: 'result' }),
  );
}

/* ---------- 개념 ---------- */

function lessonView(i = 0) {
  const l = LESSONS[i];
  G.setPins([]);
  G.setHighlight();
  G.flyTo(l.view.lat, l.view.lon, l.view.alt);
  speak(`${l.title}. ${l.text}`);
  panel.replaceChildren(
    h('div', { class: 'card' },
      h('p', { class: 'progress' }, `${i + 1} / ${LESSONS.length}`),
      h('h2', {}, l.title),
      h('p', { class: 'lesson' }, l.text),
      h('div', { class: 'row' },
        btn('◀ 이전', () => lessonView((i + LESSONS.length - 1) % LESSONS.length)),
        btn('다음 ▶', () => lessonView((i + 1) % LESSONS.length), 'primary'),
      ),
    ),
  );
}

/* ---------- 화면 전환·도구 ---------- */

function setMode(next) {
  mode = next;
  game = null;
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === next);
  G.setPins([]);
  G.setHighlight();
  G.setRegionLabels([]);
  panel.scrollTop = 0;
  if (next === 'search') searchView();
  else if (next === 'hunt' || next === 'read') start(next);
  else if (next === 'region') regionView();
  else lessonView();
}

function onPick(lat, lon) {
  if (game && !game.done) {
    if (game.kind === 'hunt' || (game.kind === 'region' && game.list[game.i].find)) judgePick(lat, lon);
  } else if (mode === 'search') {
    showPlace(Math.round(lat * 10) / 10, Math.round(lon * 10) / 10, false);
  }
}

function toggle(id, initial, apply) {
  const b = $(id);
  let on = initial;
  b.setAttribute('aria-pressed', on);
  b.addEventListener('click', () => {
    on = !on;
    b.setAttribute('aria-pressed', on);
    apply(on);
  });
}

async function boot() {
  if (!window.Globe) {
    panel.replaceChildren(h('p', { class: 'card' }, '지구본을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'));
    return;
  }
  G.initGlobe($('globe'), onPick);
  G.flyTo(30, 127, 2.3);

  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
  $('logo').addEventListener('click', () => (location.href = '/'));
  toggle('t-sound', true, (on) => (settings.sound = on));
  toggle('t-voice', false, (on) => {
    settings.voice = on;
    if (on) speak('음성 안내를 켰어요');
    else window.speechSynthesis?.cancel();
  });
  toggle('t-spin', false, G.setSpin);
  toggle('t-light', false, (on) => {
    document.documentElement.dataset.theme = on ? 'light' : 'dark';
    G.redraw();
  });
  // 두 번 눌러 확대되는 것 막기
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  setMode('search');

  const fail = () => ($('loading').textContent = '지도 자료를 불러오지 못했어요. 인터넷을 확인해 주세요.');
  loadBorders().then(G.redraw).catch(fail);
  loadDetail()
    .then(() => {
      ready = true;
      $('loading').hidden = true;
    })
    .catch(fail);
}

boot();
