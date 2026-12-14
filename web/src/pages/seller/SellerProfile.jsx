import { useEffect, useState } from 'react';
import { api, uploadFiles } from '../../lib/api';
import LocationFields from '../../components/LocationFields';

export default function SellerProfile() {
  const [vendor, setVendor] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/vendors/me/profile').then((d) => setVendor(d.vendor));
  }, []);

  if (!vendor) return <div className="skeleton block" />;

  const set = (k, v) => setVendor((x) => ({ ...x, [k]: v }));

  const upload = async (field, files) => {
    const urls = await uploadFiles(files, 'vendors');
    set(field, urls[0]);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const d = await api('/vendors/me/profile', {
        method: 'PATCH',
        body: {
          shopName: vendor.shopName,
          tagline: vendor.tagline,
          about: vendor.about,
          logo: vendor.logo,
          coverImage: vendor.coverImage,
          phone: vendor.phone,
          whatsapp: vendor.whatsapp,
          city: vendor.city,
          region: vendor.region,
          address: vendor.address,
          bank: vendor.bank,
        },
      });
      setVendor(d.vendor);
      setMsg('Profile saved');
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1>Profile</h1>
      {msg && <div className="alert">{msg}</div>}
      <form className="card sell-form" onSubmit={save}>
        <div className="form-row">
          <label>Shop name<input value={vendor.shopName || ''} onChange={(e) => set('shopName', e.target.value)} /></label>
          <label>Tagline<input value={vendor.tagline || ''} onChange={(e) => set('tagline', e.target.value)} /></label>
        </div>
        <label>About<textarea rows={4} value={vendor.about || ''} onChange={(e) => set('about', e.target.value)} /></label>
        <div className="form-row">
          <label className="btn btn-outline btn-sm">
            Upload logo
            <input hidden type="file" accept="image/*" onChange={(e) => upload('logo', e.target.files)} />
          </label>
          <label className="btn btn-outline btn-sm">
            Upload cover
            <input hidden type="file" accept="image/*" onChange={(e) => upload('coverImage', e.target.files)} />
          </label>
        </div>
        {(vendor.logo || vendor.coverImage) && (
          <div className="thumb-row">
            {vendor.logo && <img src={vendor.logo} alt="logo" />}
            {vendor.coverImage && <img src={vendor.coverImage} alt="cover" />}
          </div>
        )}
        <h3>Location</h3>
        <LocationFields
          region={vendor.region || 'Greater Accra'}
          city={vendor.city || ''}
          onChange={({ region, city }) => setVendor((x) => ({ ...x, region, city }))}
        />
        <label>Address<input value={vendor.address || ''} onChange={(e) => set('address', e.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      </form>
    </div>
  );
}
