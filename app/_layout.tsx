import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SplashScreen, Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

function RootNavigation() {
  const { session, isGuest, loading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    SplashScreen.hideAsync();
    const inAuthGroup = segments[0] === 'auth';

    if (!session && !isGuest && !inAuthGroup) {
      router.replace('/auth');
    } else if ((session || isGuest) && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, segments, loading, isGuest]);

  if (loading) {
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

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigation />
    </AuthProvider>
  )
}