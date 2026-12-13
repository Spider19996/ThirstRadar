// SPDX-License-Identifier: GPL-3.0-or-later
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { api } from '@/data';
import type { Profile } from '@/data/types';

/** undefined while loading, null when signed out. */
const Session = createContext<Profile | null | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>();
  useEffect(() => api.watchSession(setProfile), []);
  return <Session value={profile}>{children}</Session>;
}

export const useSession = () => useContext(Session);
