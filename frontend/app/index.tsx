import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { storage } from '@/src/utils/storage';
import { useAuth } from '@/src/auth';
import { registerForPush } from '@/src/push';
import { AnimatedSplash } from '@/src/components/AnimatedSplash';

export default function Index() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    if (loading || !splashDone) return;
    (async () => {
      if (user) {
        const done = await storage.getItem<boolean>('onboarding_done', false);
        if (!done) router.replace('/onboarding');
        else router.replace('/(tabs)');
        // best-effort push registration
        registerForPush().catch(() => {});
      } else {
        router.replace('/(auth)/login');
      }
    })();
  }, [loading, user, splashDone, router]);

  return <AnimatedSplash onDone={() => setSplashDone(true)} />;
}
