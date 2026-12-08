import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Plus, Trash2, X } from 'lucide-react';
import { api, formatPrice } from '../lib/api';
import { PageHeader, Status } from '../components/ui';
import ImageUploader from '../components/ImageUploader';

const EMPTY = {
  name: '', brand: '', sku: '', category: '', vendor: '', description: '', price: '', compareAtPrice: '', costPrice: '',
  stock: 1, lowStockThreshold: 0, condition: 'used', warranty: '', status: 'active', isFeatured: false,
  isFlashDeal: false, images: [], highlights: [], specs: [], tags: [],
  listingType: 'sale', pricePeriod: 'once', bedrooms: 0, bathrooms: 0, toilets: 0, parkingSpaces: 0,
  areaSqm: '', landSizeSqm: '', yearBuilt: '', furnishing: 'na', availability: 'available',
  amenities: [], address: '', location: { region: 'Greater Accra', city: '', suburb: '' },
};

export default function ProductForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [vendorInfo, setVendorInfo] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [highlight, setHighlight] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api('/categories', { params: { all: true } }).then((d) => {
      setCategories(d.categories);
      if (!isEdit && d.categories[0]) setForm((f) => ({ ...f, category: f.category || d.categories[0]._id }));
    });
    api('/admin/vendors', { params: { status: 'approved', limit: 100 } })
      .then((d) => setVendors(d.vendors || []))
      .catch(() => setVendors([]));
    if (isEdit) {
      api(`/products/${id}`).then(({ product }) => {
        const vendorId = product.vendor?._id || product.vendor || '';
        setForm({
          ...EMPTY,
          ...product,
          category: product.category?._id || product.category,
          vendor: vendorId,
          compareAtPrice: product.compareAtPrice ?? '',
          specs: Array.isArray(product.specs) ? product.specs.map((s) => ({ key: s.key || '', value: s.value || '' })) : [],
          highlights: Array.isArray(product.highlights) ? product.highlights : [],
        });
        setVendorInfo(product.vendor && typeof product.vendor === 'object' ? product.vendor : null);
      });
    }
  }, [id, isEdit]);

  const reviewProduct = async (decision) => {
    const rejectionReason =
      decision === 'reject' ? prompt('Rejection reason') || 'Does not meet marketplace guidelines' : undefined;
    setReviewing(true);
    setError('');
    setNotice('');
    try {
      const d = await api(`/admin/products/${id}/review`, { method: 'POST', body: { decision, rejectionReason } });
      setForm((f) => ({ ...f, ...d.product, category: d.product.category?._id || d.product.category || f.category }));
      setNotice(decision === 'approve' ? 'Listing approved and live on NovaHomes.' : 'Listing rejected.');
    } catch (err) {
      setError(err.message);
    } finally {
      setReviewing(false);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const margin = form.price && form.costPrice ? ((form.price - form.costPrice) / form.price) * 100 : null;

  const addHighlight = () => {
    if (!highlight.trim()) return;
    setForm({ ...form, highlights: [...form.highlights, highlight.trim()] });
    setHighlight('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.vendor) {
      setError('Assign this listing to an approved lister');
      return;
    }
    setSaving(true);
    const payload = {
      ...form,
      vendor: form.vendor,
      price: Number(form.price),
      costPrice: Number(form.costPrice) || 0,
      compareAtPrice: form.compareAtPrice === '' || form.compareAtPrice === null ? null : Number(form.compareAtPrice),
      stock: Number(form.stock) || 1,
      lowStockThreshold: Number(form.lowStockThreshold) || 0,
      bedrooms: Number(form.bedrooms) || 0,
      bathrooms: Number(form.bathrooms) || 0,
      toilets: Number(form.toilets) || 0,
      parkingSpaces: Number(form.parkingSpaces) || 0,
      areaSqm: form.areaSqm === '' || form.areaSqm == null ? undefined : Number(form.areaSqm),
      landSizeSqm: form.landSizeSqm === '' || form.landSizeSqm == null ? undefined : Number(form.landSizeSqm),
      yearBuilt: form.yearBuilt === '' || form.yearBuilt == null ? undefined : Number(form.yearBuilt),
      amenities: Array.isArray(form.amenities)
        ? form.amenities
        : String(form.amenities || '').split(',').map((s) => s.trim()).filter(Boolean),
      pricePeriod: form.listingType === 'rent' ? (form.pricePeriod === 'once' ? 'month' : form.pricePeriod) : 'once',
      specs: form.specs.filter((s) => s.key && s.value),
      sku: form.sku || undefined,
    };
    ['_id', 'id', 'slug', 'createdAt', 'updatedAt', '__v', 'discountPercent', 'inStock', 'soldCount', 'inquiryCount', 'rating', 'reviewCount', 'approvedAt', 'approvedBy', 'boostEndsAt', 'rejectionReason'].forEach((k) => delete payload[k]);
    try {
      if (isEdit) await api(`/admin/products/${id}`, { method: 'PATCH', body: payload });
      else await api('/admin/products', { method: 'POST', body: payload });
      navigate('/products');
    } catch (err) {
      setError(err.details ? Object.values(err.details).join(', ') : err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Link to="/products" className="back"><ArrowLeft size={16} /> Properties</Link>
      <PageHeader
        title={isEdit ? 'Edit listing' : 'New listing'}
        actions={
          <>
            <Link to="/products" className="btn btn-outline">Cancel</Link>
            {form.status === 'pending_approval' && (
              <>
                <button type="button" className="btn btn-outline" disabled={reviewing} onClick={() => reviewProduct('reject')}>
                  Reject
                </button>
                <button type="button" className="btn btn-primary" disabled={reviewing} onClick={() => reviewProduct('approve')}>
                  <Check size={16} /> {reviewing ? 'Working…' : 'Approve & publish'}
                </button>
              </>
            )}
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Publish listing'}</button>
          </>
        }
      />
      {error && <div className="alert">{error}</div>}
      {notice && <div className="alert ok">{notice}</div>}
      {form.status === 'pending_approval' && (
        <div className="alert">
          This listing is awaiting moderation{vendorInfo?.shopName ? ` from “${vendorInfo.shopName}”` : ''}. Approve to make it public, or reject it.
        </div>
      )}

      <div className="form-layout">
        <div className="stack">
          <section className="panel">
            <h3>Basic information</h3>
            <label className="field"><span>Listing title</span><input required value={form.name} onChange={set('name')} placeholder="e.g. 3-bed apartment in East Legon" /></label>
            <div className="form-row">
              <label className="field"><span>Developer / estate</span><input value={form.brand} onChange={set('brand')} placeholder="Optional" /></label>
              <label className="field"><span>Ref / SKU</span><input value={form.sku || ''} onChange={set('sku')} placeholder="NH-EL-301" /></label>
            </div>
            <div className="form-row">
              <label className="field">
                <span>For</span>
                <select value={form.listingType} onChange={(e) => setForm({
                  ...form,
                  listingType: e.target.value,
                  pricePeriod: e.target.value === 'rent' ? 'month' : 'once',
                })}>
                  <option value="sale">Sale</option>
                  <option value="rent">Rent</option>
                </select>
              </label>
              <label className="field">
                <span>Availability</span>
                <select value={form.availability} onChange={set('availability')}>
                  <option value="available">Available</option>
                  <option value="under_offer">Under offer</option>
                  <option value="sold">Sold</option>
                  <option value="rented">Rented</option>
                </select>
              </label>
              <label className="field">
                <span>Furnishing</span>
                <select value={form.furnishing} onChange={set('furnishing')}>
                  <option value="na">N/A</option>
                  <option value="furnished">Furnished</option>
                  <option value="semi_furnished">Semi-furnished</option>
                  <option value="unfurnished">Unfurnished</option>
                </select>
              </label>
            </div>
            <div className="form-row">
              <label className="field"><span>Bedrooms</span><input type="number" min="0" value={form.bedrooms} onChange={set('bedrooms')} /></label>
              <label className="field"><span>Bathrooms</span><input type="number" min="0" step="0.5" value={form.bathrooms} onChange={set('bathrooms')} /></label>
              <label className="field"><span>Parking</span><input type="number" min="0" value={form.parkingSpaces} onChange={set('parkingSpaces')} /></label>
            </div>
            <div className="form-row">
              <label className="field"><span>Area (m²)</span><input type="number" min="0" value={form.areaSqm} onChange={set('areaSqm')} /></label>
              <label className="field"><span>Land (m²)</span><input type="number" min="0" value={form.landSizeSqm} onChange={set('landSizeSqm')} /></label>
              <label className="field"><span>Year built</span><input type="number" min="1800" value={form.yearBuilt} onChange={set('yearBuilt')} /></label>
            </div>
            <label className="field"><span>Street address</span><input value={form.address || ''} onChange={set('address')} /></label>
            <div className="form-row">
              <label className="field"><span>Region</span><input value={form.location?.region || ''} onChange={(e) => setForm({ ...form, location: { ...form.location, region: e.target.value } })} /></label>
              <label className="field"><span>City</span><input value={form.location?.city || ''} onChange={(e) => setForm({ ...form, location: { ...form.location, city: e.target.value } })} /></label>
              <label className="field"><span>Suburb</span><input value={form.location?.suburb || ''} onChange={(e) => setForm({ ...form, location: { ...form.location, suburb: e.target.value } })} /></label>
            </div>
            <label className="field"><span>Amenities <em>(comma-separated)</em></span>
              <input
                value={Array.isArray(form.amenities) ? form.amenities.join(', ') : (form.amenities || '')}
                onChange={(e) => setForm({ ...form, amenities: e.target.value })}
                placeholder="Pool, Security, Generator"
              />
            </label>
            <label className="field"><span>Description</span><textarea rows={5} value={form.description} onChange={set('description')} /></label>
            <div className="field">
              <span>Key highlights</span>
              <div className="inline-add">
                <input value={highlight} onChange={(e) => setHighlight(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addHighlight())} placeholder="e.g. Gated community" />
                <button type="button" className="btn btn-outline" onClick={addHighlight}><Plus size={16} /></button>
              </div>
              <div className="tag-list">
                {form.highlights.map((h, i) => (
                  <span key={i} className="tag">{h}<button type="button" onClick={() => setForm({ ...form, highlights: form.highlights.filter((_, j) => j !== i) })}><X size={12} /></button></span>
                ))}
              </div>
            </div>
          </section>

          <section className="panel">
            <h3>Images</h3>
            <ImageUploader
              multiple
              folder="products"
              value={form.images}
              onChange={(images) => setForm((f) => ({ ...f, images }))}
              hint="JPG, PNG or WebP up to 8MB. Images are optimised automatically; the first image is the cover."
            />
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Specifications</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm({ ...form, specs: [...form.specs, { key: '', value: '' }] })}><Plus size={15} /> Add row</button>
            </div>
            {form.specs.length === 0 && <p className="muted small">e.g. Storage → 256GB, Display → 6.7" OLED</p>}
            {form.specs.map((s, i) => (
              <div key={i} className="spec-row">
                <input placeholder="Label" value={s.key} onChange={(e) => setForm({ ...form, specs: form.specs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)) })} />
                <input placeholder="Value" value={s.value} onChange={(e) => setForm({ ...form, specs: form.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                <button type="button" className="icon-btn danger" onClick={() => setForm({ ...form, specs: form.specs.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
              </div>
            ))}
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <h3>Visibility</h3>
            <label className="field">
              <span>Status {form.status === 'pending_approval' && <Status value="pending_approval" />}</span>
              <select value={form.status} onChange={set('status')}>
                <option value="active">Active — visible publicly</option>
                <option value="pending_approval">Pending approval</option>
                <option value="rejected">Rejected</option>
                <option value="draft">Draft — hidden</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            {form.rejectionReason && <p className="muted small">Rejection reason: {form.rejectionReason}</p>}
            <label className="field">
              <span>Lister <em>(required)</em></span>
              <select required value={form.vendor} onChange={set('vendor')}>
                <option value="">Select approved owner / agency…</option>
                {vendors.map((v) => (
                  <option key={v._id} value={v._id}>{v.shopName} · {v.city || v.email}</option>
                ))}
                {form.vendor && !vendors.some((v) => v._id === form.vendor) && vendorInfo && (
                  <option value={form.vendor}>{vendorInfo.shopName || form.vendor}</option>
                )}
              </select>
            </label>
            {!vendors.length && (
              <p className="muted small">No approved listers yet. Approve an owner/agency under Listers first.</p>
            )}
            <label className="field">
              <span>Property type</span>
              <select required value={form.category} onChange={set('category')}>
                {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            <label className="toggle"><input type="checkbox" checked={form.isFeatured} onChange={set('isFeatured')} /><span>Featured on homepage</span></label>
          </section>

          <section className="panel">
            <h3>Pricing</h3>
            <label className="field"><span>Price (GH₵)</span><input required type="number" min="0" step="0.01" value={form.price} onChange={set('price')} /></label>
            {form.listingType === 'rent' && (
              <label className="field">
                <span>Rent period</span>
                <select value={form.pricePeriod} onChange={set('pricePeriod')}>
                  <option value="month">Per month</option>
                  <option value="week">Per week</option>
                  <option value="year">Per year</option>
                </select>
              </label>
            )}
            <label className="field"><span>Compare-at price <em>(was)</em></span><input type="number" min="0" step="0.01" value={form.compareAtPrice} onChange={set('compareAtPrice')} /></label>
          </section>
        </div>
      </div>
    </form>
  );
}
