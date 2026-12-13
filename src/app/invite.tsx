// SPDX-License-Identifier: GPL-3.0-or-later
import { router } from 'expo-router';

import { Screen } from '@/ui';
import { Invite } from '@/ui/Invite';

export default function InviteScreen() {
  return (
    <Screen>
      <Invite onSent={() => (router.canGoBack() ? router.back() : router.replace('/friends'))} />
    </Screen>
  );
}
