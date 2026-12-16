'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function SettingsPage() {
  const { user, logout, refreshUser } = useAuth();
  const { toast } = useToast();

  const [orgName, setOrgName] = useState('');
  const [address, setAddress] = useState('');
  const [optOutFooter, setOptOutFooter] = useState('');
  const [retentionDays, setRetentionDays] = useState(365);
  const [requireApproval, setRequireApproval] = useState(true);
  const [weights, setWeights] = useState({
    productRelevance: 30,
    buyerCategoryMatch: 20,
    verifiedContact: 20,
    targetCountryMatch: 10,
    companyCredibility: 10,
    purchasingEvidence: 10,
  });

  const [profileName, setProfileName] = useState(user?.name || '');

  useEffect(() => {
    apiRequest<{
      name: string;
      address?: string;
      senderCompanyDetails?: { optOutFooter?: string };
      complianceSettings?: { dataRetentionDays: number; requireCampaignApproval: boolean };
      scoringWeights?: typeof weights;
    }>('/admin/organization')
      .then(({ data }) => {
        setOrgName(data.name || '');
        setAddress(data.address || '');
        setOptOutFooter(data.senderCompanyDetails?.optOutFooter || '');
        if (data.complianceSettings) {
          setRetentionDays(data.complianceSettings.dataRetentionDays);
          setRequireApproval(data.complianceSettings.requireCampaignApproval);
        }
        if (data.scoringWeights) setWeights(data.scoringWeights);
      })
      .catch(() => {});
  }, []);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/organization', {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgName,
          address,
          senderCompanyDetails: { optOutFooter },
          scoringWeights: weights,
          complianceSettings: {
            dataRetentionDays: retentionDays,
            requireCampaignApproval: requireApproval,
          },
        }),
      });
      await refreshUser();
      toast({ type: 'success', title: 'Organization settings & scoring rules saved' });
    } catch (err) {
      toast({
        type: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Admin permission required',
      });
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ name: profileName }),
    });
    await refreshUser();
    toast({ type: 'success', title: 'Profile updated' });
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your user account?')) return;
    await apiRequest('/auth/me', { method: 'DELETE' });
    await logout();
  };

  return (
    <AppShell
      title="Settings, Lead Scoring & Compliance"
      subtitle="Customize 0–100 scoring weights, GDPR/CAN-SPAM retention, and user profile"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Organization, Compliance &amp; Scoring Rules</CardTitle>
            <CardDescription>
              Default weights sum to 100 pts. Changes apply to newly scored or re-scored leads.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveOrg} className="space-y-3 text-sm">
              <div>
                <label htmlFor="set-org" className="block text-xs font-medium mb-1">Organization Name</label>
                <input
                  id="set-org"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="set-addr" className="block text-xs font-medium mb-1">Business Physical Address (CAN-SPAM)</label>
                <input
                  id="set-addr"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="set-opt" className="block text-xs font-medium mb-1">Opt-Out Compliance Footer</label>
                <textarea
                  id="set-opt"
                  rows={2}
                  value={optOutFooter}
                  onChange={(e) => setOptOutFooter(e.target.value)}
                  className="w-full rounded border bg-background p-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="set-ret" className="block font-medium mb-1">Data Retention (Days)</label>
                  <input
                    id="set-ret"
                    type="number"
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(Number(e.target.value))}
                    className="w-full rounded border bg-background px-2.5 py-1.5"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                  />
                  Require Campaign Approval
                </label>
              </div>

              <div className="border-t pt-3">
                <p className="text-xs font-semibold mb-2">Lead Scoring Weights</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(weights).map(([k, val]) => (
                    <div key={k}>
                      <label htmlFor={`w-${k}`} className="block capitalize mb-0.5">
                        {k.replace(/([A-Z])/g, ' $1')}
                      </label>
                      <input
                        id={`w-${k}`}
                        type="number"
                        value={val}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))
                        }
                        className="w-full rounded border bg-background px-2 py-1"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <Button type="submit">Save Organization Settings</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your Profile &amp; Data Privacy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleUpdateProfile} className="space-y-3">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  id="prof-name"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit">Update Profile</Button>
            </form>

            <div className="border-t pt-4">
              <p className="text-xs font-semibold text-destructive">Account Deletion (GDPR)</p>
              <p className="text-xs text-muted-foreground mt-1">
                Deactivates your user account and revokes all active sessions.
              </p>
              <Button variant="destructive" size="sm" className="mt-2" onClick={() => void handleDeleteAccount()}>
                Delete My Account
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
