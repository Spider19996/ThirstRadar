// SPDX-License-Identifier: GPL-3.0-or-later
export function Map({ html }: { html: string }) {
  return <iframe title="Karte" srcDoc={html} sandbox="allow-scripts allow-same-origin" style={{ flex: 1, border: 0 }} />;
}
