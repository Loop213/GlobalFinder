'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { Button } from '@/components/ui/Button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await apiRequest<{ message: string; resetToken?: string }>(
      '/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) }
    );
    setMessage(data.message);
    if (data.resetToken) setDevToken(data.resetToken);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <main id="main-content" tabIndex={-1} className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your account email to receive a password reset token.
        </p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="fp-email" className="block text-sm font-medium mb-1">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm min-h-[42px]"
            />
          </div>
          <Button type="submit" className="w-full">
            Request Reset Link
          </Button>
        </form>
        {message && (
          <div className="mt-4 rounded-lg border bg-muted/50 p-3 text-xs space-y-1">
            <p>{message}</p>
            {devToken && (
              <p>
                Dev Reset Token: <code className="font-mono">{devToken}</code>{' '}
                <Link href={`/reset-password?token=${devToken}`} className="text-indigo-600 underline">
                  Reset now
                </Link>
              </p>
            )}
          </div>
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/login" className="text-indigo-600 hover:underline">
            Back to sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
