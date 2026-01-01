import { BookStatus } from '@/lib/type';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';

// Define the shape of the Google Books API response item
type GoogleBook = {
  id: string;
  volumeInfo: {
    title: string;
    authors?: string[];
    description?: string;
    imageLinks?: {
      thumbnail: string;
    };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

export default function AddBookScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GoogleBook[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // 1. Search Google Books API
  const searchBooks = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      // Searching specifically for books, max 10 results
      const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10`);
      const data = await response.json();
      setResults(data.items || []);
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch books');
    } finally {
      setLoading(false);
    }
  };

  // 2. Save to Supabase
  const addBookToShelf = async (book: GoogleBook) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Get the high-res image if possible, otherwise fallback
    const cover = book.volumeInfo.imageLinks?.thumbnail?.replace('http:', 'https:') || null;
    
    // Find ISBN-13 if available
    const isbnObj = book.volumeInfo.industryIdentifiers?.find(id => id.type === 'ISBN_13');
    const isbn = isbnObj ? isbnObj.identifier : null;

    const { error } = await supabase.from('books').insert({
      owner_id: user.id,
      title: book.volumeInfo.title,
      author: book.volumeInfo.authors?.[0] || 'Unknown',
      description: book.volumeInfo.description || '',
      cover_url: cover,
      isbn: isbn,
      status: BookStatus.AVAILABLE, // Default status
    });

    if (error) {
      console.error(error);
      Alert.alert('Error', error.message);
    } else {
      Alert.alert('Success', 'Book added to your library!');
      // Optional: Clear search or navigate away
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.input}
          placeholder="Search by Title or ISBN..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={searchBooks}
        />
        <TouchableOpacity style={styles.searchButton} onPress={searchBooks}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Search</Text>}
        </TouchableOpacity>
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.bookItem}>
            {item.volumeInfo.imageLinks?.thumbnail && (
              <Image 
                source={{ uri: item.volumeInfo.imageLinks.thumbnail.replace('http:', 'https:') }} 
                style={styles.cover} 
              />
            )}
            <View style={styles.info}>
              <Text style={styles.title} numberOfLines={2}>{item.volumeInfo.title}</Text>
              <Text style={styles.author}>{item.volumeInfo.authors?.join(', ')}</Text>
              <TouchableOpacity 
                style={styles.addButton} 
                onPress={() => addBookToShelf(item)}
              >
                <Text style={styles.addButtonText}>+ Add to Shelf</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  searchContainer: { flexDirection: 'row', padding: 16, gap: 10 },
  input: { flex: 1, height: 50, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 16, backgroundColor: '#fafafa' },
  searchButton: { width: 80, backgroundColor: '#000', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold' },
  list: { padding: 16 },
  bookItem: { flexDirection: 'row', marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 20 },
  cover: { width: 70, height: 105, borderRadius: 4, backgroundColor: '#eee' },
  info: { flex: 1, marginLeft: 16, justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  author: { fontSize: 14, color: '#666', marginBottom: 12 },
  addButton: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: '#000' },
  addButtonText: { fontSize: 12, fontWeight: '600' },
});