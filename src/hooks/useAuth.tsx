import { useState, useEffect, useContext, createContext, ReactNode, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  requiresPasswordChange: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  setRequiresPasswordChange: (value: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Intervalo (ms) para revalidar o estado da conta enquanto a sessão está aberta
const ACCOUNT_CHECK_INTERVAL_MS = 60_000;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [requiresPasswordChange, setRequiresPasswordChange] = useState(false);
  const checkingRef = useRef(false);

  // Valida se a conta continua autorizada. Se um administrador bloquear a conta
  // (manualmente ou após 3 tentativas falhadas) enquanto houver sessão ativa,
  // termina a sessão de imediato e expulsa o utilizador com aviso.
  const verifyAccountStatus = async (userId: string) => {
    if (checkingRef.current) return;
    checkingRef.current = true;

    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('is_active, manually_blocked')
        .eq('user_id', userId)
        .maybeSingle();

      // Falha temporária de rede/RLS: não expulsa para evitar falsos positivos
      if (error || !profile) return;

      if (profile.manually_blocked || !profile.is_active) {
        const message = profile.manually_blocked
          ? 'A sua conta está bloqueada por um administrador. Contacte um administrador.'
          : 'A sua conta está bloqueada. Contacte um administrador.';

        await supabase.auth.signOut();
        setRequiresPasswordChange(false);

        toast({
          title: 'Sessão terminada',
          description: message,
          variant: 'destructive',
        });
      }
    } catch (err) {
      console.error('Error verifying account status:', err);
    } finally {
      checkingRef.current = false;
    }
  };

  useEffect(() => {
    // Listener do estado de autenticação
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user?.user_metadata?.force_password_change === true) {
          setRequiresPasswordChange(true);
        } else {
          setRequiresPasswordChange(false);
        }

        setLoading(false);

        // Revalida a conta a cada login ou renovação de token
        if (session?.user) {
          verifyAccountStatus(session.user.id);
        }
      }
    );

    // Verificação de sessão existente ao abrir a app
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user?.user_metadata?.force_password_change === true) {
        setRequiresPasswordChange(true);
      } else {
        setRequiresPasswordChange(false);
      }

      setLoading(false);

      // Sessão recuperada da cache local também é revalidada
      if (session?.user) {
        verifyAccountStatus(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mantém a sessão sincronizada com o estado da conta:
  // verificação a cada 60s + sempre que o utilizador volta à app/janela
  useEffect(() => {
    if (!user) return;

    const userId = user.id;

    const interval = setInterval(() => {
      verifyAccountStatus(userId);
    }, ACCOUNT_CHECK_INTERVAL_MS);

    const handleFocus = () => {
      verifyAccountStatus(userId);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        verifyAccountStatus(userId);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { error };
    }

    // Validação imediata no momento do login
    if (data?.user) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('is_active, manually_blocked')
        .eq('user_id', data.user.id)
        .single();

      if (profileError) {
        console.error('Error checking profile:', profileError);
        return { error: null };
      }

      if (profile && profile.manually_blocked) {
        await supabase.auth.signOut();
        return {
          error: {
            message: 'A sua conta está bloqueada por um administrador. Contacte um administrador.'
          }
        };
      }

      if (profile && !profile.is_active) {
        await supabase.auth.signOut();
        return {
          error: {
            message: 'A sua conta está bloqueada. Contacte um administrador.'
          }
        };
      }
    }

    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const value = {
    user,
    session,
    loading,
    requiresPasswordChange,
    signIn,
    signOut,
    setRequiresPasswordChange,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
