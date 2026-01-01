import { BookStatus } from '@/lib/type';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AlertButton,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';

// --- HELPER: Day Selector (Reused) ---
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DaySelector = ({ selected, onSelect }: { selected: string[], onSelect: (d: string[]) => void }) => {
  const toggleDay = (day: string) => {
    onSelect(selected.includes(day) ? selected.filter(d => d !== day) : [...selected, day]);
  };
  return (
    <View style={styles.dayContainer}>
      {DAYS.map((day) => {
        const isActive = selected.includes(day);
        return (
          <TouchableOpacity key={day} style={[styles.dayBtn, isActive && styles.dayBtnActive]} onPress={() => toggleDay(day)}>
            <Text style={[styles.dayText, isActive && styles.dayTextActive]}>{day[0]}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default function ProfileScreen() {
  const router = useRouter();
  
  // Data State
  const [profile, setProfile] = useState<any>(null);
  const [myLocation, setMyLocation] = useState<any>(null);
  const [myBooks, setMyBooks] = useState<any[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [borrowing, setBorrowing] = useState<any[]>([]);

  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDays, setEditDays] = useState<string[]>([]);
  const [editTime, setEditTime] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // 1. Fetch Profile
    const { data: profileData } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setProfile(profileData);

    // 2. Fetch Primary Location
    const { data: locData } = await supabase.from('locations').select('*').eq('user_id', user.id).limit(1).single();
    setMyLocation(locData);

    // 3. Fetch My Books
    const { data: booksData } = await supabase.from('books').select('*').eq('owner_id', user.id).order('created_at', { ascending: false });
    setMyBooks(booksData || []);

    // 4. Fetch Incoming Requests
    const { data: requestsData } = await supabase
      .from('transactions')
      .select('id, book_id, status, books(title, cover_url), borrower:profiles!borrower_id(full_name)')
      .eq('owner_id', user.id)
      .eq('status', 'pending');

    // 5. Fetch "My Borrowing" (Active & Pending)
    const { data: borrowData } = await supabase
      .from('transactions')
      .select(`
        id,
        status,
        start_date,
        book_id,
        books ( title, cover_url ),
        owner:profiles!owner_id ( full_name ) 
      `)
      .eq('borrower_id', user.id)
      .neq('status', 'returned') // Hide history, show only current stuff
      .order('start_date', { ascending: false });
    
    setBorrowing(borrowData || []);
    
    setIncomingRequests(requestsData || []);
    setRefreshing(false);
  }, []);

  useEffect(() => { fetchData(); }, []);

  // --- HANDLERS ---

  const openEditModal = () => {
    setEditName(profile?.full_name || '');
    setEditAddress(myLocation?.name || '');
    
    // Parse existing availability "Mon, Wed @ 19:00" -> days and time
    if (myLocation?.availability) {
      const parts = myLocation.availability.split(' @ ');
      setEditDays(parts[0] ? parts[0].split(', ') : []);
      setEditTime(parts[1] || '');
    } else {
      setEditDays([]);
      setEditTime('');
    }
    setIsEditing(true);
  };

  const saveProfile = async () => {
    if (!editName || !editAddress || editDays.length === 0 || !editTime) {
      Alert.alert('Missing Information', 'Please fill in all fields.');
      return;
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return;

    // 1. Update Name in 'profiles' table
    const { error: pError } = await supabase
      .from('profiles')
      .update({ full_name: editName }) // Send the new name
      .eq('id', user.id);

    // 2. Update Location in 'locations' table
    const availabilityStr = `${editDays.join(', ')} @ ${editTime}`;
    const { error: lError } = await supabase
      .from('locations')
      .upsert({ 
        user_id: user.id, 
        name: editAddress, 
        availability: availabilityStr,
        description: 'Primary Location'
      }, { onConflict: 'user_id' });

    if (pError || lError) {
      Alert.alert('Error', pError?.message || lError?.message);
    } else {
      Alert.alert('Success', 'Profile updated!');
      
      // --- THE FIX: INSTANT UI UPDATE ---
      // Update local state immediately so you see the change
      setProfile({ ...profile, full_name: editName });
      
      // Update location state immediately
      setMyLocation({ 
        ...myLocation, 
        name: editAddress, 
        availability: availabilityStr 
      });

      setIsEditing(false);
    }
    setSaving(false);
  };

  const handleApprove = async (transactionId: string, bookId: string) => {
    const { error: txError } = await supabase.from('transactions').update({ status: 'active', start_date: new Date() }).eq('id', transactionId);
    if (txError) { Alert.alert('Error', txError.message); return; }
    
    const { error: bookError } = await supabase.from('books').update({ status: 'borrowed' }).eq('id', bookId);
    if (bookError) Alert.alert('Error', bookError.message);
    else {
      Alert.alert('Success', 'Book lent!');
      fetchData();
    }
  };

  const handleReturnBook = async (transactionId: string, bookId: string) => {
    console.log(bookId)
    Alert.alert(
      "Return Book",
      "Are you sure you have returned this book to the owner?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Yes, Returned",
          onPress: async () => {
             // 1. Close Transaction
            const { error: txError } = await supabase
              .from('transactions')
              .update({ status: 'returned', return_date: new Date() })
              .eq('id', transactionId);
            
            if (txError) return Alert.alert('Error', txError.message);

            // 2. Make Book Available Again
            const { error: bookError } = await supabase
              .from('books')
              .update({ status: BookStatus.AVAILABLE })
              .eq('id', bookId);

            if (bookError) return Alert.alert('Error', bookError.message);

            Alert.alert("Success", "Book returned! It's now available for others.");
            fetchData(); // Refresh UI
          }
        }
      ]
    );
  };

  const handleBookOptions = (book: any) => {
    // Determine the opposite status for the toggle
    const isAvailable = book.status === BookStatus.AVAILABLE;
    const toggleActionText = isAvailable ? "Mark as Unavailable" : "Mark as Available";
    const newStatus = isAvailable ? BookStatus.UNAVAILABLE : BookStatus.AVAILABLE;

    const alertList:AlertButton[] = [
      { text: "Cancel", style: "cancel" },
      { 
        text: toggleActionText, 
        onPress: () => updateBookStatus(book.id, newStatus) 
      },
    ]

    if (isAvailable) {
      alertList.push({
        text: "Delete Book", 
        style: "destructive", 
        onPress: () => confirmDelete(book.id)
      })
    }

    Alert.alert("Manage Book", undefined, alertList);
  };

  const updateBookStatus = async (bookId: string, newStatus: string) => {
    // 1. Update Database
    const { error } = await supabase
      .from('books')
      .update({ status: newStatus })
      .eq('id', bookId);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      // 2. Optimistic Update (Refresh UI instantly)
      setMyBooks(prev => prev.map(b => b.id === bookId ? {...b, status: newStatus} : b));
    }
  };

  const confirmDelete = (bookId: string) => {
    Alert.alert(
      "Remove from Library",
      "Are you sure? This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive", 
          onPress: async () => {
            const { error } = await supabase.from('books').delete().eq('id', bookId);
            if (error) Alert.alert('Error', error.message);
            else {
              setMyBooks(prev => prev.filter(b => b.id !== bookId));
            }
          } 
        }
      ]
    );
  };

  const bookStatusLabel = (status: BookStatus) => {
    switch(status) {
      case BookStatus.AVAILABLE:
        return 'Available'
      case BookStatus.UNAVAILABLE:
        return 'Unavilable';
      case BookStatus.BORROWED:
        return 'Borrowed';
      default:
        return 'N/A'
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
      >
        
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile?.full_name?.[0]?.toUpperCase() || 'U'}</Text>
          </View>
          <Text style={styles.name}>{profile?.full_name || 'Library User'}</Text>
          
          {/* Location Display */}
          <View style={styles.locationBadge}>
            <Ionicons name="location-outline" size={14} color="gray" />
            <Text style={styles.locationText}>
              {myLocation ? `${myLocation.name} (${myLocation.availability})` : 'No location set'}
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
              <Text style={styles.editBtnText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => supabase.auth.signOut()}>
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* INCOMING REQUESTS */}
        {incomingRequests.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🔔 Pending Requests</Text>
            {incomingRequests.map((req) => (
              <View key={req.id} style={styles.requestCard}>
                <Image source={{ uri: req.books.cover_url }} style={styles.smallCover} />
                <View style={styles.requestInfo}>
                  <Text style={styles.reqText}>
                    <Text style={{fontWeight: 'bold'}}>{req.borrower?.full_name || 'User'}</Text> wants 
                    <Text style={{fontStyle: 'italic'}}> {req.books.title}</Text>
                  </Text>
                  <TouchableOpacity style={styles.approveBtn} onPress={() => handleApprove(req.id, req.book_id)}>
                    <Text style={styles.btnText}>Approve Request</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* BOOKS I AM BORROWING */}
        {borrowing.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>📖 Reading Now</Text>
            {borrowing.map((tx) => (
              <View key={tx.id} style={styles.borrowCard}>
                <Image source={{ uri: tx.books.cover_url }} style={styles.smallCover} />
                <View style={styles.borrowInfo}>
                  <Text style={styles.bookTitle}>{tx.books.title}</Text>
                  <Text style={styles.ownerText}>
                    From: <Text style={{fontWeight: '600'}}>{tx.owner?.full_name || 'Unknown'}</Text>
                  </Text>
                  
                  {/* Status Badge */}
                  <View style={[
                    styles.statusBadge, 
                    tx.status === 'active' ? styles.statusActive : styles.statusPending
                  ]}>
                    <Text style={styles.statusText}>
                      {tx.status === 'active' ? 'Borrowing' : 'Waiting for Approval'}
                    </Text>
                  </View>
                </View>

                {/* Return Button (Only if active) */}
                {tx.status === 'active' && (
                  <TouchableOpacity 
                    style={styles.returnBtn}
                    onPress={() => handleReturnBook(tx.id, tx.book_id)}
                  >
                    <Text style={styles.returnText}>Return</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}

        {/* MY SHELF */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📚 My Shelf ({myBooks.length})</Text>
          {myBooks.length === 0 ? (
            // --- EMPTY STATE ---
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>Your library is empty.</Text>
              <Text style={styles.emptyStateSubtext}>Share a book with the community to get started.</Text>
              
              <TouchableOpacity 
                style={styles.addBookBtn}
                onPress={() => router.push('/(tabs)/add')} // Jump to Add Tab
              >
                <Text style={styles.addBookText}>+ Add Your First Book</Text>
              </TouchableOpacity>
            </View>
          ) : (myBooks.map((book) => (
            <View key={book.id} style={styles.bookRow}>
              <Image source={{ uri: book.cover_url }} style={styles.smallCover} />
              <View style={styles.bookInfo}>
                <Text style={styles.bookTitle} numberOfLines={1}>{book.title}</Text>
                
                {/* Status Indicator */}
                <View style={[
                    styles.statusBadge, 
                    book.status === BookStatus.AVAILABLE ? styles.statusActive : styles.statusPending
                  ]}>
                  <Text style={styles.statusText}>
                    {bookStatusLabel(book.status)}
                  </Text>
                </View>
              </View>

              {/* Temporary disable manage book button */}
              {/* <TouchableOpacity 
                style={styles.optionsBtn} 
                onPress={() => handleBookOptions(book)}
              >
                <Ionicons name="ellipsis-horizontal" size={20} color="#000" />
              </TouchableOpacity> */}
            </View>
          )))}
        </View>

      </ScrollView>

      {/* EDIT MODAL */}
      <Modal visible={isEditing} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setIsEditing(false)}>
                <Ionicons name="close" size={24} color="black" />
              </TouchableOpacity>
            </View>
            
            <ScrollView contentContainerStyle={styles.form}>
              <Text style={styles.label}>Name</Text>
              <TextInput style={styles.input} value={editName} onChangeText={setEditName} />

              <Text style={styles.label}>Pickup Location</Text>
              <View style={styles.placesContainer}>
                 <TextInput
                  style={styles.input}
                  placeholder="Pickup Location (e.g. Metrotown)"
                  value={editAddress}
                  onChangeText={setEditAddress}
                />
              </View>

              <Text style={styles.label}>Availability Days</Text>
              <DaySelector selected={editDays} onSelect={setEditDays} />

              <Text style={styles.label}>Time Slot</Text>
              <TextInput style={styles.input} value={editTime} onChangeText={setEditTime} placeholder="e.g. 18:00 - 20:00" />

              <TouchableOpacity style={styles.saveBtn} onPress={saveProfile} disabled={saving}>
                <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Changes'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  scrollContent: { padding: 20 },
  
  // Header
  header: { alignItems: 'center', marginBottom: 30 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  avatarText: { color: '#fff', fontSize: 32, fontWeight: 'bold' },
  name: { fontSize: 22, fontWeight: 'bold' },
  locationBadge: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  locationText: { color: 'gray', fontSize: 14 },
  headerActions: { flexDirection: 'row', alignItems: 'center', marginTop: 15, gap: 20 },
  editBtn: { backgroundColor: '#f0f0f0', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20 },
  editBtnText: { fontWeight: '600', fontSize: 14 },
  signOutText: { color: 'red', fontWeight: '600' },

  // Sections
  section: { marginBottom: 30 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  
  // Request Card
  requestCard: { flexDirection: 'row', backgroundColor: '#f9f9f9', padding: 10, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: '#eee' },
  reqText: { fontSize: 14, marginBottom: 10 },
  requestInfo: { flex: 1, marginLeft: 10, justifyContent: 'center' },
  approveBtn: { backgroundColor: '#000', padding: 8, borderRadius: 4, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '600' },

  // Book Rows
  bookRow: { flexDirection: 'row', marginBottom: 15, alignItems: 'center' },
  smallCover: { width: 40, height: 60, borderRadius: 4, backgroundColor: '#eee' },
  bookInfo: { marginLeft: 10, flex: 1 },
  bookTitle: { fontSize: 16, fontWeight: '500' },
  bookStatus: { fontSize: 12, color: 'gray', marginTop: 2 },

  // Modal Styles
  modalContainer: { flex: 1, backgroundColor: '#fff', paddingTop: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderColor: '#eee' },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  form: { padding: 20, gap: 15 },
  label: { fontWeight: '600', marginBottom: -5 },
  input: { height: 44, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 10, backgroundColor: '#fafafa' },
  placesContainer: { height: 44, zIndex: 10 },
  placesInput: { height: 44, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 10 },
  saveBtn: { backgroundColor: '#000', height: 50, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  // Day Selector
  dayContainer: { flexDirection: 'row', justifyContent: 'space-between' },
  dayBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#eee', justifyContent: 'center', alignItems: 'center' },
  dayBtnActive: { backgroundColor: '#000' },
  dayText: { fontSize: 12, fontWeight: '600', color: '#000' },
  dayTextActive: { color: '#fff' },

  // Borrow Card Styles
  borrowCard: { flexDirection: 'row', backgroundColor: '#fff', marginBottom: 15, alignItems: 'center' },
  borrowInfo: { flex: 1, marginLeft: 10, justifyContent: 'center' },
  ownerText: { fontSize: 12, color: 'gray', marginBottom: 4 },
  
  // Status Badges
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, marginTop: 4 },
  statusActive: { backgroundColor: '#d4fff0ff' }, // Light Green
  statusPending: { backgroundColor: '#fff5f5' }, // Light Red
  statusText: { fontSize: 10, fontWeight: 'bold', color: '#000' },

  // Return Button
  returnBtn: { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#f0f0f0', borderRadius: 20 },
  returnText: { fontSize: 12, fontWeight: '600' },

  optionsBtn: {
    padding: 10,
    marginLeft: 10,
  },
  // Empty State Styles
  emptyState: {
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#eee',
    borderStyle: 'dashed', // Nice visual touch for "empty" slots
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: 'gray',
    textAlign: 'center',
    marginBottom: 20,
  },
  addBookBtn: {
    backgroundColor: '#000',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  addBookText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});