'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { Button } from '@/components/ui/Button';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <main id="main-content" tabIndex={-1} className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Set New Password</h1>
        {done ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-emerald-600">Your password has been updated.</p>
            <Link href="/login" className="inline-block text-indigo-600 underline">
              Proceed to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div>
              <label htmlFor="rp-token" className="block text-sm font-medium mb-1">
                Reset Token
              </label>
              <input
                id="rp-token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="rp-pass" className="block text-sm font-medium mb-1">
                New Password (min 8 chars)
              </label>
              <input
                id="rp-pass"
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm min-h-[42px]"
              />
            </div>
            <Button type="submit" className="w-full">
              Update Password
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
