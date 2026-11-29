// Canvas-drawn paper textures for the desk scene. Returns the texture plus where each line sits,
// so highlights, the red flash and connector lines can be placed exactly on a line.
import * as THREE from 'three';

const W = 1024;

function paperBase(ctx, w, h, tint = '#f3f4f0') {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  // faint paper grain
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.025})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

function finish(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// lines: [{ text, kind: 'h1'|'sub'|'label'|'body' , key? }]
export function resumeTexture(lines) {
  const H = Math.round(W * 1.414);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  paperBase(ctx, W, H);
  const pad = 84;
  let y = 110;
  const rects = {};
  for (const l of lines) {
    if (l.kind === 'h1') {
      ctx.fillStyle = '#1b2230'; ctx.font = '700 64px Helvetica, Arial, sans-serif';
      ctx.fillText(l.text, pad, y); y += 46;
    } else if (l.kind === 'sub') {
      ctx.fillStyle = '#5b6472'; ctx.font = '400 30px Helvetica, Arial, sans-serif';
      ctx.fillText(l.text, pad, y); y += 70;
      ctx.fillStyle = '#d6d9de'; ctx.fillRect(pad, y - 36, W - pad * 2, 3);
    } else if (l.kind === 'label') {
      ctx.fillStyle = '#7a4a10'; ctx.font = '700 26px Helvetica, Arial, sans-serif';
      ctx.fillText(l.text, pad, y); y += 54;
    } else {
      ctx.fillStyle = '#2b3240'; ctx.font = '400 31px Helvetica, Arial, sans-serif';
      ctx.fillText(l.text, pad, y);
      if (l.key) rects[l.key] = { y0: (y - 34) / H, y1: (y + 12) / H, x0: (pad - 10) / W, x1: Math.min(1, (pad + ctx.measureText(l.text).width + 12) / W) };
      y += 56;
    }
  }
  // filler lines so the page reads as a full resume
  ctx.fillStyle = '#c9cdd3';
  while (y < H - 120) { ctx.fillRect(pad, y - 18, W - pad * 2 - Math.random() * 260, 14); y += 44; }
  return { texture: finish(c), rects, aspect: H / W };
}

export function postingTexture(title, company, reqs) {
  const H = 640;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  paperBase(ctx, W, H, '#fbfaf6');
  ctx.fillStyle = '#e8a33a'; ctx.fillRect(0, 0, W, 14);
  ctx.fillStyle = '#1b2230'; ctx.font = '700 46px Helvetica, Arial, sans-serif';
  ctx.fillText(title, 64, 96);
  ctx.fillStyle = '#5b6472'; ctx.font = '400 28px Helvetica, Arial, sans-serif';
  ctx.fillText(company, 64, 140);
  ctx.fillStyle = '#7a4a10'; ctx.font = '700 24px Helvetica, Arial, sans-serif';
  ctx.fillText('Basic qualifications', 64, 212);
  const rects = {};
  let y = 268;
  for (const r of reqs) {
    ctx.fillStyle = '#2b3240'; ctx.font = '400 30px Helvetica, Arial, sans-serif';
    ctx.fillText('•  ' + r.text, 64, y);
    rects[r.key] = { y0: (y - 32) / H, y1: (y + 12) / H, x0: 56 / W, x1: Math.min(1, (90 + ctx.measureText(r.text).width) / W) };
    y += 72;
  }
  return { texture: finish(c), rects, aspect: H / W };
}

export function stampTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 200;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = color; ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 484, 172);
  ctx.fillStyle = color; ctx.font = '800 92px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 104);
  // ink wear
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.5})`; ctx.fillRect(Math.random() * 512, Math.random() * 200, 3, 3); }
  return finish(c);
}
