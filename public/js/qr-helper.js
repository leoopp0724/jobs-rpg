import { qrcode } from './vendor-qrcode.mjs';

export function buildQrCanvas(urlText, sizePx = 240, fg = '#202326', bg = '#FFFFFF') {
  const qr = qrcode(0, 'M');
  qr.addData(urlText);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 2;
  const total = count + quiet * 2;
  const scale = Math.max(2, Math.floor(sizePx / total));
  const realSize = total * scale;

  const c = document.createElement('canvas');
  c.width = realSize;
  c.height = realSize;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, realSize, realSize);
  ctx.fillStyle = fg;

  for (let r = 0; r < count; r++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(r, col)) {
        ctx.fillRect((col + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
  return c;
}
