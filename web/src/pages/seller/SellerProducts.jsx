import { useEffect, useState } from 'react';
import { api, uploadFiles } from '../../lib/api';
import { formatPrice, FALLBACK_IMG, listingTypeLabel } from '../../lib/format';
import { DEFAULT_PROPERTY_FEATURES } from '../../lib/propertyFeatures';
import { useCategories } from '../../lib/useCategories';
import LocationFields from '../../components/LocationFields';

const empty = {
  name: '',
  brand: '',
  sku: '',
  category: '',
  listingType: 'sale',
  propertyLabel: '',
  availability: 'available',
  furnishing: 'na',
  description: '',
  content: '',
  price: '',
  compareAtPrice: '',
  pricePeriod: 'once',
  pricePrefix: '',
  priceSuffix: '',
  priceUnit: '',
  priceOnCall: false,
  afterPriceLabel: '',
  bedrooms: '0',
  bathrooms: '0',
  toilets: '0',
  rooms: '0',
  garages: '0',
  garageSizeSqm: '',
  parkingSpaces: '0',
  areaSqm: '',
  landSizeSqm: '',
  yearBuilt: '',
  floors: '',
  unitFloor: '',
  energyClass: '',
  energyIndex: '',
  amenities: [],
  address: '',
  zip: '',
  country: 'Ghana',
  mapAddress: '',
  region: 'Greater Accra',
  city: '',
  suburb: '',
  lat: '',
  lng: '',
  images: [],
  videoUrl: '',
  virtualTourUrl: '',
  floorPlans: [],
  documents: [],
  nearbyPlaces: [],
  additionalFields: [],
  seo: { title: '', description: '', keywords: '', canonicalUrl: '', ogImage: '' },
  privateNote: '',
  specs: [],
  expiryDays: '90',
};

const PROPERTY_LABELS = [
  { value: '', label: 'None' },
  { value: 'hot', label: 'Hot' },
  { value: 'new', label: 'New' },
  { value: 'featured', label: 'Featured' },
  { value: 'sold', label: 'Sold' },
  { value: 'rented', label: 'Rented' },
  { value: 'open_house', label: 'Open house' },
];

const NEARBY_TYPES = ['school', 'hospital', 'market', 'transit', 'restaurant', 'park', 'other'];

function numOrEmpty(v) {
  return v === '' || v == null ? undefined : Number(v);
}

function emptyFloorPlan() {
  return { title: '', description: '', image: '', sizeSqm: '', bedrooms: '', bathrooms: '', price: '' };
}

function emptyNearby() {
  return { name: '', type: 'other', distanceKm: '', durationMin: '' };
}

function emptyField() {
  return { label: '', value: '' };
}

export default function SellerProducts() {
  const categories = useCategories();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [newCat, setNewCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => api('/vendor/products', { params: { limit: 50 } }).then(setData);
  useEffect(() => { load(); }, []);

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const setSeo = (key) => (e) => {
    setForm((f) => ({ ...f, seo: { ...f.seo, [key]: e.target.value } }));
  };

  const toggleFeature = (feature) => {
    setForm((f) => {
      const has = f.amenities.includes(feature);
      return {
        ...f,
        amenities: has ? f.amenities.filter((a) => a !== feature) : [...f.amenities, feature],
      };
    });
  };

  const uploadGallery = async (files) => {
    if (!files?.length) return;
    const urls = await uploadFiles(files, 'products');
    setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
  };

  const removeImage = (url) => {
    setForm((f) => ({ ...f, images: f.images.filter((u) => u !== url) }));
  };

  const uploadFloorPlanImage = async (index, files) => {
    if (!files?.length) return;
    const urls = await uploadFiles(files, 'floorplans');
    setForm((f) => ({
      ...f,
      floorPlans: f.floorPlans.map((fp, i) => (i === index ? { ...fp, image: urls[0] || fp.image } : fp)),
    }));
  };

  const reset = () => {
    setForm(empty);
    setEditingId(null);
  };

  const startEdit = (p) => {
    setEditingId(p._id);
    setForm({
      name: p.name || '',
      brand: p.brand || '',
      sku: p.sku || '',
      category: p.category?._id || p.category || '',
      listingType: p.listingType || 'sale',
      propertyLabel: p.propertyLabel || '',
      availability: p.availability || 'available',
      furnishing: p.furnishing || 'na',
      description: p.description || '',
      content: p.content || '',
      price: p.price ?? '',
      compareAtPrice: p.compareAtPrice ?? '',
      pricePeriod: p.pricePeriod || (p.listingType === 'rent' ? 'month' : 'once'),
      pricePrefix: p.pricePrefix || '',
      priceSuffix: p.priceSuffix || '',
      priceUnit: p.priceUnit || '',
      priceOnCall: Boolean(p.priceOnCall),
      afterPriceLabel: p.afterPriceLabel || '',
      bedrooms: String(p.bedrooms ?? 0),
      bathrooms: String(p.bathrooms ?? 0),
      toilets: String(p.toilets ?? 0),
      rooms: String(p.rooms ?? 0),
      garages: String(p.garages ?? 0),
      garageSizeSqm: p.garageSizeSqm ?? '',
      parkingSpaces: String(p.parkingSpaces ?? 0),
      areaSqm: p.areaSqm ?? '',
      landSizeSqm: p.landSizeSqm ?? '',
      yearBuilt: p.yearBuilt ?? '',
      floors: p.floors ?? '',
      unitFloor: p.unitFloor ?? '',
      energyClass: p.energyClass || '',
      energyIndex: p.energyIndex || '',
      amenities: Array.isArray(p.amenities) ? [...p.amenities] : [],
      address: p.address || '',
      zip: p.zip || '',
      country: p.country || 'Ghana',
      mapAddress: p.mapAddress || '',
      region: p.location?.region || 'Greater Accra',
      city: p.location?.city || '',
      suburb: p.location?.suburb || '',
      lat: p.location?.lat ?? '',
      lng: p.location?.lng ?? '',
      images: p.images || [],
      videoUrl: p.videoUrl || '',
      virtualTourUrl: p.virtualTourUrl || '',
      floorPlans: Array.isArray(p.floorPlans) && p.floorPlans.length
        ? p.floorPlans.map((fp) => ({
            title: fp.title || '',
            description: fp.description || '',
            image: fp.image || '',
            sizeSqm: fp.sizeSqm ?? '',
            bedrooms: fp.bedrooms ?? '',
            bathrooms: fp.bathrooms ?? '',
            price: fp.price ?? '',
          }))
        : [],
      documents: Array.isArray(p.documents)
        ? p.documents.map((d) => ({ label: d.label || '', url: d.url || '' }))
        : [],
      nearbyPlaces: Array.isArray(p.nearbyPlaces)
        ? p.nearbyPlaces.map((n) => ({
            name: n.name || '',
            type: n.type || 'other',
            distanceKm: n.distanceKm ?? '',
            durationMin: n.durationMin ?? '',
          }))
        : [],
      additionalFields: Array.isArray(p.additionalFields)
        ? p.additionalFields.map((f) => ({ label: f.label || '', value: f.value || '' }))
        : [],
      seo: {
        title: p.seo?.title || '',
        description: p.seo?.description || '',
        keywords: p.seo?.keywords || '',
        canonicalUrl: p.seo?.canonicalUrl || '',
        ogImage: p.seo?.ogImage || '',
      },
      privateNote: p.privateNote || '',
      specs: Array.isArray(p.specs) && p.specs.length
        ? p.specs.map((s) => ({ key: s.key || '', value: s.value || '' }))
        : [],
      expiryDays: p.expiresAt
        ? String(Math.max(1, Math.round((new Date(p.expiresAt).getTime() - Date.now()) / 86400000)))
        : '90',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const body = {
      name: form.name,
      brand: form.brand,
      sku: form.sku || undefined,
      category: form.category,
      listingType: form.listingType,
      propertyLabel: form.propertyLabel || '',
      availability: form.availability,
      furnishing: form.furnishing,
      description: form.description,
      content: form.content,
      price: form.priceOnCall ? Number(form.price) || 0 : Number(form.price),
      compareAtPrice: form.compareAtPrice === '' ? undefined : Number(form.compareAtPrice),
      pricePeriod: form.listingType === 'rent'
        ? (form.pricePeriod === 'once' ? 'month' : form.pricePeriod)
        : 'once',
      pricePrefix: form.pricePrefix,
      priceSuffix: form.priceSuffix,
      priceUnit: form.priceUnit || '',
      priceOnCall: form.priceOnCall,
      afterPriceLabel: form.afterPriceLabel,
      bedrooms: Number(form.bedrooms) || 0,
      bathrooms: Number(form.bathrooms) || 0,
      toilets: Number(form.toilets) || 0,
      rooms: Number(form.rooms) || 0,
      garages: Number(form.garages) || 0,
      garageSizeSqm: numOrEmpty(form.garageSizeSqm),
      parkingSpaces: Number(form.parkingSpaces) || 0,
      areaSqm: numOrEmpty(form.areaSqm),
      landSizeSqm: numOrEmpty(form.landSizeSqm),
      yearBuilt: numOrEmpty(form.yearBuilt),
      floors: numOrEmpty(form.floors),
      unitFloor: numOrEmpty(form.unitFloor),
      energyClass: form.energyClass || '',
      energyIndex: form.energyIndex,
      amenities: form.amenities,
      address: form.address,
      zip: form.zip,
      country: form.country,
      mapAddress: form.mapAddress,
      location: {
        region: form.region,
        city: form.city,
        suburb: form.suburb,
        lat: form.lat === '' ? undefined : Number(form.lat),
        lng: form.lng === '' ? undefined : Number(form.lng),
      },
      images: form.images,
      videoUrl: form.videoUrl,
      virtualTourUrl: form.virtualTourUrl,
      floorPlans: form.floorPlans,
      documents: (form.documents || []).filter((d) => d.label?.trim() && d.url?.trim()),
      nearbyPlaces: form.nearbyPlaces,
      additionalFields: form.additionalFields,
      seo: form.seo,
      privateNote: form.privateNote,
      specs: (form.specs || []).filter((s) => s.key?.trim() && s.value?.trim()),
      stock: 1,
      expiresAt: form.expiryDays
        ? new Date(Date.now() + Number(form.expiryDays) * 86400000).toISOString()
        : undefined,
    };
    try {
      if (editingId) {
        await api(`/vendor/products/${editingId}`, { method: 'PATCH', body });
        setMsg('Listing updated. Sensitive edits may need re-approval.');
      } else {
        const d = await api('/vendor/products', { method: 'POST', body });
        setMsg(d.message || 'Listing submitted');
      }
      reset();
      load();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const proposeCategory = async () => {
    if (!newCat.trim()) return;
    try {
      const d = await api('/categories/propose', { method: 'POST', body: { name: newCat.trim() } });
      setMsg(d.message || 'Property type submitted');
      setNewCat('');
      if (d.existed && d.category?.status === 'approved') setForm((f) => ({ ...f, category: d.category._id }));
    } catch (e) {
      setMsg(e.message);
    }
  };

  const updateListItem = (key, index, field, value) => {
    setForm((f) => ({
      ...f,
      [key]: f[key].map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  };

  const removeListItem = (key, index) => {
    setForm((f) => ({ ...f, [key]: f[key].filter((_, i) => i !== index) }));
  };

  return (
    <div>
      <h1>Listings</h1>
      {msg && <div className="alert">{msg}</div>}

      <form className="card property-form" onSubmit={save}>
        <div className="property-form-head">
          <h3>{editingId ? 'Edit listing' : 'List a property'}</h3>
          <p className="muted small">Professional listing details for buyers and SEO.</p>
        </div>

        <section className="property-section">
          <h4>Basic</h4>
          <div className="form-row">
            <label>Title<input required value={form.name} onChange={set('name')} placeholder="e.g. 3-bed apartment in East Legon" /></label>
            <label>Developer / estate<input value={form.brand} onChange={set('brand')} placeholder="Optional" /></label>
            <label>Ref / SKU<input value={form.sku} onChange={set('sku')} placeholder="NH-EL-301" /></label>
          </div>
          <div className="form-row">
            <label>Property type
              <select required value={form.category} onChange={set('category')}>
                <option value="">Select…</option>
                {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            <label>For
              <select value={form.listingType} onChange={(e) => setForm({
                ...form,
                listingType: e.target.value,
                pricePeriod: e.target.value === 'rent' ? 'month' : 'once',
              })}>
                <option value="sale">Sale</option>
                <option value="rent">Rent</option>
              </select>
            </label>
            <label>Label
              <select value={form.propertyLabel} onChange={set('propertyLabel')}>
                {PROPERTY_LABELS.map((o) => <option key={o.value || 'none'} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label>Availability
              <select value={form.availability} onChange={set('availability')}>
                <option value="available">Available</option>
                <option value="under_offer">Under offer</option>
                <option value="sold">Sold</option>
                <option value="rented">Rented</option>
              </select>
            </label>
            <label>Listing live for
              <select value={form.expiryDays} onChange={set('expiryDays')}>
                <option value="30">30 days</option>
                <option value="60">60 days</option>
                <option value="90">90 days</option>
              </select>
            </label>
          </div>
          <label>Short description<textarea rows={3} value={form.description} onChange={set('description')} /></label>
          <label>Full content<textarea rows={5} value={form.content} onChange={set('content')} placeholder="Longer listing copy (optional)" /></label>
          <div className="form-row">
            <label>Missing property type?<input placeholder="Propose new type" value={newCat} onChange={(e) => setNewCat(e.target.value)} /></label>
            <button type="button" className="btn btn-outline" onClick={proposeCategory}>Send for approval</button>
          </div>
        </section>

        <section className="property-section">
          <h4>Price</h4>
          <label className="check-inline">
            <input type="checkbox" checked={form.priceOnCall} onChange={set('priceOnCall')} />
            Price on call
          </label>
          <div className="form-row">
            <label>Price (GH₵)
              <input
                required={!form.priceOnCall}
                type="number"
                min={0}
                step="0.01"
                value={form.price}
                onChange={set('price')}
                disabled={form.priceOnCall}
              />
            </label>
            <label>Compare-at<input type="number" min={0} step="0.01" value={form.compareAtPrice} onChange={set('compareAtPrice')} /></label>
            {form.listingType === 'rent' && (
              <label>Price period
                <select value={form.pricePeriod} onChange={set('pricePeriod')}>
                  <option value="month">Per month</option>
                  <option value="week">Per week</option>
                  <option value="year">Per year</option>
                  <option value="day">Per day</option>
                </select>
              </label>
            )}
            <label>Unit
              <select value={form.priceUnit} onChange={set('priceUnit')}>
                <option value="">None</option>
                <option value="thousand">Thousand</option>
                <option value="million">Million</option>
                <option value="billion">Billion</option>
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>Prefix<input value={form.pricePrefix} onChange={set('pricePrefix')} placeholder="From" /></label>
            <label>Suffix<input value={form.priceSuffix} onChange={set('priceSuffix')} placeholder="negotiable" /></label>
            <label>After price label<input value={form.afterPriceLabel} onChange={set('afterPriceLabel')} placeholder="/mo, starting from" /></label>
          </div>
        </section>

        <section className="property-section">
          <h4>Details</h4>
          <div className="form-row">
            <label>Bedrooms<input type="number" min={0} value={form.bedrooms} onChange={set('bedrooms')} /></label>
            <label>Bathrooms<input type="number" min={0} step="0.5" value={form.bathrooms} onChange={set('bathrooms')} /></label>
            <label>Toilets<input type="number" min={0} value={form.toilets} onChange={set('toilets')} /></label>
            <label>Rooms<input type="number" min={0} value={form.rooms} onChange={set('rooms')} /></label>
          </div>
          <div className="form-row">
            <label>Garages<input type="number" min={0} value={form.garages} onChange={set('garages')} /></label>
            <label>Garage size (m²)<input type="number" min={0} value={form.garageSizeSqm} onChange={set('garageSizeSqm')} /></label>
            <label>Parking<input type="number" min={0} value={form.parkingSpaces} onChange={set('parkingSpaces')} /></label>
            <label>Furnishing
              <select value={form.furnishing} onChange={set('furnishing')}>
                <option value="na">N/A</option>
                <option value="furnished">Furnished</option>
                <option value="semi_furnished">Semi-furnished</option>
                <option value="unfurnished">Unfurnished</option>
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>Area (m²)<input type="number" min={0} value={form.areaSqm} onChange={set('areaSqm')} /></label>
            <label>Land size (m²)<input type="number" min={0} value={form.landSizeSqm} onChange={set('landSizeSqm')} /></label>
            <label>Year built<input type="number" min={1800} value={form.yearBuilt} onChange={set('yearBuilt')} /></label>
            <label>Floors<input type="number" min={0} value={form.floors} onChange={set('floors')} /></label>
            <label>Unit floor<input type="number" value={form.unitFloor} onChange={set('unitFloor')} /></label>
          </div>
          <div className="form-row">
            <label>Energy class
              <select value={form.energyClass} onChange={set('energyClass')}>
                <option value="">—</option>
                {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>Energy index<input value={form.energyIndex} onChange={set('energyIndex')} placeholder="e.g. 85 kWh/m²" /></label>
          </div>
        </section>

        <section className="property-section">
          <h4>Features</h4>
          <div className="feature-grid">
            {DEFAULT_PROPERTY_FEATURES.map((feature) => (
              <label key={feature} className="feature-check">
                <input
                  type="checkbox"
                  checked={form.amenities.includes(feature)}
                  onChange={() => toggleFeature(feature)}
                />
                <span>{feature}</span>
              </label>
            ))}
          </div>
          {form.amenities.filter((a) => !DEFAULT_PROPERTY_FEATURES.includes(a)).length > 0 && (
            <p className="muted small">
              Custom: {form.amenities.filter((a) => !DEFAULT_PROPERTY_FEATURES.includes(a)).join(', ')}
            </p>
          )}
        </section>

        <section className="property-section">
          <h4>Location</h4>
          <LocationFields
            required
            showSuburb
            region={form.region}
            city={form.city}
            suburb={form.suburb}
            onChange={({ region, city, suburb }) => setForm((f) => ({ ...f, region, city, suburb }))}
          />
          <div className="form-row">
            <label>ZIP / postal<input value={form.zip} onChange={set('zip')} /></label>
          </div>
          <div className="form-row">
            <label>Street address<input value={form.address} onChange={set('address')} /></label>
            <label>Country<input value={form.country} onChange={set('country')} /></label>
          </div>
          <label>Map address<input value={form.mapAddress} onChange={set('mapAddress')} placeholder="Full address for maps" /></label>
          <div className="form-row">
            <label>Latitude<input type="number" step="any" value={form.lat} onChange={set('lat')} placeholder="5.6037" /></label>
            <label>Longitude<input type="number" step="any" value={form.lng} onChange={set('lng')} placeholder="-0.1870" /></label>
          </div>

          <div className="specs-editor">
            <div className="specs-editor-head">
              <strong>Nearby places</strong>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, nearbyPlaces: [...f.nearbyPlaces, emptyNearby()] }))}>
                Add place
              </button>
            </div>
            {form.nearbyPlaces.map((place, i) => (
              <div key={i} className="spec-row nearby-row">
                <input placeholder="Name" value={place.name} onChange={(e) => updateListItem('nearbyPlaces', i, 'name', e.target.value)} />
                <select value={place.type} onChange={(e) => updateListItem('nearbyPlaces', i, 'type', e.target.value)}>
                  {NEARBY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <input type="number" min={0} step="0.1" placeholder="km" value={place.distanceKm} onChange={(e) => updateListItem('nearbyPlaces', i, 'distanceKm', e.target.value)} />
                <input type="number" min={0} placeholder="min" value={place.durationMin} onChange={(e) => updateListItem('nearbyPlaces', i, 'durationMin', e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeListItem('nearbyPlaces', i)}>Remove</button>
              </div>
            ))}
          </div>
        </section>

        <section className="property-section">
          <h4>Media</h4>
          <label className="btn btn-outline btn-sm" style={{ width: 'fit-content' }}>
            Upload gallery photos
            <input hidden type="file" accept="image/*" multiple onChange={(e) => { uploadGallery(e.target.files); e.target.value = ''; }} />
          </label>
          <div className="thumb-row">
            {form.images.map((u) => (
              <div key={u} className="thumb-item">
                <img src={u} alt="" />
                <button type="button" className="thumb-remove" onClick={() => removeImage(u)} aria-label="Remove">×</button>
              </div>
            ))}
          </div>
          <div className="form-row">
            <label>Video URL<input value={form.videoUrl} onChange={set('videoUrl')} placeholder="YouTube or Vimeo link" /></label>
            <label>Virtual tour URL<input value={form.virtualTourUrl} onChange={set('virtualTourUrl')} placeholder="Matterport / 360 tour" /></label>
          </div>

          <div className="specs-editor">
            <div className="specs-editor-head">
              <strong>Floor plans</strong>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, floorPlans: [...f.floorPlans, emptyFloorPlan()] }))}>
                Add floor plan
              </button>
            </div>
            {form.floorPlans.map((fp, i) => (
              <div key={i} className="floor-plan-editor">
                <div className="form-row">
                  <label>Title<input value={fp.title} onChange={(e) => updateListItem('floorPlans', i, 'title', e.target.value)} /></label>
                  <label>Size (m²)<input type="number" min={0} value={fp.sizeSqm} onChange={(e) => updateListItem('floorPlans', i, 'sizeSqm', e.target.value)} /></label>
                  <label>Beds<input type="number" min={0} value={fp.bedrooms} onChange={(e) => updateListItem('floorPlans', i, 'bedrooms', e.target.value)} /></label>
                  <label>Baths<input type="number" min={0} step="0.5" value={fp.bathrooms} onChange={(e) => updateListItem('floorPlans', i, 'bathrooms', e.target.value)} /></label>
                  <label>Price<input type="number" min={0} value={fp.price} onChange={(e) => updateListItem('floorPlans', i, 'price', e.target.value)} /></label>
                </div>
                <label>Description<input value={fp.description} onChange={(e) => updateListItem('floorPlans', i, 'description', e.target.value)} /></label>
                <div className="form-row" style={{ alignItems: 'center' }}>
                  <label className="btn btn-outline btn-sm" style={{ width: 'fit-content' }}>
                    Upload plan image
                    <input hidden type="file" accept="image/*" onChange={(e) => { uploadFloorPlanImage(i, e.target.files); e.target.value = ''; }} />
                  </label>
                  {fp.image && <img src={fp.image} alt="" className="floor-plan-thumb" />}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => removeListItem('floorPlans', i)}>Remove</button>
                </div>
              </div>
            ))}
          </div>

          <div className="specs-editor">
            <div className="specs-editor-head">
              <strong>Documents</strong>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, documents: [...f.documents, { label: '', url: '' }] }))}>
                Add document
              </button>
            </div>
            {form.documents.map((doc, i) => (
              <div key={i} className="spec-row">
                <input placeholder="Label" value={doc.label} onChange={(e) => updateListItem('documents', i, 'label', e.target.value)} />
                <input placeholder="URL" value={doc.url} onChange={(e) => updateListItem('documents', i, 'url', e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeListItem('documents', i)}>Remove</button>
              </div>
            ))}
          </div>
        </section>

        <section className="property-section">
          <h4>SEO</h4>
          <div className="form-row">
            <label>SEO title<input value={form.seo.title} onChange={setSeo('title')} maxLength={70} /></label>
            <label>Canonical URL<input value={form.seo.canonicalUrl} onChange={setSeo('canonicalUrl')} /></label>
          </div>
          <label>Meta description<textarea rows={2} value={form.seo.description} onChange={setSeo('description')} maxLength={320} /></label>
          <div className="form-row">
            <label>Keywords<input value={form.seo.keywords} onChange={setSeo('keywords')} placeholder="apartment, East Legon" /></label>
            <label>OG image URL<input value={form.seo.ogImage} onChange={setSeo('ogImage')} /></label>
          </div>
        </section>

        <section className="property-section">
          <h4>Additional fields</h4>
          <div className="specs-editor">
            <div className="specs-editor-head">
              <strong>Custom fields</strong>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, additionalFields: [...f.additionalFields, emptyField()] }))}>
                Add field
              </button>
            </div>
            {form.additionalFields.map((field, i) => (
              <div key={i} className="spec-row">
                <input placeholder="Label" value={field.label} onChange={(e) => updateListItem('additionalFields', i, 'label', e.target.value)} />
                <input placeholder="Value" value={field.value} onChange={(e) => updateListItem('additionalFields', i, 'value', e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeListItem('additionalFields', i)}>Remove</button>
              </div>
            ))}
          </div>
          <div className="specs-editor">
            <div className="specs-editor-head">
              <strong>Extra specs</strong>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, specs: [...f.specs, { key: '', value: '' }] }))}>
                Add row
              </button>
            </div>
            {form.specs.map((s, i) => (
              <div key={i} className="spec-row">
                <input placeholder="Label" value={s.key} onChange={(e) => updateListItem('specs', i, 'key', e.target.value)} />
                <input placeholder="Value" value={s.value} onChange={(e) => updateListItem('specs', i, 'value', e.target.value)} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeListItem('specs', i)}>Remove</button>
              </div>
            ))}
          </div>
        </section>

        <section className="property-section">
          <h4>Private note</h4>
          <label>
            Internal note (agents only)
            <textarea rows={3} value={form.privateNote} onChange={set('privateNote')} placeholder="Not shown publicly" />
          </label>
        </section>

        <div className="form-row property-form-actions" style={{ alignItems: 'center' }}>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Update listing' : 'Submit listing'}</button>
          {editingId && (
            <button type="button" className="btn btn-outline" onClick={reset}>Cancel edit</button>
          )}
        </div>
      </form>

      <div className="table-like">
        {(data?.products || []).map((p) => (
          <div key={p._id} className={`card product-row ${p.isBoosted ? 'pcard-boosted' : ''}`}>
            <img src={p.images?.[0] || FALLBACK_IMG} alt="" />
            <div>
              <strong>{p.name}</strong>
              <span className="muted small">
                {listingTypeLabel?.(p.listingType) || p.listingType || 'sale'} · {p.bedrooms ?? 0} bed · {p.status}
                {p.isBoosted ? ' · Featured' : ''}
              </span>
            </div>
            <strong>{formatPrice(p.price, p)}</strong>
            <span>{p.availability || 'available'}</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(p)}>Edit</button>
          </div>
        ))}
      </div>
    </div>
  );
}
