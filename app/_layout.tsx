import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { supabase } from '../lib/supabase';

export default function RootLayout() {
  const [session, setSession] = useState<any>(null);
  const [initialized, setInitialized] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    // 1. Initial Session Check
    const checkSession = async () => {
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      setInitialized(true);
    };

    checkSession();

    // 2. Continuous Listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!initialized) return;

    // 3. Navigation Logic
    const inAuthGroup = segments[0] === 'auth';

    if (session && inAuthGroup) {
      // User is logged in, but on the login screen -> Send to Tabs
      router.replace('/(tabs)');
    } else if (!session && !inAuthGroup) {
      // User is logged out, but inside the app -> Kick to Login
      // (The check !inAuthGroup prevents infinite loops on the login page)
      router.replace('/auth');
    }
  }, [session, initialized, segments]);

  if (!initialized) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth" options={{ headerShown: false }} />
      <Stack.Screen 
        name="book/[id]" 
        options={{ 
          title: 'Book Details',
          headerBackTitle: 'Back',
          headerTintColor: '#000',
        }} 
      />
    </Stack>
  );
}