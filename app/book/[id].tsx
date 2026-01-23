import { useAuth } from '@/context/AuthContext';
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
  const [hasRequested, setHasRequested] = useState(false);
  const { isGuest } = useAuth();

  const router = useRouter();

  const navigation = useNavigation();

  useEffect(() => {
    if (id) fetchBookDetails();
  }, [id]);

  const fetchBookDetails = async () => {
    const { data: { user } } = await supabase.auth.getUser();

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
    
    if (user) {
      const { data: existingTx } = await supabase
        .from('transactions')
        .select('id')
        .eq('book_id', id)
        .eq('borrower_id', user.id)
        .eq('status', 'pending')
        .maybeSingle(); // Returns null if not found, instead of error

      if (existingTx) {
        setHasRequested(true);
      }
    }
    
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

  const getHighResCover = (url: string) => {
    if (!url) return '';
    // Remove "zoom=1" and replace with "zoom=0" (High Res)
    // Sometimes removing the zoom param entirely works better for strict "original" size
    return url.replace('&zoom=1', '&zoom=1');
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color="#000"/></View>;
  if (!book) return <View style={styles.center}><Text>Book not found</Text></View>;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Cover Image */}
        <Image source={{ uri: getHighResCover(book.cover_url) }} style={styles.cover} resizeMode="contain" />
        
        <View style={styles.content}>
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.author}>{book.author}</Text>

          {/* --- NEW: OWNER SECTION --- */}
          <View style={{ paddingRight: 10 }}>

          <View style={styles.ownerContainer}>
            <Ionicons name="person-circle-outline" size={20} color="#555" />
            <Text style={styles.ownerText}>
              Listed by <Text style={{fontWeight: 'bold'}}>{book.profiles?.full_name || 'Library User'}</Text>
            </Text>
          </View>
          <View style={styles.ownerContainer}>
            <Ionicons name="location" size={20} color="#555" />
            
            {locations.length === 0 ? 
            (
              <Text style={styles.infoText}>Owner hasn't listed specific locations. Coordinate in chat.</Text>
            ) : 
              (
              <Text style={styles.ownerText}>
                <Text style={{fontWeight: 'bold'}}>{locations?.[0].name} - {locations?.[0].availability}</Text>
              </Text>
            )}
          </View>
          </View>
          
          <View style={styles.divider} />
          
          <Text style={styles.sectionHeader}>Description</Text>
          <Text style={styles.description}>{book.description || 'No description provided.'}</Text>
        </View>
      </ScrollView>

      {/* Footer Button */}
      {!isGuest && (
        <View style={styles.footer}>
          <TouchableOpacity style={[styles.button, hasRequested && styles.disabledText]} onPress={handleRequest} disabled={hasRequested}>
            <Text style={styles.buttonText}>{hasRequested ? 'Request Pending' : 'Request to Borrow'}</Text>
          </TouchableOpacity>
        </View>
      )}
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
  ownerContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5 },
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
  disabledText: { backgroundColor: '#888' },
});