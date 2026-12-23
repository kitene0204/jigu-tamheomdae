// 효과음, 음성, 색종이

export const settings = { sound: true, voice: false };

let ctx;
export function beep(good) {
  if (!settings.sound) return;
  ctx ??= new AudioContext();
  ctx.resume();
  const notes = good ? [523, 659, 784] : [300, 220];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.11;
    osc.type = good ? 'triangle' : 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}

export function speak(text) {
  if (!settings.voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/°/g, '도'));
  u.lang = 'ko-KR';
  speechSynthesis.speak(u);
}

export function confetti() {
  const canvas = document.getElementById('confetti');
  const g = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const style = getComputedStyle(document.documentElement);
  const colors = ['--color-accent', '--color-sea', '--color-good', '--color-equator'].map((v) =>
    style.getPropertyValue(v).trim(),
  );
  const bits = Array.from({ length: 120 }, (_, i) => ({
    x: Math.random() * canvas.width,
    y: -Math.random() * canvas.height * 0.5,
    v: 3 + Math.random() * 4,
    w: 6 + Math.random() * 7,
    c: colors[i % colors.length],
  }));
  const start = performance.now();
  (function frame(now) {
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (now - start > 2600) return;
    for (const b of bits) {
      b.y += b.v;
      b.x += Math.sin((b.y + b.w) / 30);
      g.fillStyle = b.c;
      g.fillRect(b.x, b.y, b.w, b.w * 0.6);
    }
    requestAnimationFrame(frame);
  })(start);
}
