import { Session } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../lib/supabase';

type AuthContextType = {
  session: Session | null;
  isGuest: boolean;
  loading: boolean;
  signInWithSession: (s: Session) => void; // Helper to set session manually
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  isGuest: false,
  loading: true,
  signInWithSession: () => {},
  enterGuestMode: () => {},
  exitGuestMode: () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 1. Initial Session Check
    const checkSession = async () => {
      console.log('test')
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        await validateAndSetSession(data.session);
      } else {
        setLoading(false);
      }
    };
    checkSession();

    // 2. Auth Listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        validateAndSetSession(session);
      } else {
        // If session is lost (and not manually guest), we don't automatically set guest.
        setSession(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Helper to validate "Deleted" users
  const validateAndSetSession = async (newSession: Session) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('status')
      .eq('id', newSession.user.id)
      .single();

    if (profile?.status === 'deleted') {
      await supabase.auth.signOut();
      setSession(null);
      setIsGuest(false); // Reset guest state
      Alert.alert("Account Deactivated", "Your account has been deleted.");
    } else {
      setSession(newSession);
      setIsGuest(false); // If logged in, you aren't a guest
    }
    setLoading(false);
  };

  // 🚀 ACTION: Explicitly enter Guest Mode
  const enterGuestMode = () => {
    setIsGuest(true);
  };

  const exitGuestMode = () => {
    setIsGuest(false);
  }

  // 🚀 ACTION: Sign Out (Resets everything)
  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setIsGuest(false); // Kick them back to Auth Screen
  };

  return (
    <AuthContext.Provider value={{ 
      session, 
      isGuest, 
      loading, 
      signInWithSession: validateAndSetSession,
      enterGuestMode, 
      exitGuestMode,
      signOut 
    }}>
      {children}
    </AuthContext.Provider>
  );
};