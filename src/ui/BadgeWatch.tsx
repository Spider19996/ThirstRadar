// SPDX-License-Identifier: GPL-3.0-or-later
// Says when a badge was gained or lost. A lost one comes off your name by itself.
import { useEffect } from 'react';

import { api } from '@/data';
import { badges } from '@/lib/badges';
import { badgeInput, getEarned, pastDates, setEarned } from '@/lib/badgeState';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { notice } from '.';

export function BadgeWatch() {
  const me = useSession()!;
  useEffect(() => {
    let busy = false;
    const look = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const { log, home, facts } = await badgeInput(me);
        const all = badges(log, home, facts);
        const have = all.filter((b) => b.have >= b.need);
        const icons = have.map((b) => b.icon);
        const before = await getEarned();
        const earned = before ? { ...before } : pastDates(log, home, icons);
        const gained = have.filter((b) => before && !before[b.icon]);
        const lost = all.filter((b) => before?.[b.icon] && b.have < b.need);
        for (const b of gained) earned[b.icon] = Date.now();
        for (const b of lost) delete earned[b.icon];
        if (!before || gained.length || lost.length) {
          await setEarned(earned);
          api.syncSettings().catch(console.warn);
        }
        const off = lost.some((b) => me.badges.includes(b.icon));
        if (off) await api.setBadges([]);
        await api.setUnlocked(icons);
        const news = [
          ...gained.map((b) => t('🎉 Neues Abzeichen: {name}', { name: `${b.icon} ${b.title}` })),
          ...lost.map((b) => t('💨 Abzeichen verloren: {name}', { name: `${b.icon} ${b.title}` })),
          ...(off ? [t('Du trägst es nicht mehr am Namen.')] : []),
        ];
        if (news.length) notice(news.join('\n'));
      } catch (error) {
        console.warn(error);
      } finally {
        busy = false;
      }
    };
    look();
    const timer = setInterval(look, 30_000);
    return () => clearInterval(timer);
  }, [me]);
  return null;
}
