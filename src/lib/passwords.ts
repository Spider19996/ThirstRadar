// SPDX-License-Identifier: GPL-3.0-or-later
// Keeping the secret key: in the browser's password manager and as a downloaded file.
import { t } from './i18n';

type Credentials = { new (data: { id: string; password: string; name: string }): Credential };

/** Chromium (Chrome, Vivaldi, Edge) can ask to save without a form; others say false here. */
export async function offerToSave(name: string, key: string) {
  const PasswordCredential = (window as { PasswordCredential?: Credentials }).PasswordCredential;
  if (!PasswordCredential) return false;
  await navigator.credentials.store(new PasswordCredential({ id: name, password: key, name }));
  return true;
}

/** A text file with the key in the downloads folder, as a second way back in. */
export function downloadKey(name: string, key: string) {
  const text = `${t('Sicherungsschlüssel für {name}. Niemandem zeigen: Wer ihn hat, ist du.', { name })}\n\n${key}\n`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.download = `durstradar-${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Lets the user pick a file and returns the key in it; never resolves if nothing is picked. */
export const keyFromFile = () =>
  new Promise<string>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,text/plain';
    input.onchange = async () => {
      const found = (await input.files![0].text()).match(/nsec1[0-9a-z]+/);
      if (found) resolve(found[0]);
      else reject(new Error(t('In der Datei steht kein Schlüssel.')));
    };
    input.click();
  });
