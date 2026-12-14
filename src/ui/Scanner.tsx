// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';

import { Button, T } from '.';

/** Reads one QR code. The camera only runs while this is on screen. */
export function Scanner({ onCode }: { onCode: (value: string) => void }) {
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);

  if (!permission) return null;
  if (!permission.granted)
    return (
      <>
        <T dim>{t('Zum Scannen braucht die App die Kamera.')}</T>
        <Button title={t('Kamera erlauben')} onPress={request} />
      </>
    );
  return (
    <CameraView
      style={{ height: 280, borderRadius: 12, overflow: 'hidden' }}
      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={({ data }) => {
        if (done.current) return;
        done.current = true;
        onCode(data);
      }}
    />
  );
}
