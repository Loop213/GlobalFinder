'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { useToast } from '@/components/ui/ToastProvider';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { DottedGlobeBackground } from '@/components/DottedGlobeBackground';

export default function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('United States');
  const [industry, setIndustry] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !organizationName.trim() || !email.trim() || password.length < 8) {
      setErrorMsg('Please complete all required fields (password minimum 8 characters).');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await register({
        name: name.trim(),
        organizationName: organizationName.trim(),
        email: email.trim(),
        password,
        country,
        industry,
      });
      toast({
        type: 'success',
        title: 'Organization created',
        description: res.verificationToken
          ? `Dev verification token: ${res.verificationToken}`
          : 'Your workspace is ready.',
      });
      router.push('/dashboard');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Registration failed.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center bg-background px-4 py-12">
      <DottedGlobeBackground scale={0.4} opacityClass="opacity-80 dark:opacity-90" />
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>
      <main id="main-content" tabIndex={-1} className="relative z-10 mx-auto w-full max-w-md">
        <div className="rounded-xl border bg-card/90 backdrop-blur-md p-6 sm:p-8 shadow-sm">
          <h1 className="text-xl font-semibold text-center">Create Organization Workspace</h1>
          <p className="mt-1 text-sm text-muted-foreground text-center">
            Isolated multi-tenant B2B buyer discovery &amp; export CRM
          </p>

          {errorMsg && (
            <div role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium mb-1">
                Full Name *
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="reg-org" className="block text-sm font-medium mb-1">
                Company / Organization Name *
              </label>
              <input
                id="reg-org"
                type="text"
                autoComplete="organization"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium mb-1">
                Work Email *
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="reg-pass" className="block text-sm font-medium mb-1">
                Password (min 8 chars) *
              </label>
              <input
                id="reg-pass"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-country" className="block text-sm font-medium mb-1">
                  Home Country
                </label>
                <input
                  id="reg-country"
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="reg-industry" className="block text-sm font-medium mb-1">
                  Industry
                </label>
                <input
                  id="reg-industry"
                  type="text"
                  placeholder="Exports / Staffing"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? 'Creating Workspace...' : 'Create Account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-indigo-600 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
