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
    // 1. Check if the saved session is actually valid
    const checkSession = async () => {
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      setInitialized(true);
    };

    checkSession();

    // 2. Listen for Auth Changes (Sign In / Sign Out)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      
      // If user is deleted from DB but app has session, this helps clear it
      if (!session) {
        await supabase.auth.signOut(); 
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!initialized) return;

    // 3. PROTECT THE ROUTES
    // Check where the user is trying to go
    const inAuthGroup = segments[0] === 'auth';

    if (session && inAuthGroup) {
      // If logged in, don't let them stay on Login screen
      router.replace('/(tabs)');
    } else if (!session && !inAuthGroup) {
      // If NOT logged in, kick them out of the App
      router.replace('/auth');
    }
  }, [session, initialized, segments]);

  // Show a spinner while we check the initial session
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