import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';

const formatAuthError = (err) => {
  if (!err) return 'An unknown error occurred.';
  const msg = err.message || err.error_description || String(err);
  if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('fetch failed') || msg.toLowerCase().includes('networkerror')) {
    return 'Unable to reach authentication server. Please check your internet connection and Supabase URL settings.';
  }
  if (msg.includes('Invalid login credentials')) {
    return 'Invalid email or password. Please try again.';
  }
  if (msg.includes('Email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  return msg;
};

const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      session: null,
      userPlan: 'free', // 'free' or 'premium'
      planDetails: null, // plan config from DB

      // Sync session on load
      initialize: async () => {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (error) {
            console.warn('[SunGeet Auth] Session error:', error.message);
            return;
          }
          if (session) {
            set({ session, user: session.user });
            const premiumEmails = ['nickjohnpokharel13@gmail.com', 'prasannaaryal000@gmail.com', 'nickjohnpokharel18@gmail.com'];
            if (premiumEmails.includes(session.user.email)) {
              set({ userPlan: 'premium' });
            } else {
              await get().fetchUserPlan(session.user.id);
              get().subscribeToPlanChanges(session.user.id);
            }
            get().fetchPlanDetails();
          }
        } catch (err) {
          console.warn('[SunGeet Auth] Initialize network error:', err.message);
        }
      },

      setSession: (session) => {
        set({
          session,
          user: session ? session.user : null
        });
        if (session?.user) {
          get().fetchUserPlan(session.user.id);
          get().subscribeToPlanChanges(session.user.id);
          get().fetchPlanDetails();
        }
      },

      subscribeToPlanChanges: (userId) => {
        try {
          const { planSubscription } = get();
          if (planSubscription) {
            supabase.removeChannel(planSubscription);
          }

          console.log(`[SunGeet] Subscribing to realtime plan changes for: ${userId}`);
          const channel = supabase
            .channel(`public:user_plans:user_id=eq.${userId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'user_plans',
                filter: `user_id=eq.${userId}`,
              },
              (payload) => {
                console.log('[SunGeet] Realtime Update Received:', payload.new.plan);
                set({ userPlan: payload.new.plan });
                get().fetchPlanDetails();
              }
            )
            .subscribe((status) => {
              console.log(`[SunGeet] Realtime Status for ${userId}:`, status);
            });

          set({ planSubscription: channel });
        } catch (e) {
          console.warn('[SunGeet] Realtime subscription failed:', e.message);
        }
      },

      fetchPlanDetails: async () => {
        const { userPlan } = get();
        try {
          const { data, error } = await supabase
            .from('plans')
            .select('*')
            .eq('id', userPlan)
            .single();
          if (error) throw error;
          set({ planDetails: data });
        } catch (err) {
          console.warn('[SunGeet] Could not fetch plan details:', err.message);
          set({ planDetails: null });
        }
      },

      isSuperAdmin: () => {
        const { user } = get();
        return user?.email === 'nickjohnpokharel13@gmail.com';
      },

      fetchUserPlan: async (userId) => {
        if (!userId) return;
        try {
          console.log(`[SunGeet] Fetching plan from DB for: ${userId}`);
          const { data, error } = await supabase
            .from('user_plans')
            .select('plan')
            .eq('user_id', userId)
            .single();

          if (error) {
            console.warn(`[SunGeet] Plan fetch notice:`, error.message);
          }

          const premiumEmails = ['nickjohnpokharel13@gmail.com', 'prasannaaryal000@gmail.com', 'nickjohnpokharel18@gmail.com'];
          if (premiumEmails.includes(get().user?.email)) {
            set({ userPlan: 'premium' });
            get().fetchPlanDetails();
            return;
          }

          if (error && error.code === 'PGRST116') {
            console.log("[SunGeet] No plan found, creating default 'free' plan");
            await supabase
              .from('user_plans')
              .insert([{ user_id: userId, plan: 'free' }]);
            set({ userPlan: 'free' });
          } else if (data) {
            console.log(`[SunGeet] Current Plan Set To: ${data.plan}`);
            set({ userPlan: data.plan || 'free' });
          } else {
            set({ userPlan: 'free' });
          }
        } catch (err) {
          console.error("[SunGeet] Error in fetchUserPlan:", err.message);
          set({ userPlan: 'free' });
        }
        get().fetchPlanDetails();
      },

      upgradePlan: async () => {
        const { user } = get();
        if (!user) return;
        try {
          const { error } = await supabase
            .from('user_plans')
            .upsert({ user_id: user.id, plan: 'premium', updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
          if (error) throw error;
          set({ userPlan: 'premium' });
          get().fetchPlanDetails();
        } catch (err) {
          console.error("Error upgrading plan:", err.message);
          throw new Error(formatAuthError(err));
        }
      },

      downgradePlan: async () => {
        const { user } = get();
        if (!user) return;
        try {
          const { error } = await supabase
            .from('user_plans')
            .upsert({ user_id: user.id, plan: 'free', updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
          if (error) throw error;
          set({ userPlan: 'free' });
          get().fetchPlanDetails();
        } catch (err) {
          console.error("Error downgrading plan:", err.message);
          throw new Error(formatAuthError(err));
        }
      },

      login: async (email, password) => {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) throw error;
          set({ session: data.session, user: data.user });
          get().fetchUserPlan(data.user.id);
          return data;
        } catch (err) {
          throw new Error(formatAuthError(err));
        }
      },

      signup: async (email, password, name) => {
        try {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: { display_name: name }
            }
          });
          if (error) throw error;
          return data;
        } catch (err) {
          throw new Error(formatAuthError(err));
        }
      },

      updateProfile: async (name) => {
        try {
          const { data, error } = await supabase.auth.updateUser({
            data: { display_name: name }
          });
          if (error) throw error;
          set({ user: data.user });
          return data;
        } catch (err) {
          console.error("Error updating profile:", err.message);
          throw new Error(formatAuthError(err));
        }
      },

      updateAvatar: async (avatar) => {
        const { data, error } = await supabase.auth.updateUser({ data: { avatar } });
        if (error) throw new Error(formatAuthError(error));
        set({ user: data.user });
      },

      changeEmail: async (email) => {
        const { error } = await supabase.auth.updateUser({ email: email.trim() });
        if (error) throw new Error(formatAuthError(error));
      },

      changePassword: async (current, next) => {
        // Prove it's really them before changing anything.
        const { error: wrong } = await supabase.auth.signInWithPassword({ email: get().user.email, password: current });
        if (wrong) throw new Error('Your current password is wrong.');
        const { error } = await supabase.auth.updateUser({ password: next });
        if (error) throw new Error(formatAuthError(error));
      },

      resetPassword: async (email) => {
        try {
          const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: `${window.location.origin}/reset-password`,
          });
          if (error) throw error;
        } catch (err) {
          console.error("Error resetting password:", err.message);
          throw new Error(formatAuthError(err));
        }
      },

      logout: async () => {
        try {
          await supabase.auth.signOut();
        } catch (e) {}
        const { clearStore } = (await import('./useStore')).default.getState();
        clearStore();
        set({ user: null, session: null, userPlan: 'free', planDetails: null });
      },
    }),
    {
      name: 'sungeet-auth-storage',
      partialize: (state) => ({
        session: state.session,
        user: state.user,
        userPlan: state.userPlan,
        planDetails: state.planDetails
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.user) {
          state.fetchUserPlan(state.user.id);
          state.subscribeToPlanChanges(state.user.id);
          state.fetchPlanDetails();
        }
      }
    }
  )
);

export default useAuthStore;
