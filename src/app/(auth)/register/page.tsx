import type { Metadata } from 'next';
import Link from 'next/link';

import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: 'Create an account',
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <div className="stack stack-loose">
      <h1>Create an account</h1>
      <RegisterForm />
      <p>
        Already have one? <Link href="/login">Sign in</Link>
      </p>
    </div>
  );
}
