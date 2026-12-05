import type { LifeState } from '@/engine';

/** Only explicit display fields enter the canvas; no state serialization or DOM capture. */
export async function downloadShareCard(input: {
  name: string;
  details: string[];
  texture: string;
  closing: string;
  yearly: LifeState['yearly'];
  finalAge: number;
}) {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1500;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法生成图片');
  ctx.fillStyle = '#faf8f4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1c1917';
  let y = 100;
  function text(value: string, size: number) {
    ctx!.font = `${size}px sans-serif`;
    let line = '';
    for (const char of value) {
      if (char === '\n' || ctx!.measureText(line + char).width > 900) {
        ctx!.fillText(line, 90, y);
        y += size * 1.6;
        line = char === '\n' ? '' : char;
      } else line += char;
    }
    if (line) { ctx!.fillText(line, 90, y); y += size * 1.6; }
    y += 20;
  }
  text('十万种人生体验馆 · 人生手记', 30);
  text(input.name, 52);
  text(`18 — ${input.finalAge} 岁`, 30);
  text(input.details.join(' · '), 26);
  text('一格一年 · 颜色记录当年的心态', 24);
  const mapY = y;
  input.yearly.forEach((entry, index) => {
    ctx.fillStyle = `hsl(210 60% ${88 - entry.stats.mood * 0.45}%)`;
    ctx.fillRect(90 + (index % 11) * 80, mapY + Math.floor(index / 11) * 76, 62, 48);
    ctx.fillStyle = '#57534e';
    ctx.font = '18px sans-serif';
    ctx.fillText(String(entry.age), 105 + (index % 11) * 80, mapY + Math.floor(index / 11) * 76 + 67);
  });
  y += Math.ceil(input.yearly.length / 11) * 76 + 50;
  ctx.fillStyle = '#1c1917';
  text(`人生纹理：${input.texture}`, 34);
  text(input.closing, 28);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    (value) => value ? resolve(value) : reject(new Error('图片生成失败')), 'image/png'));
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '人生手记分享卡.png';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
