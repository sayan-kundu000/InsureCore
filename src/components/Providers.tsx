"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User, UserRole } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  switchRole: (role: UserRole) => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  switchRole: async () => {},
  refreshSession: async () => {}
});

export function useAuth() {
  return useContext(AuthContext);
}

const DEMO_EMAILS: Record<UserRole, string> = {
  policyholder: "alex.rivera@insurecore.demo",
  agent: "maya.chen@insurecore.demo",
  underwriter: "liam.patel@insurecore.demo",
  claims_officer: "nora.brooks@insurecore.demo",
  finance_officer: "ethan.ross@insurecore.demo",
  admin: "sara.admin@insurecore.demo"
};

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 5000, retry: 1 }
        }
      })
  );
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loginAsRole = useCallback(
    async (role: UserRole) => {
      setLoading(true);
      try {
        const res = await fetch("/api/v1/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: DEMO_EMAILS[role], demoRole: role })
        });
        if (res.ok) {
          const data = (await res.json()) as { user: User };
          setUser(data.user);
          await queryClient.invalidateQueries();
        }
      } finally {
        setLoading(false);
      }
    },
    [queryClient]
  );

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/session");
      if (res.ok) {
        const data = (await res.json()) as { user: User };
        setUser(data.user);
        return;
      }
      await loginAsRole("admin");
    } finally {
      setLoading(false);
    }
  }, [loginAsRole]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, loading, switchRole: loginAsRole, refreshSession }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
