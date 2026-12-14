// SPDX-License-Identifier: GPL-3.0-or-later
// Reads a QR code with the camera. Not every browser can do that itself, hence jsqr.
import jsQR from 'jsqr';
import { useEffect, useRef } from 'react';

import { showError } from '.';

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  }, [onCode]);
  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let gone = false;
    const canvas = document.createElement('canvas');
    const look = () => {
      const v = video.current;
      if (!v?.videoWidth) return;
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(v, 0, 0);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
      if (!code) return;
      clearInterval(timer);
      found.current(code);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s;
        if (gone) return s.getTracks().forEach((track) => track.stop());
        video.current!.srcObject = s;
        timer = setInterval(look, 300);
      })
      .catch(showError);
    return () => {
      gone = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  return <video ref={video} autoPlay muted playsInline style={{ width: '100%', borderRadius: 16 }} />;
}
