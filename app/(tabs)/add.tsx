import GuestView from '@/components/GuestView';
import { useAuth } from '@/context/AuthContext';
import { BookStatus } from '@/lib/type';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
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

const NoResults = ({ query }: { query: string }) => (
  <View style={styles.centerContainer}>
    <Ionicons name="search-outline" size={64} color="#ccc" style={{ marginBottom: 10 }} />
    <Text style={styles.emptyTitle}>No matches found</Text>
    <Text style={styles.emptyText}>
      We couldn't find any books matching "{query}".
    </Text>
    <Text style={[styles.emptyText, { fontSize: 14 }]}>
      Try searching for the ISBN or a shorter keyword.
    </Text>
  </View>
);

const InitialState = () => (
  <View style={styles.emptyContainer}>
    <View style={styles.iconCircle}>
      <Ionicons name="library-outline" size={64} color="#000" />
    </View>
    <Text style={styles.emptyTitle}>Share Your Shelf</Text>
    <Text style={styles.emptyText}>
      Search by title, author, or ISBN to add a book to the community library.
    </Text>
    
    {/* Optional: Simple Guidelines */}
    <View style={styles.tipContainer}>
      <View style={styles.tipRow}>
        <Ionicons name="checkmark-circle" size={16} color="green" />
        <Text style={styles.tipText}>Share books in good condition</Text>
      </View>
      <View style={styles.tipRow}>
        <Ionicons name="checkmark-circle" size={16} color="green" />
        <Text style={styles.tipText}>Meet in public places</Text>
      </View>
    </View>
  </View>
);

export default function AddBookScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GoogleBook[]>([]);
  const [loading, setLoading] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const { isGuest } = useAuth();

  const router = useRouter();

  // 1. Search Google Books API
  const searchBooks = async () => {
    if (!query.trim()) return;
    setIsEmpty(false);
    setLoading(true);
    try {
      // Searching specifically for books, max 10 results
      const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10&key=${process.env.GOOGLE_API_KEY}`);
      const data = await response.json();
      setResults(data.items || []);
      setIsEmpty(!data.items || data.items.length === 0);
    } catch (error) {
      console.log(error);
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

  useEffect(() => {
    if (isEmpty) {
      setIsEmpty(false);
    }
  }, [query])

  const content = useMemo(() => {
    if (isGuest) {
      return null;
    }

    if (loading) {
      return <ActivityIndicator size="large" color="#000" style={{ marginTop: 50 }}/>
    }

    if (!isEmpty && results.length === 0) {
      return <InitialState />
    }

    if (isEmpty) {
      return <NoResults query={query} />
    }

    return (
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
    )
  }, [results, loading, query, isEmpty]);

  if (isGuest) {
    return <GuestView message="Please log in to add books to the library." />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.searchContainer}>
        <TextInput
          placeholderTextColor="#999"
          style={styles.input}
          placeholder="Search by Title or ISBN..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={searchBooks}
          autoCapitalize="none"
        />
        <TouchableOpacity style={styles.searchButton} onPress={searchBooks}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Search</Text>}
        </TouchableOpacity>
      </View>
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingBottom: 20 },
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
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 40, // Push it down a bit
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: 'gray',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 30,
  },
  tipContainer: {
    alignSelf: 'stretch',
    backgroundColor: '#f9f9f9',
    padding: 15,
    borderRadius: 12,
    gap: 10,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tipText: {
    fontSize: 14,
    color: '#555',
    fontWeight: '500',
  },

  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
});