import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, Check, CheckCircle2, Copy, CreditCard, FileText, Image as ImageIcon, LayoutGrid, Plus, Smartphone,
  Store, Trash2, TriangleAlert, Wallet, Zap, Store as MarketplaceIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/ui';
import ImageUploader from '../components/ImageUploader';

const TABS = [
  { key: 'content', label: 'Content', icon: FileText },
  { key: 'homepage', label: 'Homepage', icon: LayoutGrid },
  { key: 'branding', label: 'Branding', icon: ImageIcon },
  { key: 'store', label: 'Catalog layout', icon: Store },
  { key: 'marketplace', label: 'Listings & approval', icon: MarketplaceIcon },
  { key: 'payments', label: 'Boost payments', icon: Wallet },
  { key: 'apps', label: 'Apps & maintenance', icon: Smartphone },
];

const ANNOUNCEMENT_ICONS = [
  ['map', 'Location'], ['shield', 'Trust'], ['phone', 'Phone'], ['sparkles', 'New'],
  ['tag', 'Offer'], ['clock', 'Time'], ['gift', 'Gift'], ['truck', 'Update'],
];

const ONLINE = ['mobile_money', 'card'];

/** Artwork size designers should export. Displayed height on the site is separate (heightPx). */
export const HERO_BANNER_SPEC = {
  width: 1920,
  height: 720,
  ratio: '8:3',
  maxKb: 500,
  format: 'JPG or WebP',
};

function HeroBannerPanel({ content, onContent }) {
  const carousel = content.heroCarousel || { heightPx: 560, intervalMs: 5500, banners: [] };
  const banners = carousel.banners || [];
  const list = useList(banners, (v) => onContent({ ...content, heroCarousel: { ...carousel, banners: v } }));
  const setCarousel = (patch) => onContent({ ...content, heroCarousel: { ...carousel, ...patch } });
  const num = (v) => (v === '' ? '' : Number(v));
  const spec = HERO_BANNER_SPEC;

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>Homepage hero carousel</h3>
          <p className="muted small">
            Banners rotate on the public homepage. Upload, reorder, hide, or delete any slide.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={banners.length >= 12}
          onClick={() => list.add({ image: '', title: '', subtitle: '', ctaLabel: 'Browse homes', link: '/listings', enabled: true })}
        >
          <Plus size={15} /> Add banner
        </button>
      </div>

      <div className="banner-spec">
        <strong>Design size for artwork</strong>
        <ul>
          <li><span>Export canvas</span> <code>{spec.width} × {spec.height} px</code> ({spec.ratio} landscape)</li>
          <li><span>On the website</span> full browser width × <code>{carousel.heightPx || 560} px</code> tall (image is cropped with object-fit cover)</li>
          <li><span>Safe text area</span> keep titles in the <strong>lower-left 40%</strong> — the rest can be cropped on mobile</li>
          <li><span>File</span> {spec.format}, under {spec.maxKb} KB</li>
        </ul>
      </div>

      <div className="form-row three">
        <Field label="Displayed height (px)" hint="(220–720, how tall the hero is on the site)">
          <input type="number" min="220" max="720" value={carousel.heightPx ?? 560} onChange={(e) => setCarousel({ heightPx: num(e.target.value) })} />
        </Field>
        <Field label="Auto-rotate every (ms)" hint="(2000–20000)">
          <input type="number" min="2000" max="20000" step="500" value={carousel.intervalMs ?? 5500} onChange={(e) => setCarousel({ intervalMs: num(e.target.value) })} />
        </Field>
        <Field label="Live banners">
          <input readOnly value={`${banners.filter((b) => b.enabled !== false && b.image).length} showing / ${banners.length} total`} />
        </Field>
      </div>

      {banners.map((b, i) => (
        <div key={b._id || i} className="banner-edit">
          <div className="banner-edit-head">
            <strong>Banner {i + 1}</strong>
            <label className="toggle compact">
              <input type="checkbox" checked={b.enabled !== false} onChange={(e) => list.set(i, { enabled: e.target.checked })} />
              <span>{b.enabled !== false ? 'Active' : 'Inactive'}</span>
            </label>
            <ListControls index={i} length={banners.length} onMove={list.move} onRemove={list.remove} />
          </div>
          <ImageUploader
            folder="banners"
            aspect="wide"
            value={b.image}
            onChange={(image) => list.set(i, { image })}
            hint={`Upload ${spec.width}×${spec.height}px (${spec.ratio}). This is the homepage hero — wide landscape only.`}
          />
          <div className="form-row">
            <Field label="Title"><input value={b.title || ''} onChange={(e) => list.set(i, { title: e.target.value })} /></Field>
            <Field label="Subtitle"><input value={b.subtitle || ''} onChange={(e) => list.set(i, { subtitle: e.target.value })} /></Field>
          </div>
          <div className="form-row">
            <Field label="Button label"><input value={b.ctaLabel || ''} onChange={(e) => list.set(i, { ctaLabel: e.target.value })} /></Field>
            <Field label="Link" hint="(path or URL)"><input value={b.link || ''} placeholder="/listings or /listing/slug" onChange={(e) => list.set(i, { link: e.target.value })} /></Field>
          </div>
        </div>
      ))}
      {banners.length === 0 && (
        <p className="muted small">No banners — the fallback hero text below will show instead.</p>
      )}
    </section>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('content');
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [integrations, setIntegrations] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setLoadError(null);
    api('/admin/settings')
      .then((d) => {
        setSaved(d.settings);
        setDraft(structuredClone(d.settings));
        setIntegrations(d.integrations || {});
      })
      .catch((err) => setLoadError(err.message || 'Could not load settings'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const dirty = useMemo(() => saved && JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loading && !draft) return <div className="skeleton tall" style={{ minHeight: 320 }} />;
  if (loadError && !draft) {
    return (
      <>
        <PageHeader title="Settings" subtitle="Control what visitors see on the website and mobile app." />
        <div className="alert"><TriangleAlert size={16} /> {loadError}</div>
        <button type="button" className="btn btn-primary" onClick={load}>Try again</button>
      </>
    );
  }
  if (!draft) return null;

  const update = (section, value) => setDraft((d) => ({ ...d, [section]: value }));
  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const { branding, content, store, apps, payments, marketplace } = draft;
      const d = await api('/admin/settings', { method: 'PATCH', body: { branding, content, store, apps, payments, marketplace } });
      setSaved(d.settings);
      setDraft(structuredClone(d.settings));
      setNotice({ type: 'ok', text: 'Saved. Changes are live on the website and app.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Control what visitors see on the website and mobile app." />
      <div className="tabs-bar">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {notice && <div className={notice.type === 'ok' ? 'alert ok' : 'alert'}>{notice.text}</div>}

      <div className="settings-body">
        {tab === 'content' && <ContentTab value={draft.content} onChange={(v) => update('content', v)} />}
        {tab === 'homepage' && (
          <HomepageTab
            content={draft.content}
            store={draft.store}
            onContent={(v) => update('content', v)}
            onStore={(v) => update('store', v)}
          />
        )}
        {tab === 'branding' && <BrandingTab value={draft.branding} onChange={(v) => update('branding', v)} />}
        {tab === 'store' && <StoreTab value={draft.store} onChange={(v) => update('store', v)} />}
        {tab === 'marketplace' && (
          <MarketplaceTab
            value={draft.marketplace || {}}
            onChange={(v) => update('marketplace', v)}
          />
        )}
        {tab === 'payments' && (
          <PaymentsTab value={draft.payments} onChange={(v) => update('payments', v)} integrations={integrations} />
        )}
        {tab === 'apps' && <AppsTab value={draft.apps} onChange={(v) => update('apps', v)} />}
      </div>

      <div className={`save-bar ${dirty ? 'show' : ''}`}>
        <span>You have unsaved changes</span>
        <button className="btn btn-outline btn-sm" onClick={() => setDraft(structuredClone(saved))} disabled={saving}>Discard</button>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </>
  );
}

// ---------- shared bits ----------

function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}{hint && <em> {hint}</em>}</span>
      {children}
    </label>
  );
}

const bind = (obj, onChange, key, transform = (v) => v) => ({
  value: obj[key] ?? '',
  onChange: (e) => onChange({ ...obj, [key]: transform(e.target.value) }),
});

function ListControls({ index, length, onMove, onRemove }) {
  return (
    <div className="list-controls">
      <button type="button" className="icon-btn" disabled={index === 0} onClick={() => onMove(index, -1)} title="Move up"><ArrowUp size={15} /></button>
      <button type="button" className="icon-btn" disabled={index === length - 1} onClick={() => onMove(index, 1)} title="Move down"><ArrowDown size={15} /></button>
      <button type="button" className="icon-btn danger" onClick={() => onRemove(index)} title="Remove"><Trash2 size={15} /></button>
    </div>
  );
}

function useList(list, onChange) {
  return {
    set: (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x))),
    move: (i, dir) => {
      const next = [...list];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      onChange(next);
    },
    remove: (i) => onChange(list.filter((_, j) => j !== i)),
    add: (item) => onChange([...list, item]),
  };
}

// ---------- tabs ----------

function ContentTab({ value, onChange }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const ann = useList(value.announcements, (v) => set('announcements', v));
  const faqs = useList(value.faqs, (v) => set('faqs', v));
  const pages = useList(value.pages, (v) => set('pages', v));
  const [openPage, setOpenPage] = useState(value.pages[0]?.slug);

  return (
    <div className="stack">
      <HeroBannerPanel content={value} onContent={onChange} />

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Header announcements</h3>
            <p className="muted small">The thin bar at the very top of the website. Keep each one short.</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" disabled={value.announcements.length >= 5} onClick={() => ann.add({ icon: 'tag', text: '' })}>
            <Plus size={15} /> Add
          </button>
        </div>
        {value.announcements.map((a, i) => (
          <div key={i} className="list-row">
            <select value={a.icon} onChange={(e) => ann.set(i, { icon: e.target.value })}>
              {ANNOUNCEMENT_ICONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input value={a.text} maxLength={90} placeholder="e.g. Verified listings from home owners and agencies" onChange={(e) => ann.set(i, { text: e.target.value })} />
            <ListControls index={i} length={value.announcements.length} onMove={ann.move} onRemove={ann.remove} />
          </div>
        ))}
        {value.announcements.length === 0 && <p className="muted small">No announcements. The top bar will be hidden.</p>}
      </section>

      <section className="panel">
        <h3>Fallback hero text</h3>
        <p className="muted small">Only shown if every banner is removed or deactivated.</p>
        <div className="form-row">
          <Field label="Small label above the title"><input {...bind(value.hero || {}, (v) => set('hero', v), 'eyebrow')} /></Field>
          <Field label="Title"><input {...bind(value.hero || {}, (v) => set('hero', v), 'title')} /></Field>
        </div>
        <Field label="Highlighted line" hint="(shown in teal)"><input {...bind(value.hero || {}, (v) => set('hero', v), 'highlight')} /></Field>
        <Field label="Subtitle"><textarea rows={3} {...bind(value.hero || {}, (v) => set('hero', v), 'subtitle')} /></Field>
      </section>

      <section className="panel">
        <h3>Footer & contact information</h3>
        <Field label="About the store"><textarea rows={3} {...bind(value.footer, (v) => set('footer', v), 'about')} /></Field>
        <div className="form-row">
          <Field label="Phone"><input {...bind(value.footer, (v) => set('footer', v), 'phone')} /></Field>
          <Field label="Email"><input type="email" {...bind(value.footer, (v) => set('footer', v), 'email')} /></Field>
        </div>
        <div className="form-row">
          <Field label="Address"><input {...bind(value.footer, (v) => set('footer', v), 'address')} /></Field>
          <Field label="Opening hours"><input {...bind(value.footer, (v) => set('footer', v), 'hours')} /></Field>
        </div>
        <p className="field-label">Social links <em className="muted">(leave empty to hide)</em></p>
        <div className="form-row">
          <Field label="WhatsApp number"><input placeholder="233240000000" {...bind(value.footer, (v) => set('footer', v), 'whatsapp')} /></Field>
          <Field label="Facebook URL"><input {...bind(value.footer, (v) => set('footer', v), 'facebook')} /></Field>
        </div>
        <div className="form-row three">
          <Field label="Instagram URL"><input {...bind(value.footer, (v) => set('footer', v), 'instagram')} /></Field>
          <Field label="TikTok URL"><input {...bind(value.footer, (v) => set('footer', v), 'tiktok')} /></Field>
          <Field label="X (Twitter) URL"><input {...bind(value.footer, (v) => set('footer', v), 'x')} /></Field>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Frequently asked questions</h3>
            <p className="muted small">Shown on the Help page of the website and in the app.</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => faqs.add({ question: '', answer: '' })}><Plus size={15} /> Add question</button>
        </div>
        {value.faqs.map((f, i) => (
          <div key={i} className="faq-edit">
            <div className="faq-edit-head">
              <input value={f.question} placeholder="Question" onChange={(e) => faqs.set(i, { question: e.target.value })} />
              <ListControls index={i} length={value.faqs.length} onMove={faqs.move} onRemove={faqs.remove} />
            </div>
            <textarea rows={2} value={f.answer} placeholder="Answer" onChange={(e) => faqs.set(i, { answer: e.target.value })} />
          </div>
        ))}
      </section>

      <section className="panel">
        <h3>Policies & terms</h3>
        <p className="muted small">Plain text. Leave a blank line between paragraphs. Each page is linked in the footer.</p>
        <div className="page-tabs">
          {value.pages.map((p) => (
            <button type="button" key={p.slug} className={openPage === p.slug ? 'active' : ''} onClick={() => setOpenPage(p.slug)}>{p.title || p.slug}</button>
          ))}
        </div>
        {value.pages.map((p, i) =>
          p.slug !== openPage ? null : (
            <div key={p.slug}>
              <Field label="Page title"><input value={p.title} onChange={(e) => pages.set(i, { title: e.target.value })} /></Field>
              <Field label="Content" hint={`· /page/${p.slug}`}>
                <textarea rows={14} value={p.body} onChange={(e) => pages.set(i, { body: e.target.value })} />
              </Field>
            </div>
          )
        )}
      </section>
    </div>
  );
}

function HomepageTab({ content, store, onContent, onStore }) {
  const flash = store.flashDeal || { enabled: true, title: 'Flash deals', subtitle: '', mode: 'end_of_day', showCountdown: true };
  const catalog = store.catalog || { gridColumnsDesktop: 5, cardImageHeightPx: 220, cardTitleSizePx: 13.5 };
  const setFlash = (patch) => onStore({ ...store, flashDeal: { ...flash, ...patch } });
  const setCatalog = (patch) => onStore({ ...store, catalog: { ...catalog, ...patch } });
  const num = (v) => (v === '' ? '' : Number(v));
  const toLocal = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return (
    <div className="stack">
      <section className="panel">
        <h3>Hero banners</h3>
        <p className="muted small">
          Upload, deactivate and size the rotating homepage banners on the <strong>Content</strong> tab
          ({HERO_BANNER_SPEC.width} × {HERO_BANNER_SPEC.height} px).
        </p>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><Zap size={16} style={{ verticalAlign: -2 }} /> Flash deals countdown</h3>
            <p className="muted small">Control the Flash deals block on the homepage without changing code.</p>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={flash.enabled !== false} onChange={(e) => setFlash({ enabled: e.target.checked })} />
            <span>Show flash deals</span>
          </label>
        </div>
        <div className="form-row">
          <Field label="Section title"><input value={flash.title || ''} onChange={(e) => setFlash({ title: e.target.value })} /></Field>
          <Field label="Subtitle"><input value={flash.subtitle || ''} onChange={(e) => setFlash({ subtitle: e.target.value })} /></Field>
        </div>
        <div className="form-row">
          <Field label="Countdown mode">
            <select value={flash.mode || 'end_of_day'} onChange={(e) => setFlash({ mode: e.target.value })}>
              <option value="end_of_day">Resets every day at midnight</option>
              <option value="fixed">Ends at a fixed date & time</option>
            </select>
          </Field>
          <Field label="Show countdown timer">
            <label className="toggle" style={{ marginTop: 8 }}>
              <input type="checkbox" checked={flash.showCountdown !== false} onChange={(e) => setFlash({ showCountdown: e.target.checked })} />
              <span>{flash.showCountdown !== false ? 'Visible' : 'Hidden'}</span>
            </label>
          </Field>
        </div>
        {flash.mode === 'fixed' && (
          <Field label="Ends at">
            <input type="datetime-local" value={toLocal(flash.endsAt)} onChange={(e) => setFlash({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
          </Field>
        )}
      </section>

      <section className="panel">
        <h3>Product card size</h3>
        <p className="muted small">These values apply live on the website product grids (desktop first; mobile stays 2 columns).</p>
        <div className="form-row three">
          <Field label="Desktop columns" hint="(3–8 · default 5)">
            <input type="number" min="3" max="8" value={catalog.gridColumnsDesktop ?? 5} onChange={(e) => setCatalog({ gridColumnsDesktop: num(e.target.value) })} />
          </Field>
          <Field label="Title font size (px)" hint="(10–18 · default 13.5)">
            <input type="number" min="10" max="18" step="0.5" value={catalog.cardTitleSizePx ?? 13.5} onChange={(e) => setCatalog({ cardTitleSizePx: num(e.target.value) })} />
          </Field>
          <Field label="Card image height (px)" hint="(mobile app · 100–320)">
            <input type="number" min="100" max="320" value={catalog.cardImageHeightPx ?? 220} onChange={(e) => setCatalog({ cardImageHeightPx: num(e.target.value) })} />
          </Field>
        </div>
      </section>
    </div>
  );
}

function BrandingTab({ value, onChange }) {
  return (
    <div className="grid-2-1">
      <section className="panel">
        <h3>Site identity</h3>
        <Field label="Site name"><input {...bind(value, onChange, 'siteName')} maxLength={40} /></Field>
        <Field label="Tagline"><input {...bind(value, onChange, 'tagline')} maxLength={80} /></Field>
        <div className="field">
          <span>Logo</span>
          <ImageUploader
            aspect="logo"
            folder="branding"
            value={value.logoUrl}
            onChange={(logoUrl) => onChange({ ...value, logoUrl })}
            hint="A square PNG with a transparent background works best. Leave empty to use the built-in NovaHomes logo."
          />
        </div>
      </section>
      <section className="panel">
        <h3>Preview</h3>
        <div className="brand-preview">
          <img src={value.logoUrl || '/logo.png'} alt="" />
          <div>
            <strong>{value.siteName || 'NovaHomes'}</strong>
            <span>{value.tagline}</span>
          </div>
        </div>
        <p className="muted small">This is how the brand appears in the website header and the app.</p>
      </section>
    </div>
  );
}

function StoreTab({ value, onChange }) {
  const catalog = value.catalog || {};
  const setCatalog = (patch) => onChange({ ...value, catalog: { ...catalog, ...patch } });
  return (
    <div className="grid-2-1">
      <section className="panel">
        <h3>Browse grid</h3>
        <Field label="Desktop columns">
          <input type="number" min="2" max="6" value={catalog.gridColumnsDesktop ?? 4} onChange={(e) => setCatalog({ gridColumnsDesktop: Number(e.target.value) })} />
        </Field>
        <Field label="Card image height (px)">
          <input type="number" min="120" max="400" value={catalog.cardImageHeightPx ?? 220} onChange={(e) => setCatalog({ cardImageHeightPx: Number(e.target.value) })} />
        </Field>
        <Field label="Card title size (px)">
          <input type="number" min="12" max="20" step="0.5" value={catalog.cardTitleSizePx ?? 13.5} onChange={(e) => setCatalog({ cardTitleSizePx: Number(e.target.value) })} />
        </Field>
      </section>
      <section className="panel">
        <h3>Tip</h3>
        <p className="muted small">These controls only affect how property cards look on the public site.</p>
      </section>
    </div>
  );
}

function PaymentsTab({ value, onChange, integrations }) {
  const [copied, setCopied] = useState(false);
  const methods = value?.methods || [];
  const channels = value?.channels || [];
  const enabledMethods = methods.filter((m) => m.enabled);
  const activeChannel = channels.find((c) => c.enabled && c.implemented);
  const needsChannel = enabledMethods.some((m) => ONLINE.includes(m.key)) && !activeChannel;

  const toggleMethod = (key) => {
    const target = methods.find((m) => m.key === key);
    if (target?.enabled && enabledMethods.length === 1) return;
    onChange({ ...value, methods: methods.map((m) => (m.key === key ? { ...m, enabled: !m.enabled } : m)) });
  };
  const setMethod = (key, patch) =>
    onChange({ ...value, methods: methods.map((m) => (m.key === key ? { ...m, ...patch } : m)) });
  const activateChannel = (key) =>
    onChange({ ...value, channels: channels.map((c) => ({ ...c, enabled: c.key === key ? !c.enabled : false })) });

  const copy = async () => {
    if (!integrations?.webhookUrl) return;
    await navigator.clipboard.writeText(integrations.webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="stack">
      {needsChannel && (
        <div className="alert"><TriangleAlert size={16} /> Online payment is on, but no channel is active. Activate Paystack below for featured boosts.</div>
      )}

      <section className="panel">
        <h3>Payment methods</h3>
        <p className="muted small">Used for featured listing boosts. At least one method should stay on if boosts are enabled.</p>
        <div className="toggle-list">
          {methods.map((m) => (
            <div key={m.key} className={`toggle-card ${m.enabled ? 'on' : ''}`}>
              <span className="toggle-icon">{m.key === 'card' ? <CreditCard size={18} /> : m.key === 'mobile_money' ? <Smartphone size={18} /> : <Wallet size={18} />}</span>
              <div className="toggle-card-body">
                <input className="ghost-input strong" value={m.label} onChange={(e) => setMethod(m.key, { label: e.target.value })} />
                <input className="ghost-input muted small" value={m.description} onChange={(e) => setMethod(m.key, { description: e.target.value })} />
              </div>
              <label className="toggle">
                <input type="checkbox" checked={m.enabled} onChange={() => toggleMethod(m.key)} />
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>Payment channels</h3>
        <p className="muted small">Provider for Mobile Money and card. Only one active at a time.</p>
        <div className="toggle-list">
          {channels.map((c) => (
            <div key={c.key} className={`toggle-card ${c.enabled ? 'on' : ''} ${c.implemented ? '' : 'soon'}`}>
              <span className="toggle-icon"><Wallet size={18} /></span>
              <div className="toggle-card-body">
                <strong>{c.label}</strong>
                <span className="muted small">{c.description}</span>
                {!c.implemented && <span className="tag-mini">Coming soon</span>}
                {c.key === 'paystack' && (
                  <span className={`tag-mini ${integrations.paystackConfigured ? 'green' : 'amber'}`}>
                    {integrations.paystackConfigured ? `API keys connected · ${integrations.paystackMode} mode` : 'API keys missing in backend .env'}
                  </span>
                )}
              </div>
              <label className="toggle">
                <input type="checkbox" checked={c.enabled} disabled={!c.implemented} onChange={() => activateChannel(c.key)} />
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>Paystack webhook</h3>
        <p className="muted small">Paste this URL in Paystack → Settings → Webhooks.</p>
        <div className="copy-row">
          <code>{integrations.webhookUrl || '—'}</code>
          <button type="button" className="btn btn-outline btn-sm" onClick={copy} disabled={!integrations.webhookUrl}>
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
          </button>
        </div>
        <p className="muted small">Image storage: <strong>{integrations.storage === 'gcs' ? 'Google Cloud Storage' : 'local disk (development)'}</strong></p>
      </section>
    </div>
  );
}

function MarketplaceTab({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className="stack">
      <section className="panel">
        <h3>Listing moderation</h3>
        <label className="toggle">
          <input type="checkbox" checked={value.requireProductApproval !== false} onChange={(e) => set({ requireProductApproval: e.target.checked })} />
          <span>Require listing approval before properties go public</span>
        </label>
        <Field label="Default listing lifetime (days)" hint="Used when a lister does not pick 30 / 60 / 90">
          <input
            type="number"
            min="7"
            max="365"
            value={value.listingExpiryDays ?? 90}
            onChange={(e) => set({ listingExpiryDays: Number(e.target.value) || 90 })}
          />
        </Field>
        <label className="toggle">
          <input type="checkbox" checked={value.autoVerifiedBadgeOnApproval !== false} onChange={(e) => set({ autoVerifiedBadgeOnApproval: e.target.checked })} />
          <span>Auto-grant verified badge when KYC is approved</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={value.shareCustomerContactWithVendor !== false}
            onChange={(e) => set({
              shareCustomerContactWithVendor: e.target.checked,
              fulfillmentMode: 'direct_to_vendor',
            })}
          />
          <span>Share buyer phone &amp; email with listers on viewing requests</span>
        </label>
      </section>

      <section className="panel">
        <h3>Featured listing boosts</h3>
        <label className="toggle">
          <input type="checkbox" checked={value.boostEnabled !== false} onChange={(e) => set({ boostEnabled: e.target.checked })} />
          <span>Allow paid featured boosts</span>
        </label>
        <div className="form-row three">
          <Field label="Boost rate / day (GH₵)">
            <input type="number" min={0} value={value.boostDailyRate ?? 5} onChange={(e) => set({ boostDailyRate: Number(e.target.value) })} />
          </Field>
          <Field label="Min days">
            <input type="number" min={1} value={value.boostMinDays ?? 1} onChange={(e) => set({ boostMinDays: Number(e.target.value) })} />
          </Field>
          <Field label="Max days">
            <input type="number" min={1} value={value.boostMaxDays ?? 30} onChange={(e) => set({ boostMaxDays: Number(e.target.value) })} />
          </Field>
        </div>
      </section>
    </div>
  );
}

function AppsTab({ value, onChange }) {
  return (
    <div className="grid-2-1">
      <section className="panel">
        <h3>Maintenance mode</h3>
        <label className="toggle">
          <input type="checkbox" checked={Boolean(value.maintenanceMode)} onChange={(e) => onChange({ ...value, maintenanceMode: e.target.checked })} />
          <span>Temporarily close the site on web and app</span>
        </label>
        <Field label="Message shown to visitors"><textarea rows={3} {...bind(value, onChange, 'maintenanceMessage')} /></Field>
        {value.maintenanceMode && (
          <div className="alert">The site is closed. Visitors can&apos;t browse until you switch this off and save.</div>
        )}
      </section>
      <section className="panel">
        <h3>Mobile app</h3>
        <Field label="Google Play link"><input placeholder="https://play.google.com/store/apps/details?id=…" {...bind(value, onChange, 'androidUrl')} /></Field>
        <Field label="App Store link"><input placeholder="https://apps.apple.com/…" {...bind(value, onChange, 'iosUrl')} /></Field>
        <Field label="Minimum supported app version"><input placeholder="1.0.0" {...bind(value, onChange, 'minAppVersion')} /></Field>
        <p className="muted small">Store links appear in the website footer when filled in.</p>
      </section>
    </div>
  );
}
