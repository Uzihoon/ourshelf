import GuestView from '@/components/GuestView';
import { useAuth } from '@/context/AuthContext';
import { BookStatus, TransactionStatus } from '@/lib/type';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AlertButton,
  Image,
  KeyboardAvoidingView,
  Linking,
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

// --- HELPER: Skeleton Loader Component ---
const ProfileSkeleton = () => (
  <SafeAreaView style={styles.container}>
    <View style={styles.scrollContent}>
      {/* Header Skeleton */}
      <View style={styles.header}>
        <View style={[styles.skeletonBox, { width: 80, height: 80, borderRadius: 40 }]} />
        <View style={[styles.skeletonBox, { width: 150, height: 24, marginTop: 15 }]} />
        <View style={[styles.skeletonBox, { width: 100, height: 16, marginTop: 8 }]} />
      </View>

      {/* Section 1 Skeleton */}
      <View style={styles.section}>
        <View style={[styles.skeletonBox, { width: 120, height: 20, marginBottom: 15 }]} />
        <View style={[styles.skeletonBox, { width: '100%', height: 80 }]} />
      </View>

      {/* Section 2 Skeleton */}
      <View style={styles.section}>
        <View style={[styles.skeletonBox, { width: 100, height: 20, marginBottom: 15 }]} />
        <View style={[styles.skeletonBox, { width: '100%', height: 80 }]} />
      </View>
    </View>
  </SafeAreaView>
);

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
  const [loading, setLoading] = useState(true);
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
  const [editContact, setEditContact] = useState('');
  
  const { isGuest } = useAuth();

  const fetchData = useCallback(async () => {
    if (!refreshing) setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // 1. Fetch Profile
    const { data: profileData } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setProfile(profileData);

    // 2. Fetch Primary Location
    const { data: locData } = await supabase.from('locations').select('*').eq('user_id', user.id).limit(1).single();
    setMyLocation(locData);

    // 3. Fetch My Books
    const { data: booksData, error: booksError } = await supabase
      .from('books')
      .select(`
        *,
        transactions (
          status,
          borrower:profiles!transactions_borrower_id_fkey ( full_name )
        )
      `)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });
    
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
        owner:profiles!owner_id ( full_name, contact_info ) 
      `)
      .eq('borrower_id', user.id)
      .order('start_date', { ascending: false });
    
    setBorrowing(borrowData || []);
    
    setIncomingRequests(requestsData || []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { if (!isGuest) fetchData(); }, [isGuest]);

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
    setEditContact(profile?.contact_info || ''); // Load current contact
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
      .update({ full_name: editName, contact_info: editContact }) // Send the new name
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
      // Update local state immediately so you see the change
      setProfile({ ...profile, full_name: editName, contact_info: editContact });
      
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

  const handleCancelRequest = (transactionId: string) => {
    Alert.alert("Cancel Request", "Are you sure you want to cancel?", [
      { text: "No", style: "cancel" },
      { text: "Yes, Cancel", style: "destructive", onPress: async () => {
          const { error } = await supabase.from('transactions').delete().eq('id', transactionId);
          if (error) Alert.alert('Error', error.message);
          else {
            Alert.alert("Cancelled", "Request removed.");
            fetchData(); // Refresh list
          }
      }}
    ]);
  };

  const handleContactOwner = (contactInfo: string) => {
    if (!contactInfo) {
      Alert.alert("No Info", "The owner hasn't provided contact details.");
      return;
    }
    
    Alert.alert("Contact Owner", `Reach out via: ${contactInfo}`, [
      { text: "Copy", onPress: async () => {
        await Clipboard.setStringAsync(contactInfo);
        Alert.alert("Copied", "Contact info copied to clipboard!");
      }},
      { text: "Call/SMS", onPress: () => Linking.openURL(`sms:${contactInfo}`) },
      { text: "Close", style: "cancel" }
    ]);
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

  const handleReject = async (transactionId: string) => {
    Alert.alert("Reject Request", "Are you sure you want to decline this request?", [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: async () => {
          // We can either DELETE the row or set status to 'rejected'
          // For MVP, 'rejected' is better so the borrower knows what happened.
          const { error } = await supabase
            .from('transactions')
            .update({ status: 'rejected' })
            .eq('id', transactionId);

          if (error) Alert.alert('Error', error.message);
          else {
            // Remove from UI
            setIncomingRequests(prev => prev.filter(req => req.id !== transactionId));
          }
      }}
    ]);
  };

  const handleReturnBook = async (transactionId: string, bookId: string) => {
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

  const handleDeleteAccount = async () => {
    Alert.alert(
      "Delete Account",
      "Are you sure? This action is permanent and cannot be undone. You will be logged out immediately.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // 1. Soft Delete: Mark as deleted and clear sensitive PII
            const { error } = await supabase
              .from('profiles')
              .update({ 
                status: 'deleted',
                contact_info: null, // Clear contact info for privacy
                full_name: 'Deactivated User' // Anonymize name (Optional, but recommended)
              })
              .eq('id', user.id);

            if (error) {
              Alert.alert("Error", "Could not delete account. Please contact support.");
              return;
            }

            // 2. Sign Out
            await supabase.auth.signOut();
            // Router will automatically send them to Auth screen due to _layout.tsx logic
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

  const bookStatusLabel = (status: BookStatus, borrowerName?: string) => {
    switch(status) {
      case BookStatus.AVAILABLE:
        return 'Available'
      case BookStatus.UNAVAILABLE:
        return 'Unavilable';
      case BookStatus.BORROWED:
        return `Borrowed - ${borrowerName}`;
      default:
        return 'N/A'
    }
  }

  const getStatusBadge = (status: TransactionStatus) => {
    switch (status) {
      case TransactionStatus.ACTIVE:
        return { bg: '#e6fffa', text: '#00796b', label: 'Borrowing' };
      case TransactionStatus.PENDING:
        return { bg: '#fff8e1', text: '#f57f17', label: 'Waiting Approval' };
      case TransactionStatus.RETURNED:
        return { bg: '#f5f5f5', text: '#616161', label: 'Returned' };
      case TransactionStatus.REJECTED:
        return { bg: '#ffebee', text: '#c62828', label: 'Declined' };
      case TransactionStatus.CANCELLED:
        return { bg: '#eeeeee', text: '#9e9e9e', label: 'Cancelled' };
      default:
        return { bg: '#eee', text: '#000', label: status };
    }
  };

  if (isGuest) {
    return <GuestView message="Log in to view your shelf and manage requests." />;
  }

  if (loading && !refreshing) {
    return <ProfileSkeleton />;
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
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  {/* APPROVE BUTTON */}
                  <TouchableOpacity 
                    style={styles.approveBtn} 
                    onPress={() => handleApprove(req.id, req.book_id)}
                  >
                    <Text style={styles.btnText}>Approve</Text>
                  </TouchableOpacity>

                  {/* REJECT BUTTON */}
                  <TouchableOpacity 
                    style={styles.rejectBtn} 
                    onPress={() => handleReject(req.id)}
                  >
                    <Text style={styles.btnText}>Decline</Text>
                  </TouchableOpacity>
                </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* BOOKS I AM BORROWING */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📖 Request History</Text>
          
          {borrowing.length === 0 ? (
            <Text style={{ color: 'gray', fontStyle: 'italic' }}>No history yet.</Text>
          ) : (
            borrowing.map((tx) => {
              const badge = getStatusBadge(tx.status); // Get color & label

              return (
                <View key={tx.id} style={styles.borrowCard}>
                  {/* Book Cover */}
                  <Image source={{ uri: tx.books.cover_url }} style={styles.smallCover} />
                  
                  {/* Info Column */}
                  <View style={styles.borrowInfo}>
                    <Text style={styles.bookTitle}>{tx.books.title}</Text>
                    <Text style={styles.ownerText}>From: {tx.owner?.full_name}</Text>
                    
                    {/* DYNAMIC BADGE */}
                    <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  {/* Actions Column (Only show buttons if relevant) */}
                  <View style={{ gap: 8, alignItems: 'flex-end' }}>
                    
                    {/* CANCEL (Only if Pending) */}
                    {tx.status === 'pending' && (
                      <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancelRequest(tx.id)}>
                        <Text style={styles.cancelText}>Cancel</Text>
                      </TouchableOpacity>
                    )}

                    {/* RETURN & CONTACT (Only if Active) */}
                    {tx.status === 'active' && (
                      <View style={styles.actionRow}>
                        {/* 1. Contact Button (Primary - Black) */}
                        <TouchableOpacity 
                          style={styles.chatBtn} 
                          onPress={() => handleContactOwner(tx.owner?.contact_info)}
                        >
                          <Ionicons name="chatbubble-ellipses" size={16} color="#fff" />
                          <Text style={styles.chatText}>Chat</Text>
                        </TouchableOpacity>

                        {/* 2. Return Button (Secondary - Gray) */}
                        <TouchableOpacity 
                          style={styles.returnBtn} 
                          onPress={() => handleReturnBook(tx.id, tx.book_id)}
                        >
                          <Text style={styles.returnText}>Return</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* MY SHELF */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📚 My Shelf</Text>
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
          ) : (myBooks.map((book) => {
            // Helper: Find the active transaction to get the name
            const activeTx = book.transactions?.find((t: any) => t.status === 'active');
            const borrowerName = activeTx?.borrower?.full_name;

            return(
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
                      {bookStatusLabel(book.status, borrowerName)}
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
            )
          }))}
        </View>
        <View style={styles.footer}>
          <Text style={styles.versionText}>OurShelf Beta v1.0.5</Text>
          <TouchableOpacity style={styles.deleteLink} onPress={handleDeleteAccount}>
            <Text style={styles.deleteText}>Delete Account</Text>
          </TouchableOpacity>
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
              <TextInput placeholderTextColor="#999" style={styles.input} value={editName} onChangeText={setEditName} />
              <Text style={styles.label}>Contact Info (Phone / Kakao ID)</Text>
              <TextInput placeholderTextColor="#999" style={styles.input} value={editContact} onChangeText={setEditContact} placeholder="e.g. 777 888 9999" />

              <Text style={styles.label}>Pickup Location</Text>
              <View style={styles.placesContainer}>
                 <TextInput
                  placeholderTextColor="#999"
                  style={styles.input}
                  placeholder="Pickup Location (e.g. Metrotown)"
                  value={editAddress}
                  onChangeText={setEditAddress}
                />
              </View>

              <Text style={styles.label}>Availability Days</Text>
              <DaySelector selected={editDays} onSelect={setEditDays} />

              <Text style={styles.label}>Time Slot</Text>
              <TextInput placeholderTextColor="#999" style={styles.input} value={editTime} onChangeText={setEditTime} placeholder="e.g. 18:00 - 20:00" />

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
  approveBtn: { backgroundColor: '#000', padding: 8, borderRadius: 4, alignItems: 'center', minWidth: 70 },
  rejectBtn: { backgroundColor: '#ff415eff', padding: 8, borderRadius: 4, alignItems: 'center', minWidth: 70 },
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

  // Skeleton Styles
  skeletonBox: { backgroundColor: '#f0f0f0', borderRadius: 6 },
  cancelBtn: { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#ffebee', borderRadius: 20 },
  cancelText: { fontSize: 12, fontWeight: '600', color: '#c62828' },
  contactBtn: { padding: 6, backgroundColor: '#eee', borderRadius: 20, alignItems: 'center' },

  // Container for the buttons
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  
  // The "Chat" Button (Solid Black)
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#000',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    gap: 4,
  },
  chatText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },

  // The "Return" Button (Light Gray)
  returnBtn: {
    backgroundColor: '#f0f0f0',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    justifyContent: 'center',
  },
  returnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#000',
  },
  // Delete
  footer: {
    marginTop: 10,
    alignItems: 'center',
    paddingBottom: 50,
    gap: 6,
  },
  versionText: {
    color: '#ccc',
    fontSize: 12,
  },
  deleteLink: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  deleteText: {
    color: '#ff3b30',
    fontSize: 14,
    opacity: 0.5,
    fontWeight: '600',
  },
});