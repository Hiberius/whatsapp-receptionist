import type { ReactNode } from 'react';

import { ChatScene } from '@/components/site/ChatScene';
import { Wordmark } from '@/components/ui/Wordmark';

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="auth">
      <div className="auth-form">
        <Wordmark />
        <main id="main">{children}</main>
      </div>
      <div className="auth-side" aria-hidden="true">
        <ChatScene still />
      </div>
    </div>
  );
}
