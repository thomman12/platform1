'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

export type SignupDraft = {
  email: string;
  password: string;
  username: string;
  adultDeclared: boolean;
  acceptedTerms: boolean;
};

type SignupContextType = {
  draft: SignupDraft | null;
  setDraft: (value: SignupDraft | null) => void;
};

const SignupContext =
  createContext<SignupContextType | null>(null);

export function SignupProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [draft, setDraft] =
    useState<SignupDraft | null>(null);

  useEffect(() => {
    // Remove any password data left by the old flow.
    sessionStorage.removeItem('signupForm');
  }, []);

  return (
    <SignupContext.Provider value={{ draft, setDraft }}>
      {children}
    </SignupContext.Provider>
  );
}

export function useSignupDraft() {
  const context = useContext(SignupContext);

  if (!context) {
    throw new Error(
      'SignupProvider is missing.'
    );
  }

  return context;
}