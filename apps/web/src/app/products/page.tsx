'use client';

import React, { useEffect, useState } from 'react';
import { BUYER_CATEGORIES } from '@gbf/shared';
import { AppShell } from '@/components/AppShell';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ModalDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/ToastProvider';
import { apiRequest } from '@/lib/api';
import { Plus, Trash2, Globe, Package } from 'lucide-react';

interface ProductItem {
  _id: string;
  name: string;
  offeringType: 'product' | 'service';
  category: string;
  subcategory?: string;
  description: string;
  priceRange?: string;
  minimumOrderQuantity?: number;
  manufacturingCountry?: string;
  targetCountries: string[];
  keywords: string[];
  targetBuyerCategories: string[];
  hsCode?: string;
  uniqueSellingPoints: string[];
  businessWebsite?: string;
  isDemo?: boolean;
}

export default function ProductsPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [open, setOpen] = useState(false);

  const [name, setName] = useState('');
  const [offeringType, setOfferingType] = useState<'product' | 'service'>('product');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [description, setDescription] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [moq, setMoq] = useState('');
  const [manufacturingCountry, setManufacturingCountry] = useState('');
  const [targetCountries, setTargetCountries] = useState('United States, Germany, United Kingdom');
  const [keywords, setKeywords] = useState('');
  const [targetBuyerCategories, setTargetBuyerCategories] = useState<string[]>(['Wholesaler']);
  const [hsCode, setHsCode] = useState('');
  const [usps, setUsps] = useState('');
  const [businessWebsite, setBusinessWebsite] = useState('');

  const load = async () => {
    const { data } = await apiRequest<ProductItem[]>('/products');
    setProducts(data);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({
          name,
          offeringType,
          category,
          subcategory: subcategory || undefined,
          description,
          priceRange: priceRange || undefined,
          minimumOrderQuantity: moq ? Number(moq) : undefined,
          manufacturingCountry: manufacturingCountry || undefined,
          targetCountries: targetCountries.split(',').map((s) => s.trim()).filter(Boolean),
          keywords: keywords.split(',').map((s) => s.trim()).filter(Boolean),
          targetBuyerCategories,
          hsCode: hsCode || undefined,
          uniqueSellingPoints: usps.split('\n').map((s) => s.trim()).filter(Boolean),
          businessWebsite: businessWebsite || undefined,
        }),
      });
      toast({ type: 'success', title: 'Profile created', description: `${name} added.` });
      setOpen(false);
      setName('');
      setDescription('');
      await load();
    } catch (err) {
      toast({
        type: 'error',
        title: 'Failed to create profile',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/products/${id}`, { method: 'DELETE' });
    toast({ type: 'info', title: 'Product deleted' });
    await load();
  };

  return (
    <AppShell
      title="Products & Services"
      subtitle="Configure physical export products or B2B services (IT staffing, recruitment, outsourcing)"
      actions={
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Profile
        </Button>
      }
    >
      {products.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-10 w-10 mx-auto text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold">No product or service profiles yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add Singing Bowls, Wooden Furniture, IT Recruitment, or any B2B offering to power AI
              keyword generation and lead scoring.
            </p>
            <Button className="mt-4" onClick={() => setOpen(true)}>
              Add Your First Offering
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {products.map((p) => (
            <Card key={p._id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle>{p.name}</CardTitle>
                    <Badge variant={p.offeringType === 'service' ? 'info' : 'success'}>
                      {p.offeringType === 'service' ? 'Service' : 'Physical Product'}
                    </Badge>
                    {p.isDemo && <Badge variant="warning">Demo</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {p.category}
                    {p.subcategory ? ` / ${p.subcategory}` : ''}
                    {p.hsCode ? ` • HS ${p.hsCode}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(p._id)}
                  aria-label={`Delete ${p.name}`}
                  className="rounded p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">{p.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {p.priceRange && (
                    <div>
                      <span className="font-medium">Price Range:</span> {p.priceRange}
                    </div>
                  )}
                  {p.minimumOrderQuantity !== undefined && (
                    <div>
                      <span className="font-medium">MOQ:</span> {p.minimumOrderQuantity}
                    </div>
                  )}
                  {p.manufacturingCountry && (
                    <div>
                      <span className="font-medium">Origin:</span> {p.manufacturingCountry}
                    </div>
                  )}
                  {p.businessWebsite && (
                    <div className="flex items-center gap-1 truncate">
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      <a
                        href={p.businessWebsite}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline truncate"
                      >
                        {p.businessWebsite}
                      </a>
                    </div>
                  )}
                </div>
                {p.targetCountries?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.targetCountries.map((c) => (
                      <Badge key={c} variant="outline">
                        {c}
                      </Badge>
                    ))}
                  </div>
                )}
                {p.keywords?.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    <strong>Keywords:</strong> {p.keywords.join(', ')}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add Product or Service Profile"
        description="Supports physical export goods and professional services."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-name" className="block text-xs font-medium mb-1">
                Name *
              </label>
              <input
                id="prod-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Singing Bowls or US IT Staffing"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-type" className="block text-xs font-medium mb-1">
                Offering Type *
              </label>
              <select
                id="prod-type"
                value={offeringType}
                onChange={(e) => setOfferingType(e.target.value as 'product' | 'service')}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="product">Physical Product</option>
                <option value="service">Professional Service (Staffing / Recruitment / IT)</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="prod-cat" className="block text-xs font-medium mb-1">
                Category *
              </label>
              <input
                id="prod-cat"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Home Decor / IT Staffing"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-subcat" className="block text-xs font-medium mb-1">
                Subcategory
              </label>
              <input
                id="prod-subcat"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-hs" className="block text-xs font-medium mb-1">
                HS Code (if product)
              </label>
              <input
                id="prod-hs"
                value={hsCode}
                onChange={(e) => setHsCode(e.target.value)}
                placeholder="8306.10"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-desc" className="block text-xs font-medium mb-1">
              Description *
            </label>
            <textarea
              id="prod-desc"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="prod-price" className="block text-xs font-medium mb-1">
                Price Range
              </label>
              <input
                id="prod-price"
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value)}
                placeholder="$15-$80 / unit"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-moq" className="block text-xs font-medium mb-1">
                MOQ
              </label>
              <input
                id="prod-moq"
                type="number"
                value={moq}
                onChange={(e) => setMoq(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-origin" className="block text-xs font-medium mb-1">
                Origin Country
              </label>
              <input
                id="prod-origin"
                value={manufacturingCountry}
                onChange={(e) => setManufacturingCountry(e.target.value)}
                placeholder="India / United States"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-targets" className="block text-xs font-medium mb-1">
                Target Countries (comma separated)
              </label>
              <input
                id="prod-targets"
                value={targetCountries}
                onChange={(e) => setTargetCountries(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prod-kw" className="block text-xs font-medium mb-1">
                Keywords (comma separated)
              </label>
              <input
                id="prod-kw"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="singing bowls, sound healing, wellness"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-web" className="block text-xs font-medium mb-1">
              Business Website
            </label>
            <input
              id="prod-web"
              type="url"
              value={businessWebsite}
              onChange={(e) => setBusinessWebsite(e.target.value)}
              placeholder="https://yourcompany.com"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <span className="block text-xs font-medium mb-1">Target Buyer Categories</span>
            <div className="flex flex-wrap gap-1.5">
              {BUYER_CATEGORIES.filter((c) => c !== 'Unknown').map((cat) => {
                const selected = targetBuyerCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setTargetBuyerCategories((prev) =>
                        selected ? prev.filter((x) => x !== cat) : [...prev, cat]
                      )
                    }
                    className={`rounded-full px-2.5 py-1 text-xs border ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-background hover:bg-accent'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="prod-usp" className="block text-xs font-medium mb-1">
              Unique Selling Points (one per line)
            </label>
            <textarea
              id="prod-usp"
              rows={2}
              value={usps}
              onChange={(e) => setUsps(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Profile</Button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
