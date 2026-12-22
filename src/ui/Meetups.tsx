// SPDX-License-Identifier: GPL-3.0-or-later
// Plans with a time, as a card on the first page: who invites, when, where, and who says yes.
import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { api } from '@/data';
import type { Meetup, RsvpKind } from '@/data/types';
import { addToCalendar } from '@/lib/calendar';
import { navigateTo } from '@/lib/device';
import { t } from '@/lib/i18n';
import { dateTime } from '@/lib/dates';
import { useData } from '@/lib/useData';
import { Card, Chip, confirm, useColors } from '.';
import { Frame } from './Frame';
import { Loading, useLooking } from './Loading';

const load = () => api.meetups();
const ANSWERS: [RsvpKind, string][] = [['yes', '✓ Komme'], ['maybe', '🤔 Vielleicht'], ['no', '❌ Nein']];
const ICON: Record<RsvpKind, string> = { yes: '✓', maybe: '🤔', no: '❌' };
export function Meetups() {
  const [list, reload] = useData<Meetup[]>(load, []);
  const looking = useLooking();
  const colors = useColors();
  const act = async (p: Promise<void>) => {
    await p;
    await reload();
  };
  return (
    <>
      {list.length === 0 && (looking ? <Loading text={t('Lädt …')} /> : (
        <Frame title={`📅 ${t('Verabredungen')}`}>
          <Card tight>
            <Text style={{ color: colors.text, fontSize: 14, textAlign: 'center', padding: 6 }}>{t('Noch nichts geplant. Lade deine Freunde zu etwas mit Uhrzeit ein.')}</Text>
          </Card>
        </Frame>
      ))}
      {list.map((m) => {
        const mine = m.rsvps.find((r) => r.mine)?.kind;
        return (
          // Built like the cards of who is out: the time on the line, the plan in a card, the buttons below it.
          <Frame key={m.key} title={`📅 ${dateTime(m.startsAt)}`}>
            <Card tight>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 24 }}>🍻</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{m.title}</Text>
                  <Text style={{ color: colors.dim, fontSize: 14 }}>{[m.place && `📍 ${m.place}`, m.mine ? t('von dir') : t('von {name}', { name: m.hostName })].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
              {m.rsvps.length > 0 && (
                <Text style={{ color: colors.text, fontSize: 14 }}>{m.rsvps.map((r) => `${ICON[r.kind]} ${r.mine ? t('Du') : r.name}`).join('  ')}</Text>
              )}
            </Card>
            <View testID="tour-rsvp" style={{ flexDirection: 'row', gap: 6 }}>
              {ANSWERS.map(([kind, label]) => (
                // A red cross would vanish on the red of a chosen no.
                <Chip key={kind} wide raised label={mine === 'no' && kind === 'no' ? t(label).replace('❌', '✕') : t(label)} selected={mine === kind} color={mine !== kind ? undefined : kind === 'yes' ? '#15803d' : kind === 'no' ? '#dc2626' : undefined} onPress={() => act(api.rsvp(m.key, mine === kind ? null : kind))} />
              ))}
            </View>
            {/* Short, side by side, and the same height. */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {!!m.place && (
                <Chip wide raised icon="🗺️" label={t('Route')} onPress={() => (m.position ? navigateTo(m.position) : window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.place ?? '')}`, '_blank', 'noopener'))} />
              )}
              <Chip wide raised testID="tour-cal" icon="📅" label={t('In Kalender eintragen')} onPress={() => addToCalendar(m, t('{title} beginnt in einer Stunde', { title: m.title }))} />
              {m.mine && <Chip wide raised icon="✏️" label={t('Ändern')} onPress={() => router.push({ pathname: '/meetup', params: { key: m.key } } as Href)} />}
              {m.mine && (
                <Chip
                  wide
                  raised
                  icon="❌"
                  label={t('Absagen')}
                  onPress={() => confirm(t('Verabredung absagen?'), t('Sie verschwindet bei allen Freunden.'), t('Absagen'), () => act(api.cancelMeetup(m.key)))}
                />
              )}
            </View>
          </Frame>
        );
      })}
    </>
  );
}
