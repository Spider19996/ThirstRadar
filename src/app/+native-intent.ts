// SPDX-License-Identifier: GPL-3.0-or-later
// The Google sign-in returns to durstradar://auth. The data layer handles the code; the router stays put.
export const redirectSystemPath = ({ path }: { path: string }) => (/(^|\/\/|\/)auth(\?|#|$)/.test(path) ? '/' : path);
