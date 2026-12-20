import {
  SignupProvider,
} from '@/app/components/SignupProvider';

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SignupProvider>
      {children}
    </SignupProvider>
  );
}