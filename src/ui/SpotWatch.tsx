// SPDX-License-Identifier: GPL-3.0-or-later
// Reminds you when you arrive at one of your places. A web app only learns where you are while it
// is open, so this looks when you open it and once a minute while you keep it open.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';

import { api } from '@/data';
import { enterSpots, type Spot } from '@/lib/geo';
import { t } from '@/lib/i18n';
import { addSip, getInside, getSpots, setInside } from '@/lib/prefs';
import { playSound } from '@/lib/sounds';
import { confirm } from '.';

async function announce(spot: Spot) {
  // Already out: nothing to remind you of.
  if ((await api.activeCheckins()).some((c) => c.mine)) return;
  const drink = (await AsyncStorage.getItem('usualDrink')) || 'Bier';
  const hours = Number(await AsyncStorage.getItem('visibleHours')) || 2;
  confirm(
    t('Du bist bei {name}', { name: spot.name }),
    t('Möchtest du deinen Freunden Bescheid sagen?'),
    `🍻 ${t(drink)} · ${t('Bescheid sagen')}`,
    async () => {
      playSound();
      await api.checkIn({ drink, place: spot.name, position: { lat: spot.lat, lng: spot.lng }, hours });
      await addSip(drink);
    },
  );
}

export function SpotWatch() {
  useEffect(() => {
    const look = async () => {
      const spots = await getSpots();
      if (document.hidden || !spots.length) return;
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          // Too vague to tell whether you are there.
          if (coords.accuracy > 200) return;
          const { inside, entered } = enterSpots(spots, await getInside(), { lat: coords.latitude, lng: coords.longitude });
          await setInside(inside);
          if (entered[0]) await announce(entered[0]).catch(console.warn);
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
  return null;
}
