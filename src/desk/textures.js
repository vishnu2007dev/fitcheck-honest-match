// Canvas-drawn paper textures for the desk scene. Real text lines (no grey placeholder bars),
// drawn at high resolution so they stay crisp. Each returns where its keyed lines sit (in UV),
// so highlights, the red flash and connector ends land exactly on a line.
import * as THREE from 'three';

const W = 1600;
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function paper(ctx, w, h, base = [246, 245, 240]) {
  const g = ctx.createRadialGradient(w * 0.45, h * 0.35, w * 0.1, w * 0.5, h * 0.5, w * 0.9);
  g.addColorStop(0, `rgb(${base[0] + 3},${base[1] + 3},${base[2] + 3})`);
  g.addColorStop(1, `rgb(${base[0] - 10},${base[1] - 10},${base[2] - 12})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // fibre noise
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 7;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function finish(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

const FILLER = [
  'Planned sprints with three teammates and shipped weekly demos',
  'Wrote unit tests for the scheduling module and fixed edge cases',
  'Presented the project to forty students at a club showcase',
  'Refactored the data layer to cut page load time',
  'Documented setup steps so new members could contribute',
  'Coursework: Data Structures, Algorithms, Discrete Math',
  'Tutored first-year students in introductory programming',
  'Organized a career panel with four industry speakers',
];

// spec: { name, contact, sections: [{ title, lines: [{ text, key? }] }] }
export function resumeTexture(spec) {
  const H = Math.round(W * 1.414);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  paper(ctx, W, H);
  const pad = 130;
  const rects = {};
  let y = 190;
  ctx.fillStyle = '#18202c'; ctx.font = `700 92px ${SERIF}`;
  ctx.fillText(spec.name, pad, y);
  y += 62;
  ctx.fillStyle = '#5a6371'; ctx.font = `400 38px ${SANS}`;
  ctx.fillText(spec.contact, pad, y);
  y += 54;
  ctx.fillStyle = '#1c2633'; ctx.fillRect(pad, y, W - pad * 2, 4);
  y += 92;
  let fi = 0;
  for (const sec of spec.sections) {
    ctx.fillStyle = '#7a4a12'; ctx.font = `700 34px ${SANS}`;
    ctx.fillText(sec.title.toUpperCase(), pad, y);
    ctx.fillStyle = '#d3d6db'; ctx.fillRect(pad, y + 18, W - pad * 2, 2);
    y += 78;
    for (const l of sec.lines) {
      ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(pad + 10, y - 14, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#252d39'; ctx.font = `400 44px ${SANS}`;
      ctx.fillText(l.text, pad + 40, y);
      if (l.key) {
        const w = ctx.measureText(l.text).width;
        rects[l.key] = { x0: (pad + 26) / W, x1: Math.min(0.97, (pad + 54 + w) / W), y0: (y - 46) / H, y1: (y + 16) / H };
      }
      y += 72;
    }
    y += 40;
  }
  // more real-looking body text to fill the page
  ctx.font = `400 36px ${SANS}`;
  while (y < H - 170) {
    ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(pad + 10, y - 12, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a5260';
    ctx.fillText(FILLER[fi++ % FILLER.length], pad + 40, y);
    y += 62;
  }
  return { texture: finish(c), rects, aspect: H / W };
}

export function postingTexture(title, meta, reqs, preferred) {
  const H = 1060;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  paper(ctx, W, H, [249, 248, 244]);
  ctx.fillStyle = '#e39a2e'; ctx.fillRect(0, 0, W, 18);
  // company mark
  ctx.fillStyle = '#1f2a37'; ctx.beginPath(); ctx.roundRect(100, 92, 96, 96, 22); ctx.fill();
  ctx.fillStyle = '#f5b54a'; ctx.font = `800 56px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText('N', 148, 160); ctx.textAlign = 'left';
  ctx.fillStyle = '#18202c'; ctx.font = `700 64px ${SANS}`;
  ctx.fillText(title, 230, 140);
  ctx.fillStyle = '#5a6371'; ctx.font = `400 38px ${SANS}`;
  ctx.fillText(meta, 230, 192);
  ctx.fillStyle = '#7a4a12'; ctx.font = `700 34px ${SANS}`;
  ctx.fillText('BASIC QUALIFICATIONS', 100, 300);
  const rects = {};
  let y = 380;
  for (const r of reqs) {
    ctx.fillStyle = '#9aa1ab'; ctx.beginPath(); ctx.arc(112, y - 14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#252d39'; ctx.font = `400 46px ${SANS}`;
    ctx.fillText(r.text, 145, y);
    const w = ctx.measureText(r.text).width;
    rects[r.key] = { x0: 128 / W, x1: Math.min(0.97, (160 + w) / W), y0: (y - 48) / H, y1: (y + 16) / H };
    y += 86;
  }
  ctx.fillStyle = '#7a4a12'; ctx.font = `700 34px ${SANS}`;
  ctx.fillText('PREFERRED', 100, y + 30);
  y += 100;
  ctx.font = `400 38px ${SANS}`;
  for (const p of preferred) { ctx.fillStyle = '#4a5260'; ctx.fillText(p, 145, y); y += 60; }
  return { texture: finish(c), rects, aspect: H / W };
}

export function stampTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 300;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = color; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.roundRect(20, 20, 728, 260, 26); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(42, 42, 684, 216, 16); ctx.stroke();
  ctx.fillStyle = color; ctx.font = `800 128px ${SANS}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 384, 156);
  // uneven ink
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.55})`; const s = Math.random() * 5 + 1; ctx.fillRect(Math.random() * 768, Math.random() * 300, s, s); }
  return finish(c);
}

export function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a3418'; ctx.font = `700 68px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 30, 86);
  return finish(c);
}
