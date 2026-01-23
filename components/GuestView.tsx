import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function GuestView({ message }: { message: string }) {
  const router = useRouter();
  const { exitGuestMode } = useAuth();

  const handleLogin = () => {
    exitGuestMode();
    router.push('/auth')
  }

  return (
    <View style={styles.container}>
      <Text style={styles.emoji}>🔒</Text>
      <Text style={styles.title}>Account Required</Text>
      <Text style={styles.subtitle}>{message}</Text>
      
      <TouchableOpacity 
        style={styles.button} 
        onPress={handleLogin} // Send them to Login
      >
        <Text style={styles.buttonText}>Sign In / Sign Up</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#fff' },
  emoji: { fontSize: 50, marginBottom: 20 },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30 },
  button: { backgroundColor: '#007AFF', paddingHorizontal: 30, paddingVertical: 15, borderRadius: 25 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});