// SPDX-License-Identifier: GPL-3.0-or-later
// Browsers cannot watch the location in the background.
import type { Position } from '@/data/types';

export const supported = false;

export const isEnabled = async () => false;
export const verify = async () => {};
export const setEnabled = async (_on: boolean) => {};
export const stop = async () => {};
export const watch = async (_checkinId: string, _at: Position) => {};
