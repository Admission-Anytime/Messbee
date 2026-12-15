import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Images, Link2, X } from 'lucide-react';
import axios from '../../context/axios';
import { getBackendFileUrl } from '../../utils/urlHelper';
import { uploadMedia } from '../../services/CommerceApi';

const formats = ['image/jpeg', 'image/png', 'image/webp'];

export function fileError(file) {
  if (!formats.includes(file.type) || !file.size) return 'Choose a JPG, PNG or WebP image.';
  if (file.size > 5 * 1024 * 1024) return 'Choose an image up to 5 MB.';
  return '';
}

// Store the public URL returned by Media. Only the preview uses the local dev host.
function mediaUrl(url) {
  if (!url) throw new Error('Media did not return an image URL.');
  const src = /^https?:\/\//i.test(url) ? url : getBackendFileUrl(url);
  return new URL(src, window.location.origin).href;
}

export async function uploadProductPhoto(file) {
  const error = fileError(file);
  if (error) throw new Error(error);
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try { await image.decode(); }
  catch { throw new Error('This image cannot be opened. Choose a different photo.'); }
  finally { URL.revokeObjectURL(image.src); }
  const { data } = await uploadMedia(file);
  return mediaUrl(data?.url);
}

function ImageLibrary({ choose, close }) {
  const [images, setImages] = useState(null);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(12);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/media', { signal: controller.signal }).then(({ data }) => {
      setImages(data.data.filter(item => item.type === 'IMAGE' && item.url));
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const matches = images?.filter(item => item.name?.toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="col-span-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
    <div className="flex items-center gap-3">
      <strong className="hidden sm:block">Media library</strong>
      <input autoFocus type="search" aria-label="Search image library" placeholder="Search images by name" value={search}
        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2"
        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); if (e.key === 'Escape') close(); }}
        onChange={e => { setSearch(e.target.value); setLimit(12); }} />
      <button type="button" aria-label="Close library" onClick={close}><X size={18} /></button>
    </div>
    {!matches?.length ? <p role="status" className="mt-3 text-slate-600">
      {failed ? 'Could not load images. Reopen the library to retry.' : !images ? 'Loading images…' :
        images.length ? 'No images match your search.' : 'No images yet. Upload a photo from your device.'}
    </p> : <div className="mt-3 grid max-h-60 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-6">
      {matches.slice(0, limit).map(item => <button type="button" key={item._id} title={item.name}
        className="rounded-lg border border-slate-200 bg-white p-2 hover:border-emerald-500"
        onClick={() => choose(mediaUrl(item.url))}>
        <img alt="" loading="lazy" src={getBackendFileUrl(item.thumb || item.url)} className="h-16 w-full object-contain" />
        <span className="block truncate text-xs">{item.name}</span>
      </button>)}
      {matches.length > limit && <button type="button" className="col-span-full py-1 font-semibold text-emerald-700"
        onClick={() => setLimit(n => n + 12)}>Show more images</button>}
    </div>}
  </div>;
}

export default function ProductPhoto({ field, value, file, onFile, onUrl, linkRef, saving }) {
  const picker = useRef(null);
  const [preview, setPreview] = useState('');
  const [library, setLibrary] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [broken, setBroken] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const linked = /^https?:\/\//i.test(value) || value?.startsWith('/uploads/') ? getBackendFileUrl(value) : '';
  const src = file ? preview : linked;
  const filled = !!(file || value);

  function choose(files) {
    if (!files?.length || saving) return;
    const message = files.length > 1 ? 'Choose one image per product.' : fileError(files[0]);
    setError(message);
    if (message) return;
    setLibrary(false);
    setBroken('');
    onFile(files[0]);
  }
  function selectUrl(url) {
    setLibrary(false);
    setError('');
    setBroken('');
    onUrl(url);
  }
  function openLink() {
    setLibrary(false);
    const input = linkRef.current;
    const details = input?.closest('details');
    if (details) details.open = true;
    input?.focus();
    input?.select();
    input?.scrollIntoView({ block: 'center' });
  }
  return <>
    <div className="flex min-w-0 flex-col gap-1.5 text-xs">
      <input hidden ref={picker} type="file" aria-label="Choose product photo" accept={formats.join(',')}
        onChange={e => { choose(e.target.files); e.target.value = ''; }} />
      <div className="relative">
        <button type="button" onClick={() => picker.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files); }}
          className={'flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-2 text-emerald-800 transition-colors hover:border-emerald-500 ' +
            (dragging ? 'border-emerald-500 bg-emerald-100' : 'border-emerald-300 bg-emerald-50/50')}>
          {src && broken !== src ? <img alt="Product preview" className="h-20 w-full rounded-lg object-contain" src={src}
            referrerPolicy="no-referrer" onError={() => setBroken(src)} /> :
            <ImagePlus className="my-1 text-emerald-600" size={23} />}
          <span className="font-bold">{filled ? 'Change photo' : 'Upload photo'}{field.required && ' *'}</span>
          {!filled && <span className="text-[11px] text-slate-500">or drop JPG, PNG, WebP<br />Up to 5 MB</span>}
        </button>
        {filled && <button type="button" aria-label="Remove product image" title="Remove from product" onClick={() => selectUrl('')}
          className="absolute right-1.5 top-1.5 rounded-full border border-slate-200 bg-white p-1 text-slate-600 hover:text-rose-600"><X size={14} /></button>}
      </div>
      <div className="flex justify-around gap-2 font-semibold text-emerald-700">
        <button type="button" className="flex items-center gap-1 py-1" aria-expanded={library} onClick={() => setLibrary(!library)}><Images size={14} /> Library</button>
        <button type="button" className="flex items-center gap-1 py-1" onClick={openLink}><Link2 size={14} /> Link</button>
      </div>
      {error && <span role="alert" className="text-rose-700">{error}</span>}
      {src && broken === src && <span role="status" className="text-amber-700">Preview unavailable. Check the image.</span>}
    </div>
    {library && <ImageLibrary choose={selectUrl} close={() => setLibrary(false)} />}
  </>;
}
