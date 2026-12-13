// SPDX-License-Identifier: GPL-3.0-or-later
// Browsers cannot watch the location in the background.
import type { Position } from '@/data/types';

export const supported = false;
export const getHome = async (): Promise<Position | null> => null;
export const setHome = async (_: Position | null) => {};
export const isEnabled = async () => false;
export const setEnabled = async (_: boolean) => {};
export const stop = async () => {};
export const watch = async (_: string, __: Position) => {};
