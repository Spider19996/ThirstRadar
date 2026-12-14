// SPDX-License-Identifier: GPL-3.0-or-later
import { Platform, useWindowDimensions } from 'react-native';

/** A desktop browser or a tablet held sideways: room for a sidebar. */
export const useWide = () => useWindowDimensions().width >= 900 && Platform.OS === 'web';
/** How wide the column of content may get. */
export const useContentWidth = () => (useWide() ? 760 : 600);
