import type { EarnedBadge, LifeState, Stats } from '@/engine';

export interface ShareCardInput {
  seed: number;
  name: string;
  memoirTitle: string;
  details: string[];
  badges: EarnedBadge[];
  stats: Stats;
  wealthLabel: string;
  texture: string;
  textureLine: string;
  closing: string;
  yearly: LifeState['yearly'];
  decisionAges: number[];
  finalAge: number;
  isEarly: boolean;
}

const SERIF_STACK = '"Songti SC", "Noto Serif SC", "STSong", Georgia, serif';
const SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    if (ctx.measureText(line + ch).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function moodFillHex(mood: number): string {
  if (mood >= 72) return '#10b981';
  if (mood >= 55) return '#2dd4bf';
  if (mood >= 40) return '#fbbf24';
  return '#fb7185';
}

function loadOptionalImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Only explicit display fields enter the canvas; no state serialization or DOM capture. */
export async function downloadShareCard(input: ShareCardInput) {
  await document.fonts.ready;
  const kanshanImg = await loadOptionalImage('/kanshan/kanshan.png');

  const W = 1080;
  const H = 1660;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法生成图片');

  // 1. Archival warm paper background + editorial double border
  ctx.fillStyle = '#faf7f0';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#dcd5c7';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, 36, 36, W - 72, H - 72, 24);
  ctx.stroke();

  ctx.strokeStyle = '#ece6da';
  ctx.lineWidth = 1;
  drawRoundRect(ctx, 48, 48, W - 96, H - 96, 18);
  ctx.stroke();

  let y = 104;

  // 2. Museum ticket top header
  ctx.fillStyle = '#1772f6';
  ctx.beginPath();
  ctx.arc(92, y - 8, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#57534e';
  ctx.font = `500 22px ${SANS_STACK}`;
  ctx.fillText('十万种人生体验馆 · 人生手记档案卡', 110, y);

  const serial = `NO.${String(Math.abs(input.seed) % 1000000).padStart(6, '0')}`;
  ctx.font = `500 20px monospace`;
  ctx.fillStyle = '#a8a29e';
  const serialW = ctx.measureText(serial).width;
  ctx.fillText(serial, W - 88 - serialW, y);

  y += 32;
  ctx.strokeStyle = '#e7e2d8';
  ctx.beginPath();
  ctx.moveTo(84, y);
  ctx.lineTo(W - 84, y);
  ctx.stroke();

  // 3. Hero Title + Kanshan Companion Badge
  y += 66;
  if (kanshanImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(W - 134, y + 18, 46, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#bae6fd';
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(kanshanImg, W - 176, y - 24, 84, 84);
    ctx.restore();
  }

  ctx.fillStyle = '#78716c';
  ctx.font = `500 22px ${SANS_STACK}`;
  ctx.fillText(
    input.isEarly
      ? `${input.name} · 这一生停在了 ${input.finalAge} 岁`
      : `${input.name} · 18 — ${input.finalAge} 岁`,
    84,
    y - 12,
  );

  ctx.fillStyle = '#1c1917';
  ctx.font = `700 48px ${SERIF_STACK}`;
  const titleLines = wrapLines(ctx, input.memoirTitle, W - 290);
  for (const tl of titleLines.slice(0, 2)) {
    y += 54;
    ctx.fillText(tl, 84, y);
  }

  y += 42;
  ctx.fillStyle = '#57534e';
  ctx.font = `400 24px ${SANS_STACK}`;
  ctx.fillText(input.details.join('  ·  '), 84, y);

  // 4. Earned Life Badges Pills
  if (input.badges.length > 0) {
    y += 42;
    let bx = 84;
    ctx.font = `600 21px ${SANS_STACK}`;
    for (const badge of input.badges.slice(0, 4)) {
      const label = `✦ ${badge.name}`;
      const bw = ctx.measureText(label).width + 34;
      if (bx + bw > W - 84) {
        bx = 84;
        y += 46;
      }
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 1.5;
      drawRoundRect(ctx, bx, y - 26, bw, 36, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#78350f';
      ctx.fillText(label, bx + 17, y - 1);
      bx += bw + 14;
    }
  }

  // 5. Five-Dimension Snapshot Card
  y += 44;
  drawRoundRect(ctx, 84, y, W - 168, 132, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e7e2d8';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const statItems: Array<{ label: string; valText: string; pct: number; color: string }> = [
    { label: '健康', valText: String(input.stats.health), pct: input.stats.health, color: '#059669' },
    { label: '物质', valText: input.wealthLabel, pct: input.stats.wealth, color: '#d97706' },
    { label: '能力', valText: String(input.stats.ability), pct: input.stats.ability, color: '#0284c7' },
    { label: '心态', valText: String(input.stats.mood), pct: input.stats.mood, color: '#8b5cf6' },
    { label: '羁绊', valText: String(input.stats.bonds), pct: input.stats.bonds, color: '#f43f5e' },
  ];

  const colW = (W - 220) / 5;
  statItems.forEach((st, idx) => {
    const sx = 110 + idx * colW;
    const sy = y + 44;
    ctx.fillStyle = '#78716c';
    ctx.font = `500 20px ${SANS_STACK}`;
    ctx.fillText(st.label, sx, sy);

    ctx.fillStyle = '#1c1917';
    ctx.font = `700 24px ${SANS_STACK}`;
    ctx.fillText(st.valText, sx, sy + 34);

    // Bar track
    drawRoundRect(ctx, sx, sy + 52, colW - 26, 10, 5);
    ctx.fillStyle = '#f5f5f4';
    ctx.fill();

    // Bar fill
    const fillW = Math.max(8, ((colW - 26) * Math.max(0, Math.min(100, st.pct))) / 100);
    drawRoundRect(ctx, sx, sy + 52, fillW, 10, 5);
    ctx.fillStyle = st.color;
    ctx.fill();
  });

  // 6. 43-Year Mood Spectrum Heatmap
  y += 178;
  ctx.fillStyle = '#57534e';
  ctx.font = `600 22px ${SANS_STACK}`;
  ctx.fillText('18 — 60 岁人生心境色带（圆点为人生关键分岔口）', 84, y);

  // Legend on right
  const legendItems = [
    { label: '舒展', color: '#10b981' },
    { label: '平稳', color: '#2dd4bf' },
    { label: '紧绷', color: '#fbbf24' },
    { label: '低谷', color: '#fb7185' },
  ];
  let lx = W - 340;
  ctx.font = `400 18px ${SANS_STACK}`;
  for (const lg of legendItems) {
    drawRoundRect(ctx, lx, y - 15, 14, 14, 3);
    ctx.fillStyle = lg.color;
    ctx.fill();
    ctx.fillStyle = '#78716c';
    ctx.fillText(lg.label, lx + 20, y - 2);
    lx += 66;
  }

  y += 24;
  const byAge = new Map(input.yearly.map((e) => [e.age, e.stats]));
  const decSet = new Set(input.decisionAges);
  const cols = 11;
  const cellW = 72;
  const cellH = 50;
  const gapX = 11;
  const gapY = 26;

  for (let i = 0; i < 43; i += 1) {
    const age = 18 + i;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = 84 + col * (cellW + gapX);
    const cy = y + row * (cellH + gapY);
    const snap = byAge.get(age);

    drawRoundRect(ctx, cx, cy, cellW, cellH, 9);
    ctx.fillStyle = snap ? moodFillHex(snap.mood) : '#e7e5e4';
    ctx.fill();

    if (decSet.has(age)) {
      ctx.beginPath();
      ctx.arc(cx + cellW / 2, cy + cellH / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.fillStyle = '#78716c';
    ctx.font = `400 16px ${SANS_STACK}`;
    ctx.fillText(`${age}`, cx + 24, cy + cellH + 18);
  }

  y += 4 * (cellH + gapY) + 26;

  // 7. Life Texture & Epitaph Quote Card
  drawRoundRect(ctx, 84, y, W - 168, 290, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e7e2d8';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let qy = y + 52;
  ctx.fillStyle = '#78716c';
  ctx.font = `500 21px ${SANS_STACK}`;
  ctx.fillText('人生纹理', 120, qy);

  ctx.fillStyle = '#1c1917';
  ctx.font = `700 32px ${SERIF_STACK}`;
  ctx.fillText(input.texture, 224, qy + 2);

  qy += 42;
  ctx.fillStyle = '#57534e';
  ctx.font = `400 22px ${SANS_STACK}`;
  for (const line of wrapLines(ctx, input.textureLine, W - 240).slice(0, 2)) {
    ctx.fillText(line, 120, qy);
    qy += 34;
  }

  qy += 14;
  ctx.strokeStyle = '#f0ece3';
  ctx.beginPath();
  ctx.moveTo(120, qy);
  ctx.lineTo(W - 120, qy);
  ctx.stroke();

  qy += 42;
  ctx.fillStyle = '#1c1917';
  ctx.font = `500 26px ${SERIF_STACK}`;
  for (const line of wrapLines(ctx, `「${input.closing}」`, W - 240).slice(0, 3)) {
    ctx.fillText(line, 120, qy);
    qy += 40;
  }

  // 8. Footer signature
  const fy = H - 76;
  ctx.fillStyle = '#78716c';
  ctx.font = `500 20px ${SANS_STACK}`;
  ctx.fillText('十万种人生体验馆 · 知乎过来人真实亲历参照', 84, fy);

  ctx.fillStyle = '#1772f6';
  ctx.font = `500 20px ${SANS_STACK}`;
  const rightFoot = '刘看山陪你走过这一程';
  const rfW = ctx.measureText(rightFoot).width;
  ctx.fillText(rightFoot, W - 84 - rfW, fy);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('图片生成失败'))),
      'image/png',
    ),
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `人生手记-${input.name}.png`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
