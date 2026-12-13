// SPDX-License-Identifier: GPL-3.0-or-later
import { api } from '@/data';
import type { Friend, LogEntry } from '@/data/types';
import { badges, ranking } from '@/lib/stats';
import { useData } from '@/lib/useData';
import { Card, Screen, T } from '@/ui';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Ranking() {
  const [{ log, friends }] = useData<{ log: LogEntry[]; friends: Friend[] }>(load, { log: [], friends: [] });
  const ranks = ranking(log, friends);

  return (
    <Screen>
      <T big>Wer ist am meisten dabei?</T>
      {ranks.length === 0 && <T dim>Noch keine Freunde. Lade jemanden unter „Freunde“ ein.</T>}
      {ranks.map((r, i) => (
        <Card key={r.id}>
          <T big>{`${r.together ? (MEDALS[i] ?? `${i + 1}.`) : '·'} ${r.name}`}</T>
          <T dim>{r.together}× gemeinsam angestoßen</T>
        </Card>
      ))}

      <T big>Deine Abzeichen</T>
      {badges(log).map((b) => (
        <Card key={b.title}>
          <T big>{`${b.have >= b.need ? b.icon : '🔒'} ${b.title}`}</T>
          <T dim>{`${b.goal} · ${b.have}/${b.need}`}</T>
        </Card>
      ))}
      <T dim>Gezählt wird auf diesem Gerät: „Bin dabei“ von dir oder für dich. Die Trinkmenge zählt nicht.</T>
    </Screen>
  );
}

const load = async () => ({ log: await api.history(), friends: await api.friends() });
