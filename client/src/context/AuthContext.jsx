import {
  createContext,
  useContext,
  useEffect,
  useState
} from "react";

import { supabase } from "../lib/supabase";

const API = import.meta.env.VITE_API_URL;

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (currentSession) => {
    if (!currentSession?.access_token) {
      setProfile(null);
      return;
    }

    try {
      const response = await fetch(
        `${API}/auth/me`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${currentSession.access_token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        console.error(
          "Failed to load CivicPulse profile:",
          data
        );

        setProfile(null);
        return;
      }

      setProfile(data.profile);
    } catch (error) {
      console.error(
        "Profile request failed:",
        error
      );

      setProfile(null);
    }
  };

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      const {
        data: { session: currentSession },
        error
      } = await supabase.auth.getSession();

      if (error) {
        console.error(
          "Failed to get auth session:",
          error
        );
      }

      if (!mounted) return;

      setSession(currentSession);
      setUser(currentSession?.user ?? null);

      if (currentSession) {
        await loadProfile(currentSession);
      } else {
        setProfile(null);
      }

      if (mounted) {
        setLoading(false);
      }
    };

    initializeAuth();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(
      async (_event, currentSession) => {
        if (!mounted) return;

        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession) {
          await loadProfile(currentSession);
        } else {
          setProfile(null);
        }

        if (mounted) {
          setLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (
    email,
    password
  ) => {
    const {
      data,
      error
    } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      throw error;
    }

    return data;
  };

  const signUp = async (
    email,
    password
  ) => {
    const {
      data,
      error
    } = await supabase.auth.signUp({
      email,
      password
    });

    if (error) {
      throw error;
    }

    return data;
  };

  const signOut = async () => {
    const { error } =
      await supabase.auth.signOut();

    if (error) {
      throw error;
    }

    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const value = {
    session,
    user,
    profile,
    loading,
    isAuthenticated: Boolean(user),

    role: profile?.role ?? null,

    departmentId:
      profile?.department_id ?? null,

    signIn,
    signUp,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}