/**
 * ICTC Photo v1.1.0 - Offline Image Processing, PDF & Event Gallery Utilities
 */

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải ảnh để xử lý'));
    img.src = src;
  });
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Smart local background removal via border-seeded flood fill + edge feathering.
 * Ideal for ID photos, product shots, logos, and clean-backdrop scenes without external models.
 */
export function removeBackgroundSmart(
  img: HTMLImageElement,
  tolerance = 36,
  feather = 14
): string {
  const maxDim = 2048;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D không khả dụng');
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Sample border reference colors (4 corners + mid-edges)
  const samples: Array<[number, number, number]> = [];
  const sampleCoords = [
    [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
    [Math.floor(w / 2), 0], [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)], [w - 1, Math.floor(h / 2)],
  ];
  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    samples.push([data[idx], data[idx + 1], data[idx + 2]]);
  }

  const distToBg = (idx: number): number => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    let minD = 999;
    for (let i = 0; i < samples.length; i++) {
      const dr = r - samples[i][0];
      const dg = g - samples[i][1];
      const db = b - samples[i][2];
      // Weighted perceptual distance
      const d = Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h); // 255 = pure bg, 0 = fg
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    const d = distToBg(pos * 4);
    if (d <= tolerance) {
      bgMask[pos] = 255;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  const softLimit = tolerance + Math.max(1, feather);
  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x + 1 < w ? pos + 1 : -1,
      y > 0 ? pos - w : -1,
      y + 1 < h ? pos + w : -1,
    ];
    for (let n = 0; n < 4; n++) {
      const np = neighbors[n];
      if (np < 0 || visited[np]) continue;
      visited[np] = 1;
      const d = distToBg(np * 4);
      if (d <= tolerance) {
        bgMask[np] = 255;
        queue[tail++] = np;
      } else if (d < softLimit) {
        const ratio = (softLimit - d) / (softLimit - tolerance);
        bgMask[np] = Math.round(ratio * 220);
      }
    }
  }

  for (let i = 0; i < w * h; i++) {
    if (bgMask[i] > 0) {
      const idx = i * 4 + 3;
      data[idx] = Math.max(0, Math.round(data[idx] * (1 - bgMask[i] / 255)));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Local Auto-Contrast & Unsharp Mask Sharpening to rescue blurry or underexposed photos.
 */
export function enhanceAndSharpenImage(
  img: HTMLImageElement,
  sharpness = 0.65,
  autoLight = 0.6
): string {
  const maxDim = 2560;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D không khả dụng');
  ctx.drawImage(img, 0, 0, w, h);

  const srcData = ctx.getImageData(0, 0, w, h);
  const src = srcData.data;

  // Step 1: Percentile auto-levels for balanced light/contrast
  if (autoLight > 0.01) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < src.length; i += 4) {
      const lum = Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
      hist[lum]++;
    }
    const total = w * h;
    const lowCut = total * 0.015;
    const highCut = total * 0.985;
    let acc = 0;
    let lo = 0;
    let hi = 255;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= lowCut) { lo = i; break; }
    }
    acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= highCut) { hi = i; break; }
    }
    const range = Math.max(16, hi - lo);
    for (let i = 0; i < src.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = src[i + c];
        const stretched = Math.min(255, Math.max(0, ((v - lo) * 255) / range));
        // Gentle shadow lift + blend
        const lifted = Math.pow(stretched / 255, 0.92) * 255;
        src[i + c] = Math.round(v * (1 - autoLight) + lifted * autoLight);
      }
    }
  }

  // Step 2: 3x3 Unsharp Mask sharpening
  if (sharpness > 0.01) {
    const copy = new Uint8ClampedArray(src);
    const amount = sharpness * 1.4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const blur = (
            copy[idx - 4 + c] + copy[idx + 4 + c] +
            copy[idx - w * 4 + c] + copy[idx + w * 4 + c] +
            center * 2
          ) / 6;
          const sharpened = center + (center - blur) * amount;
          src[idx + c] = Math.min(255, Math.max(0, Math.round(sharpened)));
        }
      }
    }
  }

  ctx.putImageData(srcData, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.94);
}

export interface WatermarkOptions {
  text: string;
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'center' | 'tile';
  opacity: number; // 0.1..1
  maxDimension: number; // 0 = original
  format: 'image/jpeg' | 'image/png' | 'image/webp';
  quality: number; // 0.5..1
  logoImg?: HTMLImageElement | null;
}

export function applyWatermarkAndResize(
  img: HTMLImageElement,
  opts: WatermarkOptions
): { dataUrl: string; width: number; height: number } {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = opts.maxDimension > 0
    ? Math.min(1, opts.maxDimension / Math.max(srcW, srcH))
    : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D không khả dụng');

  if (opts.format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  const text = (opts.text || '').trim();
  if (text || opts.logoImg) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.08, opts.opacity));
    const fontSize = Math.max(16, Math.round(Math.min(w, h) * 0.036));
    ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.25));
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;

    const pad = Math.max(16, Math.round(Math.min(w, h) * 0.03));
    const logoSize = opts.logoImg ? Math.round(fontSize * 1.35) : 0;
    const textWidth = text ? ctx.measureText(text).width : 0;
    const blockW = (logoSize ? logoSize + (text ? 10 : 0) : 0) + textWidth;
    const blockH = Math.max(logoSize, fontSize);

    const drawStamp = (x: number, y: number) => {
      let curX = x;
      if (opts.logoImg) {
        ctx.drawImage(opts.logoImg, curX, y, logoSize, logoSize);
        curX += logoSize + 10;
      }
      if (text) {
        ctx.textBaseline = 'middle';
        ctx.fillText(text, curX, y + blockH / 2);
      }
    };

    if (opts.position === 'tile') {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      const stepX = Math.max(blockW + 120, 260);
      const stepY = Math.max(blockH + 110, 180);
      for (let ty = -h; ty <= h; ty += stepY) {
        for (let tx = -w; tx <= w; tx += stepX) {
          drawStamp(tx, ty);
        }
      }
    } else if (opts.position === 'center') {
      drawStamp((w - blockW) / 2, (h - blockH) / 2);
    } else if (opts.position === 'bottom-left') {
      drawStamp(pad, h - blockH - pad);
    } else if (opts.position === 'top-right') {
      drawStamp(w - blockW - pad, pad);
    } else {
      drawStamp(w - blockW - pad, h - blockH - pad);
    }
    ctx.restore();
  }

  return {
    dataUrl: canvas.toDataURL(opts.format, opts.quality),
    width: w,
    height: h,
  };
}

/**
 * Pure TypeScript PDF 1.4 writer embedding JPEG images cleanly onto A4 pages.
 */
export function buildPdfFromJpegs(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object numbering:
  // 1 = Catalog, 2 = Pages
  // For each page i (0..N-1):
  //   imgObj     = 3 + i*3
  //   contentObj = 4 + i*3
  //   pageObj    = 5 + i*3
  const pageIds: number[] = [];
  for (let i = 0; i < pages.length; i++) pageIds.push(5 + i * 3);

  // Obj 1: Catalog
  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(byteLen);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 28;

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;

    const landscape = p.width > p.height;
    const pageW = landscape ? A4_H : A4_W;
    const pageH = landscape ? A4_W : A4_H;
    const availW = pageW - MARGIN * 2;
    const availH = pageH - MARGIN * 2;
    const scale = Math.min(availW / p.width, availH / p.height);
    const drawW = (p.width * scale).toFixed(2);
    const drawH = (p.height * scale).toFixed(2);
    const drawX = ((pageW - p.width * scale) / 2).toFixed(2);
    const drawY = ((pageH - p.height * scale) / 2).toFixed(2);

    // Image XObject
    offsets.push(byteLen);
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Content Stream
    const streamStr = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(streamStr);
    offsets.push(byteLen);
    pushStr(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('endstream\nendobj\n');

    // Page Object
    offsets.push(byteLen);
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  }

  const xrefOffset = byteLen;
  const totalObjs = offsets.length;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const merged = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return merged;
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildEventHtmlReport(
  title: string,
  subtitle: string,
  items: Array<{ name: string; caption: string; dataUrl: string }>
): string {
  const safeTitle = escapeHtml(title || 'Báo cáo Hình ảnh Sự kiện');
  const safeSub = escapeHtml(subtitle || `Tạo bởi ICTC Photo · ${new Date().toLocaleDateString('vi-VN')}`);
  const cards = items
    .map(
      (item, idx) => `
      <figure class="card" onclick="openLightbox(${idx})">
        <div class="thumb-wrap"><img src="${item.dataUrl}" alt="${escapeHtml(item.name)}" loading="lazy"/></div>
        <figcaption>
          <div class="cap-title">${escapeHtml(item.caption || item.name)}</div>
          <div class="cap-sub">${escapeHtml(item.name)}</div>
        </figcaption>
      </figure>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${safeTitle} — ICTC Photo</title>
<style>
  :root { --bg:#0b1120; --card:#131c31; --text:#e2e8f0; --muted:#94a3b8; --accent:#38bdf8; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:"Segoe UI",system-ui,sans-serif; background:var(--bg); color:var(--text); }
  header { padding:32px 24px 16px; max-width:1280px; margin:0 auto; border-bottom:1px solid rgba(255,255,255,.08); }
  h1 { margin:0 0 8px; font-size:28px; color:#fff; }
  .sub { color:var(--muted); font-size:14px; }
  .grid { max-width:1280px; margin:24px auto 48px; padding:0 24px; display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:18px; }
  .card { margin:0; background:var(--card); border-radius:14px; overflow:hidden; border:1px solid rgba(255,255,255,.08); cursor:pointer; transition:transform .18s ease, border-color .18s ease; }
  .card:hover { transform:translateY(-3px); border-color:var(--accent); }
  .thumb-wrap { aspect-ratio:4/3; background:#020617; overflow:hidden; display:flex; align-items:center; justify-content:center; }
  .thumb-wrap img { width:100%; height:100%; object-fit:cover; display:block; }
  figcaption { padding:12px 14px; }
  .cap-title { font-size:14px; font-weight:600; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .cap-sub { font-size:12px; color:var(--muted); margin-top:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  footer { text-align:center; padding:24px; color:var(--muted); font-size:12px; border-top:1px solid rgba(255,255,255,.06); }
  #lb { position:fixed; inset:0; background:rgba(2,6,23,.94); display:none; align-items:center; justify-content:center; flex-direction:column; z-index:99; padding:24px; }
  #lb.open { display:flex; }
  #lb img { max-width:92vw; max-height:80vh; border-radius:8px; box-shadow:0 20px 60px rgba(0,0,0,.6); }
  #lb-cap { margin-top:14px; font-size:15px; color:#f1f5f9; }
  .lb-btn { position:fixed; top:20px; right:24px; background:rgba(255,255,255,.12); border:0; color:#fff; width:40px; height:40px; border-radius:999px; font-size:18px; cursor:pointer; }
</style>
</head>
<body>
  <header>
    <h1>${safeTitle}</h1>
    <div class="sub">${safeSub} · ${items.length} ảnh</div>
  </header>
  <main class="grid">${cards}</main>
  <footer>Xuất từ ICTC Photo — Trình xem & quản lý ảnh PC</footer>
  <div id="lb" onclick="closeLightbox()">
    <button class="lb-btn" onclick="closeLightbox()">✕</button>
    <img id="lb-img" onclick="event.stopPropagation()"/>
    <div id="lb-cap"></div>
  </div>
  <script>
    const cards = Array.from(document.querySelectorAll('.card'));
    const lb = document.getElementById('lb');
    const lbImg = document.getElementById('lb-img');
    const lbCap = document.getElementById('lb-cap');
    function openLightbox(i){ const c = cards[i]; lbImg.src = c.querySelector('img').src; lbCap.textContent = c.querySelector('.cap-title').textContent; lb.classList.add('open'); }
    function closeLightbox(){ lb.classList.remove('open'); }
    document.addEventListener('keydown', e => { if(e.key==='Escape') closeLightbox(); });
  </script>
</body>
</html>`;
}
