'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { useToast } from '@/components/ui/ToastProvider';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { DottedGlobeBackground } from '@/components/DottedGlobeBackground';

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  const validateField = (field: 'email' | 'password', value: string) => {
    if (field === 'email') {
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
      setErrors((e) => ({ ...e, email: ok ? undefined : 'Enter a valid business email address.' }));
      return ok;
    }
    const ok = value.length >= 6;
    setErrors((e) => ({ ...e, password: ok ? undefined : 'Password must be at least 6 characters.' }));
    return ok;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailOk = validateField('email', email);
    const passOk = validateField('password', password);

    if (!emailOk) {
      emailRef.current?.focus();
      return;
    }
    if (!passOk) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await login(email.trim(), password);
      toast({ type: 'success', title: 'Welcome back', description: 'Signed in successfully.' });
      router.push('/dashboard');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in.';
      setErrors({ form: msg });
      toast({ type: 'error', title: 'Sign-in failed', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setEmail('vivek2103.singh@gmail.com');
    setPassword('DemoPass123!');
    setErrors({});
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center bg-background px-4 py-12">
      <DottedGlobeBackground scale={0.4} opacityClass="opacity-80 dark:opacity-90" />
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <main id="main-content" tabIndex={-1} className="relative z-10 mx-auto w-full max-w-md">
        <div className="rounded-xl border bg-card/90 backdrop-blur-md p-6 sm:p-8 shadow-sm">
          <div className="text-center">
            <Link href="/" className="inline-flex items-center gap-2 font-bold text-lg">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm">
                GB
              </span>
              <span>Global Buyer Finder AI</span>
            </Link>
            <h1 className="mt-4 text-xl font-semibold">Sign in to your workspace</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Access your organization&apos;s buyer database and outreach campaigns.
            </p>
          </div>

          {errors.form && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-500/40 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300"
            >
              {errors.form}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium mb-1">
                Work Email <span aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-3.5" aria-hidden="true" />
                <input
                  ref={emailRef}
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'login-email-err' : undefined}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  }}
                  onBlur={() => validateField('email', email)}
                  className="w-full rounded-lg border bg-background pl-9 pr-3 py-2.5 text-sm min-h-[44px]"
                  placeholder="you@company.com"
                />
              </div>
              {errors.email && (
                <p id="login-email-err" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="block text-sm font-medium">
                  Password <span aria-hidden="true">*</span>
                </label>
                <Link href="/forgot-password" className="text-xs text-indigo-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-3.5" aria-hidden="true" />
                <input
                  ref={passwordRef}
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'login-pass-err' : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                  }}
                  onBlur={() => validateField('password', password)}
                  className="w-full rounded-lg border bg-background pl-9 pr-10 py-2.5 text-sm min-h-[44px]"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-2.5 rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p id="login-pass-err" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.password}
                </p>
              )}
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="mt-5 rounded-lg border bg-muted/40 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold">Seeded Demo Account — Vivek Kumar</p>
                <p className="text-muted-foreground">vivek2103.singh@gmail.com</p>
                <p className="text-[11px] text-muted-foreground">WhatsApp &amp; Call: +91 9973545985</p>
              </div>
              <Button size="sm" variant="outline" onClick={fillDemo}>
                Fill Demo
              </Button>
            </div>
          </div>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            New organization?{' '}
            <Link href="/register" className="font-medium text-indigo-600 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
