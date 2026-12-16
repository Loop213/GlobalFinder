'use client';

import React, { useEffect, useState } from 'react';
import { ROLE_LABELS, USER_ROLES, UserRole } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';

interface TeamMember {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

export default function TeamPage() {
  const { toast } = useToast();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('research_exec');
  const [password, setPassword] = useState('');

  const load = async () => {
    try {
      const { data } = await apiRequest<TeamMember[]>('/admin/team');
      setMembers(data);
    } catch {
      setMembers([]);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/team/invite', {
        method: 'POST',
        body: JSON.stringify({ name, email, role, password }),
      });
      toast({ type: 'success', title: 'Team member added' });
      setName('');
      setEmail('');
      setPassword('');
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Invite failed',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleUpdate = async (id: string, patch: { role?: UserRole; isActive?: boolean }) => {
    await apiRequest(`/admin/team/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    toast({ type: 'success', title: 'Member updated' });
    await load();
  };

  return (
    <AppShell
      title="Team & Role Management"
      subtitle="Invite organization members and enforce server-side 6-role RBAC permissions"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Add Team Member</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="space-y-3">
              <div>
                <label htmlFor="tm-name" className="block text-xs font-medium mb-1">Full Name *</label>
                <input
                  id="tm-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tm-email" className="block text-xs font-medium mb-1">Email *</label>
                <input
                  id="tm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tm-role" className="block text-xs font-medium mb-1">Role *</label>
                <select
                  id="tm-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full rounded border bg-background px-3 py-2 text-sm"
                >
                  {USER_ROLES.filter((r) => r !== 'super_admin').map((r) => (
                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tm-pass" className="block text-xs font-medium mb-1">Initial Password *</label>
                <input
                  id="tm-pass"
                  type="password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit" className="w-full">Add Member</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Organization Members ({members.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Team members">
              <table className="w-full text-xs">
                <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th scope="col" className="p-3">Member</th>
                    <th scope="col" className="p-3">Role</th>
                    <th scope="col" className="p-3">Status</th>
                    <th scope="col" className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {members.map((m) => (
                    <tr key={m._id}>
                      <td className="p-3">
                        <div className="font-medium">{m.name}</div>
                        <div className="text-muted-foreground">{m.email}</div>
                      </td>
                      <td className="p-3">
                        <select
                          aria-label={`Role for ${m.name}`}
                          value={m.role}
                          onChange={(e) => void handleUpdate(m._id, { role: e.target.value as UserRole })}
                          className="rounded border bg-background px-2 py-1"
                        >
                          {USER_ROLES.filter((r) => r !== 'super_admin').map((r) => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3">
                        <Badge variant={m.isActive ? 'success' : 'danger'}>
                          {m.isActive ? 'Active' : 'Suspended'}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleUpdate(m._id, { isActive: !m.isActive })}
                        >
                          {m.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
