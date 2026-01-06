import { BookStatus } from '@/lib/type';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';

// Types for our data
type BookWithOwner = {
  id: string;
  title: string;
  author: string;
  cover_url: string;
  owner_id: string;
  profiles: {
    full_name: string;
  };
};

export default function HomeScreen() {
  const [books, setBooks] = useState<BookWithOwner[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requestedBookIds, setRequestedBookIds] = useState<Set<string>>(new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const router = useRouter();

  const fetchBooks = useCallback(async () => {
    try {
      // 1. Get current user ID so we can filter out our own books
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // 2. The Query
      const { data: booksData, error: booksError } = await supabase
        .from('books')
        .select(`
          *,
          profiles ( full_name )
        `)
        .eq('status', BookStatus.AVAILABLE)     // Only available books
        .neq('owner_id', user.id)      // Not my own books
        .order('created_at', { ascending: false }); // Newest first

      if (booksError) throw booksError;
      setBooks(booksData as any); // Type casting for simplicity in MVP

      const { data: myRequestData, error: reqError } = await supabase
          .from('transactions')
          .select('book_id')
          .eq('borrower_id', user.id)
          .in('status', ['pending', 'active']);
      
      if (reqError) throw reqError;
      
      const myBookIds = new Set(myRequestData.map(r => r.book_id));

      setRequestedBookIds(myBookIds);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchBooks();
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => {
      clearTimeout(handler); // Cleanup if user types again before 300ms
    };
  }, [searchQuery]);

  const filteredBooks = books.filter(book => 
    book.title.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
    book.author.toLowerCase().includes(debouncedQuery.toLowerCase())
  );

  // Handle Request (The Transaction)
  const handleRequest = async (book: BookWithOwner) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    Alert.alert(
      "Request Book",
      `Do you want to request "${book.title}" from ${book.profiles?.full_name || 'the owner'}?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Request", 
          onPress: async () => {
            const { error } = await supabase.from('transactions').insert({
              book_id: book.id,
              owner_id: book.owner_id,
              borrower_id: user.id,
              status: 'pending'
            });

            if (error) {
              Alert.alert('Error', error.message);
            } else {
              Alert.alert('Success', 'Request sent! Wait for the owner to approve.');
              // Optional: Update local state to hide the book or show "Requested"
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Fresh Arrivals</Text>

        <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="gray" style={{ marginRight: 8 }} />
        <TextInput 
          placeholderTextColor="#999"
          style={styles.searchInput}
          placeholder="Search Title or Author..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearButtonMode="while-editing"
        />
      </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#000" style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={filteredBooks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchBooks(); }} />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No books available right now. Be the first to add one!</Text>
          }
          renderItem={({ item }) => {
            const isRequested = requestedBookIds.has(item.id);

            return (
            <TouchableOpacity onPress={() => router.push(`/book/${item.id}`)}>
              <View style={styles.card}>
                <Image 
                  source={{ uri: item.cover_url || 'https://via.placeholder.com/150' }} 
                  style={styles.cover} 
                />
                <View style={styles.info}>
                  <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.author}>{item.author}</Text>
                  
                  <View style={styles.ownerBadge}>
                    <Text style={styles.ownerText}>From: {item.profiles?.full_name || 'Anonymous'}</Text>
                  </View>

                  <TouchableOpacity 
                    style={[
                      styles.borrowButton,
                      isRequested && styles.disabledButton
                    ]}
                    disabled={isRequested}
                    onPress={() => handleRequest(item)}
                  >
                    <Text style={styles.borrowButtonText}>{isRequested ? 'Request Pending' : 'Request to Borrow'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
            )
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { padding: 20, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  headerTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  list: { padding: 16, paddingBottom: 60 },
  emptyText: { textAlign: 'center', marginTop: 50, color: '#999', fontSize: 16 },
  
  // Card Styles
  card: {
    flexDirection: 'row',
    marginBottom: 12,
    backgroundColor: '#fff',
    // Shadow for depth
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0'
  },
  cover: {
    width: 80,
    height: 120,
    borderRadius: 6,
    backgroundColor: '#eee',
  },
  info: {
    flex: 1,
    marginLeft: 16,
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  author: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  ownerBadge: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  ownerText: {
    fontSize: 12,
    color: '#444',
  },
  borrowButton: {
    backgroundColor: '#000',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  borrowButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  disabledButton: {
    backgroundColor: '#ccc'
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    marginTop: 10,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
  },
});