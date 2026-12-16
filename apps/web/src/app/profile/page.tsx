'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ROLE_LABELS } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ModalDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/ToastProvider';
import { ApiError, apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/utils';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Mail,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Australia/Sydney',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setJobTitle(user.jobTitle || '');
    setPhone(user.phone || '');
    setTimezone(user.timezone || 'UTC');
    setAvatarUrl(user.avatarUrl || '');
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          jobTitle: jobTitle.trim() || undefined,
          phone: phone.trim() || undefined,
          timezone,
          avatarUrl: avatarUrl.trim() || undefined,
        }),
      });
      await refreshUser();
      toast({ type: 'success', title: 'Profile updated', description: 'Your account details have been saved.' });
    } catch (err) {
      toast({
        type: 'error',
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Unable to update profile',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ type: 'error', title: 'Password mismatch', description: 'New passwords do not match.' });
      return;
    }
    setSavingPassword(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        type: 'success',
        title: 'Password changed',
        description: 'Your password was updated and old refresh tokens were revoked.',
      });
    } catch (err) {
      toast({
        type: 'error',
        title: 'Password change failed',
        description: err instanceof ApiError ? err.message : 'Unable to update password',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    await apiRequest('/auth/me', { method: 'DELETE' });
    setDeleteOpen(false);
    await logout();
  };

  if (!user) return null;

  return (
    <AppShell
      title="My Profile"
      subtitle="Manage your identity, security credentials, role permissions, and privacy settings"
    >
      {/* Profile Hero Header */}
      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="h-16 w-16 rounded-full object-cover border-2 border-indigo-500/40"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white text-xl font-bold shadow-sm">
                {getInitials(user.name)}
              </div>
            )}
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-semibold">{user.name}</h2>
                <Badge variant="info">{ROLE_LABELS[user.role] || user.role}</Badge>
                <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                  <CheckCircle2 className="h-3 w-3 mr-1" aria-hidden="true" />
                  {user.emailVerified ? 'Verified Email' : 'Unverified Email'}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  {user.email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {user.organizationName}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {user.jobTitle ? `${user.jobTitle} • ` : ''}
                Timezone: {user.timezone || 'UTC'}
                {user.lastLoginAt ? ` • Last login: ${formatDate(user.lastLoginAt)}` : ''}
                {user.createdAt ? ` • Joined: ${formatDate(user.createdAt)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/settings"
              className="rounded-lg border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
            >
              Organization Settings
            </Link>
            <Link
              href="/integrations"
              className="rounded-lg border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
            >
              Gmail &amp; API Keys
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Personal Information */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <CardTitle>Personal &amp; Contact Information</CardTitle>
            </div>
            <CardDescription>
              Used for sender attribution on AI-drafted outreach emails and team assignment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label htmlFor="prof-fullname" className="block text-xs font-medium mb-1">
                  Full Name *
                </label>
                <input
                  id="prof-fullname"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-title" className="block text-xs font-medium mb-1">
                    Job Title / Designation
                  </label>
                  <input
                    id="prof-title"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Export Manager / BD Lead"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="block text-xs font-medium mb-1">
                    Business Phone
                  </label>
                  <input
                    id="prof-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 019 2000"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-tz" className="block text-xs font-medium mb-1">
                    Preferred Timezone
                  </label>
                  <select
                    id="prof-tz"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-avatar" className="block text-xs font-medium mb-1">
                    Avatar Image URL (Optional)
                  </label>
                  <input
                    id="prof-avatar"
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? 'Saving Changes...' : 'Save Profile Details'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Security & Password */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <CardTitle>Password &amp; Account Security</CardTitle>
            </div>
            <CardDescription>
              Rotate your password anytime. Updating your password revokes existing refresh sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="sec-cur" className="block text-xs font-medium mb-1">
                  Current Password *
                </label>
                <input
                  id="sec-cur"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sec-new" className="block text-xs font-medium mb-1">
                    New Password (min 8 chars) *
                  </label>
                  <input
                    id="sec-new"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sec-conf" className="block text-xs font-medium mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    id="sec-conf"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <Button type="submit" variant="outline" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Role Permissions & GDPR Deletion */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <CardTitle>Active Role Permissions</CardTitle>
            </div>
            <CardDescription>
              Server-enforced capabilities assigned to your role ({ROLE_LABELS[user.role] || user.role})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {(user.permissions || []).map((perm) => (
                <Badge key={perm} variant="outline">
                  {perm}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-red-500/30">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <CardTitle>Data Privacy (GDPR)</CardTitle>
            </div>
            <CardDescription>
              Permanently deactivate your personal account and revoke all active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              Delete Account
            </Button>
          </CardContent>
        </Card>
      </div>

      <ModalDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteConfirmText('');
        }}
        title="Confirm Account Deletion"
        description="This action permanently anonymizes your account and signs you out."
      >
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Type <strong>DELETE</strong> below to confirm permanent account deactivation.
          </p>
          <input
            aria-label="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              autoFocus
              onClick={() => {
                setDeleteOpen(false);
                setDeleteConfirmText('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteConfirmText !== 'DELETE'}
              onClick={() => void handleDeleteAccount()}
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </ModalDialog>
    </AppShell>
  );
}
