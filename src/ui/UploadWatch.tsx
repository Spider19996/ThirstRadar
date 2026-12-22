// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { useUploader } from '@/lib/uploads';
import { notice } from '.';

const failed = () => notice(t('Ein Bild konnte noch nicht gesendet werden. Die App versucht es weiter.'));

export function UploadWatch({ owner }: { owner: string }) {
  useUploader(owner, failed);
  return null;
}
