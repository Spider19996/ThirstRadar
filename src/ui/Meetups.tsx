// SPDX-License-Identifier: GPL-3.0-or-later
// Plans with a time, as a card on the first page: who invites, when, where, and who says yes.
import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { api } from '@/data';
import type { Meetup, RsvpKind } from '@/data/types';
import { addToCalendar } from '@/lib/calendar';
import { navigateTo } from '@/lib/device';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Card, Chip, confirm, T, useColors } from '.';

const load = () => api.meetups();
const ANSWERS: [RsvpKind, string][] = [['yes', '✓ Ich komme'], ['maybe', '🤔 Vielleicht'], ['no', '✕ Nein']];
const ICON: Record<RsvpKind, string> = { yes: '✓', maybe: '🤔', no: '✕' };
const when = (at: number) => new Date(at).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Meetups() {
  const [list, reload] = useData<Meetup[]>(load, []);
  const colors = useColors();
  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };
  return (
    <>
      <View testID="tour-plans" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T big>{t('📅 Verabredungen')}</T>
        </View>
        <Chip testID="tour-plan-add" icon="➕" label={t('Verabreden')} onPress={() => router.push('/meetup' as Href)} />
      </View>
      {list.length === 0 && <T dim>{t('Noch nichts geplant. Lade deine Freunde zu etwas mit Uhrzeit ein.')}</T>}
      {list.map((m) => {
        const mine = m.rsvps.find((r) => r.mine)?.kind;
        return (
          <Card key={m.key}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{m.title}</Text>
            <Text style={{ color: colors.dim, fontSize: 13 }}>{[when(m.startsAt), m.place && `📍 ${m.place}`, m.mine ? t('von dir') : t('von {name}', { name: m.hostName })].filter(Boolean).join(' · ')}</Text>
            {m.rsvps.length > 0 && (
              <Text style={{ color: colors.text, fontSize: 14 }}>{m.rsvps.map((r) => `${ICON[r.kind]} ${r.mine ? t('Du') : r.name}`).join('  ')}</Text>
            )}
            <View testID="tour-rsvp" style={{ flexDirection: 'row', gap: 6 }}>
              {ANSWERS.map(([kind, label]) => (
                <Chip key={kind} wide label={t(label)} selected={mine === kind} onPress={() => act(api.rsvp(m.key, mine === kind ? null : kind))} />
              ))}
            </View>
            {/* Short, side by side, and the same height. */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {!!m.place && (
                <Chip wide icon="🗺️" label={t('Route')} onPress={() => (m.position ? navigateTo(m.position) : window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.place ?? '')}`, '_blank', 'noopener'))} />
              )}
              <Chip wide testID="tour-cal" icon="📅" label={t('In Kalender eintragen')} onPress={() => addToCalendar(m, t('{title} beginnt in einer Stunde', { title: m.title }))} />
              {m.mine && <Chip wide icon="✏️" label={t('Ändern')} onPress={() => router.push({ pathname: '/meetup', params: { key: m.key } } as Href)} />}
              {m.mine && (
                <Chip
                  wide
                  icon="🗑️"
                  label={t('Absagen')}
                  onPress={() => confirm(t('Verabredung absagen?'), t('Sie verschwindet bei allen Freunden.'), t('Absagen'), () => act(api.cancelMeetup(m.key)))}
                />
              )}
            </View>
          </Card>
        );
      })}
    </>
  );
}
