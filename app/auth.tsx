import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform,
  ScrollView,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

// ==========================================
// 1. HELPER COMPONENTS (Day Selector)
// ==========================================
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DaySelector = ({ selected, onSelect }: { selected: string[], onSelect: (d: string[]) => void }) => {
  const toggleDay = (day: string) => {
    if (selected.includes(day)) {
      onSelect(selected.filter(d => d !== day));
    } else {
      onSelect([...selected, day]);
    }
  };

  return (
    <View style={styles.dayContainer}>
      {DAYS.map((day) => {
        const isActive = selected.includes(day);
        return (
          <TouchableOpacity 
            key={day} 
            style={[styles.dayBtn, isActive && styles.dayBtnActive]} 
            onPress={() => toggleDay(day)}
          >
            <Text style={[styles.dayText, isActive && styles.dayTextActive]}>
              {day[0]} 
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// ==========================================
// 2. SIGN IN FORM
// ==========================================
const SignInForm = ({ onSwitch }: { onSwitch: () => void }) => {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  

  const handleSignIn = async () => {
    if (!email || !password) {
      Alert.alert('Missing Fields', 'Please enter both email and password.');
      return;
    }

    setLoading(true);
    const { error, data } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) {
        Alert.alert('Login Failed', error.message);
        setLoading(false); // Only stop loading on error
        return;
    }

    if (data.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('status')
        .eq('id', data.user.id)
        .single();

      if (profile?.status === 'deleted') {
        await supabase.auth.signOut();
        Alert.alert("Login Failed", "Invalid login credentials.");
        setLoading(false);
        return;
      }
    }

    // 3. Success & Active
    // We keep loading(true) here so the button stays disabled 
    // while _layout.tsx handles the redirect to the Home screen.
    // ELSE: Do nothing! 
    // The RootLayout listener will see the login and redirect us automatically.
    // Keeping loading=true prevents the user from clicking again while redirecting.
  };

  return (
    <SafeAreaView style={styles.form}>
      <Text style={styles.headerTitle}>Welcome Back</Text>
      <Text style={styles.headerSubtitle}>Sign in to continue sharing.</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
        placeholderTextColor="#999"
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        placeholderTextColor="#999"
      />

      <TouchableOpacity style={styles.button} onPress={handleSignIn} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>Sign In</Text>}
      </TouchableOpacity>

      <TouchableOpacity onPress={onSwitch} style={styles.linkBtn}>
        <Text style={styles.linkText}>New here? Create an account</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

// ==========================================
// 3. SIGN UP FORM
// ==========================================
const SignUpForm = ({ onSwitch }: { onSwitch: () => void }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState(''); // Added Confirm Password
  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [timeSlot, setTimeSlot] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [betaCode, setBetaCode] = useState('');

  const REQUIRED_CODE = "BOOKBOOK2023";

  const handleSignUp = async () => {
    if (betaCode.trim().toUpperCase() !== REQUIRED_CODE) {
      Alert.alert('Access Denied', 'Invalid Beta Code. Please contact the admin for access.');
      return;
    }

    // 1. Validation (Same as before)
    if (!email || !password || !confirmPassword || !fullName || !address || !timeSlot || !contactInfo || selectedDays.length === 0) {
      Alert.alert('Missing Information', 'Please fill in all fields.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Password Error', 'Passwords do not match.');
      return;
    }

    setLoading(true);

    // 2. Prepare the Metadata
    const availabilityStr = `${selectedDays.join(', ')} @ ${timeSlot}`;

    // 3. Sign Up (Send EVERYTHING in one request)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { 
        data: { 
          full_name: fullName,
          address: address,
          availability: availabilityStr,
          contact_info: contactInfo,
        } 
      }
    });

    if (error) {
      Alert.alert('Sign Up Failed', error.message);
    } else {
      // If email confirmation is OFF (Auto-login):
       // Do nothing. RootLayout will handle redirect.
       
       // If email confirmation is ON:
       Alert.alert('Success', 'Account created! Please check your email.');
       onSwitch(); // Switch to Sign In view
    }
    
    setLoading(false);
  };

  return (
    <SafeAreaView style={styles.form}>
      <Text style={styles.headerTitle}>Create Account</Text>
      <Text style={styles.headerSubtitle}>Join the library community.</Text>

      {/* Identity Fields */}
      <TextInput
        style={styles.input}
        placeholder="Enter Beta Access Code"
        value={betaCode}
        onChangeText={setBetaCode}
        autoCapitalize="characters" // Auto caps for easier entry
        autoCorrect={false}
        placeholderTextColor="#999"
      />
      <TextInput placeholderTextColor="#999" style={styles.input} placeholder="Full Name" value={fullName} onChangeText={setFullName} />
      <TextInput placeholderTextColor="#999" style={styles.input} placeholder="Email" autoCapitalize="none" value={email} onChangeText={setEmail} />
      <TextInput placeholderTextColor="#999" style={styles.input} placeholder="Contact (Phone or Kakao ID)" autoCapitalize="none" value={contactInfo} onChangeText={setContactInfo} />
      <TextInput placeholderTextColor="#999" style={styles.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
      <TextInput placeholderTextColor="#999" style={styles.input} placeholder="Confirm Password" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />

      {/* Location Fields */}
      <View style={styles.extraSection}>
        <Text style={styles.sectionLabel}>Pickup Location</Text>
        <View style={styles.autocompleteContainer}>
          <TextInput 
            placeholderTextColor="#999"
            style={[styles.input, { marginTop: 5, marginBottom: 15, backgroundColor: '#fff' }]} 
            placeholder="Location (e.g. Metrotown)" 
            value={address} 
            onChangeText={setAddress} 
        />
        </View>

        <Text style={styles.sectionLabel}>Availability</Text>
        <DaySelector selected={selectedDays} onSelect={setSelectedDays} />
        
        <TextInput 
          placeholderTextColor="#999"
          style={[styles.input, { marginTop: 5, backgroundColor: '#fff' }]} 
          placeholder="Time (e.g. 7pm - 9pm)" 
          value={timeSlot} 
          onChangeText={setTimeSlot} 
        />
      </View>

      <TouchableOpacity style={styles.button} onPress={handleSignUp} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>Sign Up</Text>}
      </TouchableOpacity>

      <TouchableOpacity onPress={onSwitch} style={styles.linkBtn}>
        <Text style={styles.linkText}>Already have an account? Log In</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

// ==========================================
// 4. MAIN SCREEN (The Toggle)
// ==========================================
export default function AuthScreen() {
  const [view, setView] = useState<'signin' | 'signup'>('signin');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps='handled'>
        {view === 'signin' 
          ? <SignInForm onSwitch={() => setView('signup')} /> 
          : <SignUpForm onSwitch={() => setView('signin')} />
        }
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ==========================================
// 5. STYLES
// ==========================================
const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 24, justifyContent: 'center', backgroundColor: '#fff' },
  headerTitle: { fontSize: 32, fontWeight: 'bold', marginBottom: 8 },
  headerSubtitle: { fontSize: 16, color: 'gray', marginBottom: 30 },
  form: { gap: 15 },
  input: { height: 50, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 15, backgroundColor: '#fafafa', fontSize: 16 },
  
  // Extra Section
  extraSection: { padding: 15, backgroundColor: '#f9f9f9', borderRadius: 10, gap: 10 },
  sectionLabel: { fontSize: 14, fontWeight: 'bold', color: '#333' },
  
  // Day Selector
  dayContainer: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 5 },
  dayBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e0e0e0', justifyContent: 'center', alignItems: 'center' },
  dayBtnActive: { backgroundColor: '#000' },
  dayText: { fontSize: 12, fontWeight: '600', color: '#000' },
  dayTextActive: { color: '#fff' },

  // Places
  autocompleteContainer: { zIndex: 10 }, 
  placesInput: { height: 45, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 10, backgroundColor: '#fff' },

  // Buttons
  button: { backgroundColor: '#000', height: 50, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  linkBtn: { alignItems: 'center', marginTop: 10 },
  linkText: { textDecorationLine: 'underline', color: '#555' },
});