// SPDX-License-Identifier: GPL-3.0-or-later
// Browsers (above all Safari) have no QR reader of their own.
import jsQR from 'jsqr';

export async function readQr(uri: string): Promise<string | undefined> {
  const image = new Image();
  image.src = uri;
  await image.decode();
  // A phone screenshot is far bigger than needed.
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, width, height)?.data;
}
