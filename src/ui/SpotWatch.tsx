// SPDX-License-Identifier: GPL-3.0-or-later
// Reminds you when you arrive at one of your places. A web app only learns where you are while it
// is open, so this looks when you open it and once a minute while you keep it open.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';

import { api } from '@/data';
import { drinkIcon } from '@/lib/drinks';
import { enterSpots, meters, SPOT_RADIUS, type Spot } from '@/lib/geo';
import { fixedPosition } from '@/lib/device';
import { t } from '@/lib/i18n';
import { addSip, getHome, getInside, getSpots, setInside } from '@/lib/prefs';
import { playSound } from '@/lib/sounds';
import { Button, celebrate, T, useColors } from '.';
import { DrinkPicker } from './DrinkPicker';

async function announce(spot: Spot) {
  // Already out: nothing to remind you of.
  if ((await api.activeCheckins()).some((c) => c.mine)) return;
  arrive(spot);
}

let arrive: (spot: Spot, test?: boolean) => void = () => {};

/** For the developer menu: the question as on arriving, but nothing is sent or counted. */
export const testArrival = (spot: Spot) => arrive(spot, true);

/** Asks what you are having: nothing is chosen for you, the last drink is often not the first of an evening. */
function Arrived({ spot, test, close }: { spot: Spot; test: boolean; close: () => void }) {
  const colors = useColors();
  const [drink, setDrink] = useState('');
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: '#0009' }}>
        <View style={{ width: '100%', maxWidth: 420, maxHeight: '100%', borderRadius: 20, backgroundColor: colors.card, padding: 16, gap: 10 }}>
          <T big>{t('Du bist bei {name}', { name: spot.name })}</T>
          <T dim>{test ? t('Nur ein Test: Es wird nichts gesendet oder gespeichert.') : t('Was trinkst du? Dann erfahren es deine Freunde.')}</T>
          <ScrollView style={{ flexShrink: 1, flexGrow: 0, backgroundColor: colors.bg, borderRadius: 14 }} contentContainerStyle={{ gap: 8, padding: 8 }}>
            <DrinkPicker compact value={drink} onChange={setDrink} />
          </ScrollView>
          {drink ? (
            <Button
              title={`${drinkIcon(drink)} ${t(drink)} · ${t('Bescheid sagen')}`}
              onPress={async () => {
                playSound();
                if (test) {
                  celebrate(drinkIcon(drink), t('Test: Hier würden deine Freunde Bescheid bekommen.'));
                  close();
                  return;
                }
                const hours = Number(await AsyncStorage.getItem('visibleHours')) || 2;
                await api.checkIn({ drink, place: spot.name, position: { lat: spot.lat, lng: spot.lng }, hours });
                celebrate(drinkIcon(drink));
                close();
                await addSip(drink);
                await AsyncStorage.setItem('usualDrink', drink);
              }}
            />
          ) : (
            <T dim>{t('Wähle oben ein Getränk.')}</T>
          )}
          <Button title={t('Abbrechen')} secondary onPress={close} />
        </View>
      </View>
    </Modal>
  );
}

export function SpotWatch() {
  const [asked, setAsked] = useState<{ spot: Spot; test: boolean }>();
  useEffect(() => {
    arrive = (spot, test = false) => setAsked({ spot, test });
    return () => void (arrive = () => {});
  }, []);
  useEffect(() => {
    const look = async () => {
      const spots = await getSpots();
      // A device with a fixed address never arrives anywhere.
      if (document.hidden || !spots.length || (await fixedPosition())) return;
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          // Too vague to tell whether you are there.
          if (coords.accuracy > 200) return;
          const { inside, entered } = enterSpots(spots, await getInside(), { lat: coords.latitude, lng: coords.longitude });
          await setInside(inside);
          // Never at home, also not for a place of yours next to it.
          const home = await getHome();
          const away = entered.find((s) => !home || meters(s, home) > SPOT_RADIUS);
          if (away) await announce(away).catch(console.warn);
        },
        console.warn,
        { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
      );
    };
    look();
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return asked ? <Arrived spot={asked.spot} test={asked.test} close={() => setAsked(undefined)} /> : null;
}
