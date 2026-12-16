'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/ToastProvider';
import { apiDownload, apiRequest } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { Download, Trash2, Upload } from 'lucide-react';

interface FileItem {
  _id: string;
  originalName: string;
  category: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  createdAt: string;
}

export default function FileManagerPage() {
  const { toast } = useToast();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [category, setCategory] = useState('product_catalogue');

  const load = async () => {
    const { data } = await apiRequest<FileItem[]>('/files');
    setFiles(data);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    try {
      await apiRequest('/files', { method: 'POST', body: form });
      toast({ type: 'success', title: 'File uploaded & scanned' });
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Upload rejected',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleDownload = async (item: FileItem) => {
    const blob = await apiDownload(`/files/${item._id}/download`);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.originalName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/files/${id}`, { method: 'DELETE' });
    toast({ type: 'info', title: 'File deleted' });
    await load();
  };

  return (
    <AppShell
      title="Product Catalogues & File Manager"
      subtitle="Upload PDF catalogues, company profiles, pricing sheets, and recruitment decks"
    >
      <Card>
        <CardHeader>
          <CardTitle>Upload Collateral</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <select
            aria-label="File category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="product_catalogue">Product Catalogue PDF</option>
            <option value="company_profile">Company Profile PDF</option>
            <option value="product_photo">Product Photograph</option>
            <option value="pricing_sheet">Pricing Sheet</option>
            <option value="brochure">Brochure</option>
            <option value="recruitment_deck">Recruitment Service Presentation</option>
          </select>
          <label
            htmlFor="file-upload-input"
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Upload className="h-4 w-4" /> Select File (PDF/Image/XLSX/PPTX)
          </label>
          <input
            id="file-upload-input"
            type="file"
            className="visually-hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Uploaded files">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3">File Name</th>
                  <th scope="col" className="p-3">Category</th>
                  <th scope="col" className="p-3">Size</th>
                  <th scope="col" className="p-3">Security Scan</th>
                  <th scope="col" className="p-3">Uploaded</th>
                  <th scope="col" className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {files.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No catalogues or attachments uploaded yet.
                    </td>
                  </tr>
                ) : (
                  files.map((f) => (
                    <tr key={f._id}>
                      <td className="p-3 font-medium">{f.originalName}</td>
                      <td className="p-3 text-xs">{f.category.replace('_', ' ')}</td>
                      <td className="p-3 text-xs">{Math.ceil(f.sizeBytes / 1024)} KB</td>
                      <td className="p-3">
                        <Badge variant={f.scanStatus === 'clean' ? 'success' : 'danger'}>
                          {f.scanStatus}
                        </Badge>
                      </td>
                      <td className="p-3 text-xs">{formatDate(f.createdAt)}</td>
                      <td className="p-3 flex gap-2">
                        <button
                          type="button"
                          aria-label={`Download ${f.originalName}`}
                          onClick={() => void handleDownload(f)}
                          className="rounded p-1.5 hover:bg-accent"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${f.originalName}`}
                          onClick={() => void handleDelete(f._id)}
                          className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
