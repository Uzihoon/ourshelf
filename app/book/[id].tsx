import { Ionicons } from '@expo/vector-icons'; // Added for icons
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../../lib/supabase';

export default function BookDetailScreen() {
  const { id } = useLocalSearchParams();
  const [book, setBook] = useState<any>(null);
  const [locations, setLocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const navigation = useNavigation();

  useEffect(() => {
    if (id) fetchBookDetails();
  }, [id]);

  const fetchBookDetails = async () => {
    // 1. Fetch Book + Owner Profile
    // We explicitly ask for profiles(full_name) here
    const { data: bookData, error } = await supabase
      .from('books')
      .select('*, profiles(full_name, id)')
      .eq('id', id)
      .single();

    if (error) {
      Alert.alert('Error', 'Could not load book.');
      router.back();
      return;
    }
    setBook(bookData);

    navigation.setOptions({ title: bookData.title})

    // 2. Fetch Owner's Locations
    const { data: locData } = await supabase
      .from('locations')
      .select('*')
      .eq('user_id', bookData.owner_id);
    
    setLocations(locData || []);
    setLoading(false);
  };

  const handleRequest = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return; // Should handle not-logged-in state

    // Prevent requesting your own book
    if (user.id === book.owner_id) {
      Alert.alert('Oops', 'You cannot borrow your own book!');
      return;
    }

    const { error } = await supabase.from('transactions').insert({
      book_id: id,
      owner_id: book.owner_id,
      borrower_id: user.id,
      status: 'pending'
    });

    if (error) Alert.alert('Error', error.message);
    else Alert.alert('Success', 'Request sent!', [{ text: 'OK', onPress: () => router.back() }]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color="#000"/></View>;
  if (!book) return <View style={styles.center}><Text>Book not found</Text></View>;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Cover Image */}
        <Image source={{ uri: book.cover_url }} style={styles.cover} resizeMode="contain" />
        
        <View style={styles.content}>
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.author}>{book.author}</Text>

          {/* --- NEW: OWNER SECTION --- */}
          <View style={styles.ownerContainer}>
            <Ionicons name="person-circle-outline" size={20} color="#555" />
            <Text style={styles.ownerText}>
              Listed by <Text style={{fontWeight: 'bold'}}>{book.profiles?.full_name || 'Library User'}</Text>
            </Text>
          </View>
          
          <View style={styles.divider} />
          
          <Text style={styles.sectionHeader}>Description</Text>
          <Text style={styles.description}>{book.description || 'No description provided.'}</Text>

          <View style={styles.divider} />

          {/* PICKUP LOCATIONS (Kept as requested) */}
          <Text style={styles.sectionHeader}>Pickup Locations & Times</Text>
          {locations.length === 0 ? (
            <Text style={styles.infoText}>Owner hasn't listed specific locations. Coordinate in chat.</Text>
          ) : (
            locations.map(loc => (
              <View key={loc.id} style={styles.locCard}>
                <View style={styles.locRow}>
                  <Text style={styles.locName}>📍 {loc.name}</Text>
                </View>
                <View style={styles.locRow}>
                  <Text style={styles.locTime}>🕒 {loc.availability}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Footer Button */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.button} onPress={handleRequest}>
          <Text style={styles.buttonText}>Request to Borrow</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  cover: { width: '100%', height: 300, backgroundColor: '#f9f9f9', marginTop: 10 },
  content: { padding: 24 },
  
  // Text Styles
  title: { fontSize: 24, fontWeight: '800', marginBottom: 6 },
  author: { fontSize: 18, color: 'gray', marginBottom: 12 },
  
  // Owner Section (New)
  ownerContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  ownerText: { fontSize: 15, color: '#333' },

  divider: { height: 1, backgroundColor: '#eee', marginVertical: 24 },
  sectionHeader: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  description: { fontSize: 16, lineHeight: 24, color: '#444' },

  // Location Cards
  locCard: { backgroundColor: '#f5f5f5', padding: 16, borderRadius: 12, marginBottom: 10 },
  locRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  locName: { fontWeight: '600', fontSize: 15, color: '#000' },
  locTime: { color: '#555', fontSize: 14 },
  infoText: { color: 'gray', fontStyle: 'italic' },

  // Footer
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#eee' },
  button: { backgroundColor: '#000', height: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});