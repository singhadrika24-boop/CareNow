import * as THREE from 'three';

// Real-world hospital finishes: warm off-white walls, pale grey vinyl floor,
// powder-coated grey bed frames, pastel curtains, dark monitor glass.
export const COLORS = {
  floor: '#d9dcd6',
  wall: '#f1f0ea',
  wallAccent: '#cfe3df',
  skirting: '#9aa7a3',
  headwall: '#e4e8ea',
  bedFrame: '#c9cfd4',
  bedDark: '#5d666e',
  mattress: '#e9f0f5',
  sheet: '#f7f8f6',
  blanket: '#a9c6dc',
  pillow: '#ffffff',
  skin: ['#c99572', '#a8745a', '#d6a786', '#8d5d45'],
  hair: '#2a2420',
  curtain: '#bcd9d6',
  chrome: '#c8ccd0',
  monitorBody: '#3b4248',
  counterTop: '#c9a77c',
  counterFront: '#f4f4f1',
  scrubs: '#4f86b0',
  scrubsCharge: '#2f5f7f',
  glass: '#cfe6ee',
  window: '#bcd6e6',
  wood: '#a88560',
};

export function floorTexture(base: string = COLORS.floor): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  // subtle speckle like hospital vinyl
  for (let i = 0; i < 2600; i++) {
    const shade = 200 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgba(${shade},${shade},${shade - 6},0.35)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  ctx.strokeStyle = 'rgba(120,128,124,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface MonitorValues {
  hr: number;
  spo2: number;
  sbp: number;
  rr: number;
  alarm: boolean;
}

/** Draws a bedside-monitor style screen (dark background, coloured traces like real monitors). */
export function drawMonitor(ctx: CanvasRenderingContext2D, v: MonitorValues, phase: number) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = '#0b1116';
  ctx.fillRect(0, 0, W, H);
  const trace = (y: number, color: string, fn: (x: number) => number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x < W * 0.66; x += 2) {
      const yy = y + fn(x + phase * 140);
      if (x === 0) ctx.moveTo(x + 8, yy);
      else ctx.lineTo(x + 8, yy);
    }
    ctx.stroke();
  };
  const ecg = (x: number) => {
    const p = x % 90;
    if (p > 40 && p < 44) return -34;
    if (p >= 44 && p < 48) return 14;
    if (p > 60 && p < 72) return -6;
    return 0;
  };
  trace(H * 0.22, '#3ddc84', ecg);
  trace(H * 0.5, '#3fc7f0', (x) => -Math.max(0, Math.sin(x / 14)) * 16);
  trace(H * 0.78, '#f2d04a', (x) => Math.sin(x / 30) * 9);
  const col = W * 0.7;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillStyle = v.alarm ? '#ff5b4f' : '#3ddc84';
  ctx.fillText(String(v.hr), col, H * 0.28);
  ctx.fillStyle = '#3fc7f0';
  ctx.fillText(String(v.spo2), col, H * 0.56);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#f2f2f2';
  ctx.fillText(`${v.sbp}/—`, col, H * 0.8);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#8aa0ad';
  ctx.fillText('HR', col, H * 0.1);
  ctx.fillText('SpO2', col, H * 0.39);
  ctx.fillText(`NIBP   RR ${v.rr}`, col, H * 0.67);
  if (v.alarm && Math.floor(phase * 2) % 2 === 0) {
    ctx.fillStyle = '#ff5b4f';
    ctx.fillRect(0, 0, W, 10);
  }
}
