import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, BookOpen, Bookmark, CalendarClock, Check, ChevronDown, Download, Feather, Heart, Home, ImagePlus, Info, LockKeyhole, MessageCircle, MoreHorizontal, Moon, Repeat2, Search, Settings, Smile, Sun, Tag, Trash2, Upload, UserRound, X } from 'lucide-react';
import { characterCount, createThought, DAY, delays, engagementFor, formatCount, getExportableThoughts, getThoughts, hasReturned, readThoughts, returnLabel, STORAGE_KEY, timeAgo, type AttachedImage, type Mood, type Thought } from './journal';
import { attachImage, deleteImage, DRAFT_IMAGES_KEY, exportWithImages, readDraftImages } from './media';
import { ImageViewer, LocalImage, MediaGrid } from './MediaGallery';
import { EmojiPicker } from './EmojiPicker';

type Page = 'home' | 'journal' | 'saved' | 'insights';
type Modal = 'about' | 'settings' | 'reflect' | 'delete' | 'image' | 'alt' | 'activity' | null;
type Theme = 'light' | 'dark';
const moods: Mood[] = ['Just a thought', 'Reflective', 'Grateful', 'Hopeful', 'A little heavy'];

function Logo() {
  return <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M2 3h7.5l7.9 20L26 3h4L18.5 29h-5L2 3Zm5.1 2.5 9.4 21h.6L8.1 5.5h-1Z"/></svg>;
}
function Avatar({ large = false }: { large?: boolean }) {
  return <span className={`avatar ${large ? 'avatar-large' : ''}`} aria-hidden="true"><UserRound strokeWidth={1.7}/></span>;
}

export default function App() {
  const [initial] = useState(() => { try { return { thoughts: readThoughts(), error: '' }; } catch (e) { return { thoughts: [] as Thought[], error: (e as Error).message }; } });
  const [thoughts, setThoughts] = useState<Thought[]>(initial.thoughts);
  const [storageError, setStorageError] = useState(initial.error);
  const [page, setPage] = useState<Page>('home');
  const [draft, setDraft] = useState(() => { try { return localStorage.getItem('voidtweet.draft') || ''; } catch { return ''; } });
  const [draftImages, setDraftImages] = useState(() => readDraftImages().filter(image => !initial.thoughts.some(t => t.images?.some(saved => saved.id === image.id))));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [viewerImages, setViewerImages] = useState<AttachedImage[]>([]);
  const [imageIndex, setImageIndex] = useState(0);
  const [altImage, setAltImage] = useState<AttachedImage | null>(null);
  const [altText, setAltText] = useState('');
  const [editingAlt, setEditingAlt] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [delay, setDelay] = useState(DAY * 7);
  const [mood, setMood] = useState<Mood>('Just a thought');
  const [menu, setMenu] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [selected, setSelected] = useState<Thought | null>(null);
  const [reflection, setReflection] = useState('');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(Date.now());
  const [name, setName] = useState(() => { try { return localStorage.getItem('voidtweet.name') || 'You'; } catch { return 'You'; } });
  const [editingName, setEditingName] = useState(name);
  const [theme, setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaLock = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
  }, [theme]);
  useEffect(() => { const interval = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(interval); }, []);
  useEffect(() => {
    if (initial.error) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(thoughts)); setStorageError(''); }
    catch { setStorageError('Unable to save your journal. Export a copy in Settings.'); }
  }, [thoughts, initial.error]);
  useEffect(() => { try { localStorage.setItem('voidtweet.draft', draft); } catch { /* Keep the draft in memory if browser storage is unavailable. */ } }, [draft]);
  useEffect(() => {
    const input = composerRef.current;
    if (input) {
      input.style.height = 'auto';
      input.style.height = `${Math.min(240, Math.max(66, input.scrollHeight))}px`;
    }
  }, [draft, page]);
  useEffect(() => { if (modal) dialogRef.current?.showModal(); else { dialogRef.current?.close(); setMenu(null); } }, [modal]);
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, []);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const notify = (message: string) => { setToast(message); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 4500); };
  const changeTheme = (next: Theme) => {
    setTheme(next);
    try { localStorage.setItem('voidtweet.theme', next); } catch { notify('Theme changed for this session. Browser storage is unavailable.'); }
  };
  const navigate = (next: Page) => { setPage(next); setQuery(''); setMenu(null); window.scrollTo({ top: 0 }); };
  const goHome = () => navigate('home');
  const focusComposer = () => { goHome(); requestAnimationFrame(() => composerRef.current?.focus()); };
  const openSearch = () => { navigate('journal'); requestAnimationFrame(() => searchRef.current?.focus()); };
  const sendThought = () => {
    if ((!draft.trim() && !draftImages.length) || characterCount(draft.trim()) > 500 || initial.error || mediaLock.current) return;
    const next = createThought(draft, mood, delay, Date.now(), draftImages);
    if (!saveThoughts([next, ...thoughts])) return;
    setDraft(''); setDraftImages([]); setMediaError(''); setMenu(null); setMood('Just a thought');
    try { localStorage.removeItem(DRAFT_IMAGES_KEY); localStorage.removeItem('voidtweet.draft'); } catch { /* Posted attachments are excluded when restoring drafts. */ }
    notify(`Posted. ${delay === -1 ? 'Returns in 1–30 days.' : `Returns ${returnLabel(next.returnsAt).toLowerCase()}.`}`);
  };
  const saveThoughts = (next: Thought[]) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setThoughts(next); setStorageError(''); return true; }
    catch { setStorageError('Unable to save this change. Your post or draft has been kept. Free some browser space and try again.'); return false; }
  };
  const saveDraftImages = (images: AttachedImage[]) => {
    try { localStorage.setItem(DRAFT_IMAGES_KEY, JSON.stringify(images)); setDraftImages(images); setMediaError(''); return true; }
    catch { setMediaError('The image draft could not be saved. Free some browser space and try again.'); return false; }
  };
  const addImages = async (files: File[]) => {
    if (!files.length || mediaLock.current) return;
    if (draftImages.length + files.length > 4) { setMediaError('You can attach up to four images. Remove one before adding more.'); return; }
    mediaLock.current = true; setMediaBusy(true); setMediaError(''); setMenu(null);
    const added: AttachedImage[] = [];
    try {
      for (const file of files) added.push(await attachImage(file));
      if (!saveDraftImages([...draftImages, ...added])) await Promise.allSettled(added.map(image => deleteImage(image.id)));
    } catch (error) {
      await Promise.allSettled(added.map(image => deleteImage(image.id)));
      setMediaError(error instanceof Error ? error.message : 'The image could not be attached. Try again.');
    } finally { mediaLock.current = false; setMediaBusy(false); }
  };
  const removeImage = (id: string) => {
    if (mediaLock.current) return;
    if (saveDraftImages(draftImages.filter(image => image.id !== id))) void deleteImage(id).catch(() => {});
  };
  const openImages = (images: AttachedImage[], index: number) => { setViewerImages(images); setImageIndex(index); setModal('image'); };
  const openAlt = (image: AttachedImage, editable = false) => { setAltImage(image); setAltText(image.alt); setEditingAlt(editable); setModal('alt'); };
  const insertEmoji = (emoji: string, reply = false) => {
    const input = reply ? replyRef.current : composerRef.current;
    const value = reply ? reflection : draft;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? value.length;
    (reply ? setReflection : setDraft)(value.slice(0, start) + emoji + value.slice(end)); setMenu(null);
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + emoji.length, start + emoji.length); });
  };
  const toggleReaction = (thought: Thought, key: 'liked' | 'reposted') => {
    if (hasReturned(thought)) saveThoughts(thoughts.map(t => t.id === thought.id ? { ...t, [key]: !t[key] } : t));
  };
  const toggleSaved = (thought: Thought) => {
    if (!hasReturned(thought)) return;
    if (!saveThoughts(thoughts.map(t => t.id === thought.id ? { ...t, saved: !t.saved } : t))) return;
    notify(thought.saved ? 'Removed from Bookmarks' : 'Added to Bookmarks');
  };
  const sendBack = (thought: Thought) => {
    if (!saveThoughts(thoughts.map(t => t.id === thought.id ? { ...t, returnsAt: Date.now() + DAY * 7 } : t))) return;
    setMenu(null); notify('Rescheduled. Returns in one week.');
  };
  const openSettings = () => { setMenu(null); setEditingName(name); setModal('settings'); };
  const exportJournal = async () => {
    if (exporting) return;
    setExporting(true);
    try {
    const data = JSON.stringify({ app: 'VoidTweet', exportedAt: new Date().toISOString(), thoughts: await exportWithImages(getExportableThoughts(thoughts)) }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `voidtweet-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
    notify('Journal exported');
    } catch (error) { notify(error instanceof Error ? error.message : 'Your journal could not be exported.'); }
    finally { setExporting(false); }
  };
  const copyThought = async (thought: Thought) => {
    if (!hasReturned(thought)) return;
    try { await navigator.clipboard.writeText(thought.text || thought.images?.map(image => image.alt || image.name).join('\n') || ''); notify('Post copied'); }
    catch { notify('Couldn’t copy the post. You can select and copy its text.'); }
  };
  const openReflection = (thought: Thought) => { if (!hasReturned(thought)) return; setSelected(thought); setReflection(''); setModal('reflect'); };
  const returned = getThoughts(thoughts, 'returned', now);
  const filter = page === 'saved' ? 'saved' : page === 'journal' ? 'journal' : 'returned';
  const filtered = getThoughts(thoughts, filter, now).filter(t => `${t.text} ${t.mood} ${t.images?.map(image => image.alt).join(' ') || ''}`.toLowerCase().includes(query.toLowerCase()));
  const visibleBookmarks = returned.filter(t => t.saved);
  const pageTitle = page === 'home' ? 'Home' : page === 'journal' ? 'Journal' : page === 'saved' ? 'Bookmarks' : 'Statistics';
  const selectedDelay = delays.find(d => d.value === delay)!;
  const activeDays = new Set(returned.map(t => new Date(t.createdAt).toDateString())).size;
  const reflectionCount = returned.reduce((count, t) => count + t.reflections.length, 0);
  const draftLength = characterCount(draft);
  const activeThought = thoughts.find(t => t.id === selected?.id);
  const activity = activeThought ? engagementFor(activeThought) : null;
  const navigation = [
    { label: 'Home', icon: Home, active: page === 'home', onClick: () => goHome() },
    { label: 'Search', icon: Search, active: false, onClick: openSearch },
    { label: 'Bookmarks', icon: Bookmark, active: page === 'saved', onClick: () => navigate('saved') },
    { label: 'Journal', icon: BookOpen, active: page === 'journal', onClick: () => navigate('journal') },
    { label: 'Statistics', icon: BarChart3, active: page === 'insights', onClick: () => navigate('insights') },
  ];

  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to timeline</a>
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); goHome(); }} aria-label="VoidTweet home" title="VoidTweet"><Logo/></a>
      <nav aria-label="Main navigation">
        {navigation.map(({ label, icon: Icon, active, onClick }) => <button key={label} className={`nav-item ${active ? 'active' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}><Icon size={27} strokeWidth={active ? 2.4 : 1.8}/><span>{label}</span></button>)}
        <div className="popover-wrap"><button className="nav-item" onClick={() => setMenu(menu === 'more' ? null : 'more')} aria-expanded={menu === 'more'}><span className="more-icon"><MoreHorizontal size={19}/></span><span>More</span></button>{menu === 'more' && <div className="popover nav-popover"><button onClick={openSettings}><Settings size={20}/>Settings</button><button onClick={() => { setMenu(null); setModal('about'); }}><Info size={20}/>About VoidTweet</button><button onClick={() => { changeTheme(theme === 'dark' ? 'light' : 'dark'); setMenu(null); }}>{theme === 'dark' ? <Sun size={20}/> : <Moon size={20}/>}{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button><button onClick={() => { setMenu(null); exportJournal(); }}><Download size={20}/>Export journal</button></div>}</div>
      </nav>
      <button className="primary sidebar-post" onClick={focusComposer}><span>Post</span><Feather size={24}/></button>
      <button className="profile" aria-label="Open settings" onClick={openSettings}><Avatar/><span><strong>{name}</strong><span>@you</span></span><MoreHorizontal size={20}/></button>
    </aside>

    <main id="main" className="main-column">
      {page === 'home' ? <header className="home-header">
        <div className="mobile-topbar"><button onClick={openSettings} aria-label="Open profile settings"><Avatar/></button><a href="#" onClick={e => { e.preventDefault(); goHome(); }} aria-label="VoidTweet home"><Logo/></a><button className="icon-button" onClick={() => setModal('about')} aria-label="About VoidTweet"><Info size={20}/></button></div>
        <div className="timeline-heading"><h1>For you</h1><button className="icon-button" aria-label="About your timeline" onClick={() => setModal('about')}><Info size={19}/></button></div>
      </header> : <header className="page-header"><button className="icon-button" aria-label="Back to Home" onClick={() => goHome()}><ArrowLeft size={20}/></button><div><h1>{pageTitle}</h1><span>{page === 'journal' ? `${returned.length} posts` : page === 'saved' ? '@you' : 'Your journal activity'}</span></div></header>}
      {storageError && <div className="storage-error" role="alert">{storageError} <button onClick={exportJournal}>Export journal</button></div>}
      {page === 'home' && <>
        <section className={`composer ${dragging ? 'dragging' : ''}`} aria-label="Write a thought" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }} onDrop={e => { e.preventDefault(); setDragging(false); void addImages(Array.from(e.dataTransfer.files)); }}>
          <Avatar/>
          <div className="compose-content">
            <textarea ref={composerRef} aria-label="Your thought" placeholder="What’s happening?" value={draft} onChange={e => setDraft(e.target.value)} onPaste={e => { const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); void addImages(files); } }} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); sendThought(); } }}/>
            <MediaGrid images={draftImages} onRemove={removeImage} onAlt={image => { if (!mediaBusy) openAlt(image, true); }}/>
            {mediaBusy && <p className="media-status" role="status">Adding images…</p>}
            {mediaError && <p className="media-error" role="alert">{mediaError}</p>}
            <div className="compose-context">
              <div className="compose-privacy"><LockKeyhole size={13}/><span>Only you</span></div>
              <div className="popover-wrap"><button className="delay-button" onClick={() => setMenu(menu === 'time' ? null : 'time')} aria-expanded={menu === 'time'}><CalendarClock size={17}/><span>{delay === -1 ? 'Random return' : `Returns in ${selectedDelay.label === 'Tomorrow' ? '1 day' : selectedDelay.label}`}</span><ChevronDown size={13}/></button>{menu === 'time' && <div className="popover time-popover"><span className="popover-title">Return to timeline after</span>{delays.map(option => <button key={option.value} onClick={() => { setDelay(option.value); setMenu(null); }}><span>{option.label}</span>{delay === option.value && <Check size={17}/>}</button>)}</div>}</div>
            </div>
            <div className="composer-toolbar">
              <div className="composer-tools">
                <input ref={fileRef} type="file" className="visually-hidden" accept="image/jpeg,image/png,image/webp,image/gif" multiple tabIndex={-1} aria-label="Attach images" onChange={e => { void addImages(Array.from(e.target.files || [])); e.target.value = ''; }}/>
                <button className="icon-button blue" aria-label="Add images" title="Add images" disabled={mediaBusy || draftImages.length >= 4} onClick={() => fileRef.current?.click()}><ImagePlus size={20}/></button>
                <div className="popover-wrap"><button className="icon-button blue" aria-label="Add emoji" title="Emoji" aria-expanded={menu === 'emoji'} onClick={() => setMenu(menu === 'emoji' ? null : 'emoji')}><Smile size={20}/></button>{menu === 'emoji' && <EmojiPicker onSelect={insertEmoji} onClose={() => { setMenu(null); composerRef.current?.focus(); }}/>}</div>
                <div className="popover-wrap"><button className="icon-button blue" aria-label="Choose a mood" title="Mood" aria-expanded={menu === 'mood'} onClick={() => setMenu(menu === 'mood' ? null : 'mood')}><Tag size={19}/></button>{menu === 'mood' && <div className="popover mood-popover"><span className="popover-title">Mood</span>{moods.map(m => <button key={m} onClick={() => { setMood(m); setMenu(null); }}><span>{m}</span>{mood === m && <Check size={17}/>}</button>)}</div>}</div>
              </div>
              <div className="compose-submit">{draftLength > 0 && <span className={`character-ring ${draftLength > 460 ? 'near-limit' : ''} ${draftLength > 500 ? 'over-limit' : ''}`} aria-label={`${500 - draftLength} characters remaining`}><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12"/><circle cx="15" cy="15" r="12" pathLength="100" strokeDasharray={`${Math.min(100, draftLength / 5)} 100`}/></svg>{draftLength > 460 && <span>{500 - draftLength}</span>}</span>}<button className="primary post-button" disabled={(!draft.trim() && !draftImages.length) || draftLength > 500 || !!initial.error || mediaBusy} onClick={sendThought}>Post</button></div>
            </div>
            {mood !== 'Just a thought' && <button className="selected-mood" onClick={() => setMood('Just a thought')}>{mood}<X size={12}/></button>}
          </div>
        </section>
      </>}
      {(page === 'journal' || page === 'saved') && <section className="collection-search"><label className="search-field"><Search size={19}/><input ref={searchRef} placeholder={page === 'saved' ? 'Search Bookmarks' : 'Search your journal'} aria-label="Search your thoughts" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-button" aria-label="Clear search" onClick={() => setQuery('')}><X size={16}/></button>}</label></section>}
      {page === 'insights' ? <section className="statistics"><h2>Overview</h2><div className="statistics-grid"><div><strong>{returned.length}</strong><span>Posts</span></div><div><strong>{activeDays}</strong><span>Days posted</span></div><div><strong>{visibleBookmarks.length}</strong><span>Bookmarks</span></div><div><strong>{reflectionCount}</strong><span>Replies</span></div></div><h2>Moods</h2><div className="mood-chart">{moods.map(m => { const count = returned.filter(t => t.mood === m).length; return <div key={m} className="mood-row"><span>{m}</span><div className="mood-track"><span style={{ width: `${returned.length ? count / returned.length * 100 : 0}%` }}/></div><span>{count}</span></div>; })}</div><p className="example-note">Statistics include resurfaced posts only.</p>{returned.some(t => t.example) && <p className="example-note">Includes sample posts. You can remove these in Settings.</p>}</section> : <section className="feed" aria-label={page === 'home' ? 'Resurfaced thoughts' : pageTitle}>
        {filtered.length === 0 ? <div className="empty-state"><h2>{query ? 'No results' : page === 'saved' ? 'Save posts for later' : page === 'journal' ? 'Your journal is empty' : 'No posts yet'}</h2><p>{query ? `Try searching for something else.` : page === 'saved' ? 'Bookmark a post to find it here.' : 'Write a post and choose when it returns. Posts appear in For you when their return time arrives.'}</p>{query ? <button className="primary" onClick={() => setQuery('')}>Clear search</button> : page !== 'saved' && <button className="primary" onClick={focusComposer}>Write a post</button>}</div> : filtered.map(thought => {
          const counts = engagementFor(thought);
          return <article className={`thought ${thought.reflections.length ? 'has-replies' : ''}`} key={thought.id}>
            <div className="return-context"><Repeat2 size={16}/><span>Resurfaced · {timeAgo(thought.createdAt, now)}</span>{thought.example && <span className="example-label">Sample</span>}</div>
            <div className="thought-main"><Avatar/><div className="thought-content">
              <div className="thought-author"><strong>{name}</strong><LockKeyhole size={13}/><span>@you</span><span>·</span><time dateTime={new Date(thought.createdAt).toISOString()}>{new Date(thought.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time><div className="popover-wrap thought-more"><button className="icon-button" aria-label={`More options for thought: ${thought.text.slice(0, 32)}`} aria-expanded={menu === thought.id} onClick={() => setMenu(menu === thought.id ? null : thought.id)}><MoreHorizontal size={20}/></button>{menu === thought.id && <div className="popover thought-menu"><button onClick={() => sendBack(thought)}><Repeat2 size={18}/>Resurface in one week</button><button onClick={() => { setSelected(thought); setModal('delete'); setMenu(null); }} className="danger-text"><Trash2 size={18}/>Delete post</button></div>}</div></div>
              <p className="thought-text">{thought.text}</p>
              <MediaGrid images={thought.images || []} onOpen={index => openImages(thought.images || [], index)} onAlt={image => openAlt(image)}/>
              <div className="thought-actions">
                <button onClick={() => openReflection(thought)} aria-label="Reply" title={`${counts.replies.toLocaleString()} replies`}><MessageCircle size={18}/><span>{formatCount(counts.replies)}</span></button>
                <button className={`repost-action ${thought.reposted ? 'reposted' : ''}`} onClick={() => toggleReaction(thought, 'reposted')} aria-label={thought.reposted ? 'Undo repost' : 'Repost'} aria-pressed={!!thought.reposted} title={`${counts.reposts.toLocaleString()} reposts`}><Repeat2 size={19}/><span>{formatCount(counts.reposts)}</span></button>
                <button className={`like-action ${thought.liked ? 'liked' : ''}`} onClick={() => toggleReaction(thought, 'liked')} aria-label={thought.liked ? 'Unlike' : 'Like'} aria-pressed={!!thought.liked} title={`${counts.likes.toLocaleString()} likes`}><Heart size={18} fill={thought.liked ? 'currentColor' : 'none'}/><span>{formatCount(counts.likes)}</span></button>
                <button onClick={() => { setSelected(thought); setModal('activity'); }} aria-label="View post activity" title={`${counts.views.toLocaleString()} views`}><BarChart3 size={18}/><span>{formatCount(counts.views)}</span></button>
                <div className="post-utilities"><button className={thought.saved ? 'saved' : ''} onClick={() => toggleSaved(thought)} aria-label={thought.saved ? 'Unsave thought' : 'Save thought'} title={thought.saved ? 'Remove Bookmark' : 'Bookmark'} aria-pressed={thought.saved}><Bookmark size={18} fill={thought.saved ? 'currentColor' : 'none'}/></button><button onClick={() => copyThought(thought)} aria-label="Copy post" title="Copy post"><Upload size={18}/></button></div>
              </div>
            </div></div>
            {thought.reflections.length > 0 && <div className="reply-thread" aria-label="Replies">
              {thought.reflections.slice(-2).map((reply, index) => <div className="reply" key={`${reply.createdAt}-${index}`}>
                <Avatar/><div className="reply-content"><div className="reply-author"><strong>{name}</strong><span>@you · {timeAgo(reply.createdAt, now)}</span></div><p className="reply-context">Replying to <span>@you</span></p><p className="thought-text">{reply.text}</p></div>
              </div>)}
              {thought.reflections.length > 2 && <button className="show-replies" onClick={() => openReflection(thought)}>View all {thought.reflections.length} replies</button>}
            </div>}
          </article>;
        })}
      </section>}
    </main>

    <aside className="right-column">
      <form className="sidebar-search" role="search" onSubmit={e => { e.preventDefault(); setPage('journal'); window.scrollTo({ top: 0 }); requestAnimationFrame(() => searchRef.current?.focus()); }}><Search size={20}/><input aria-label="Search journal" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)}/>{query && <button type="button" className="icon-button" onClick={() => setQuery('')} aria-label="Clear search"><X size={16}/></button>}</form>
      <section className="info-card"><h2>VoidTweet</h2><p>Post privately. Your thoughts return to your timeline after a delay you choose.</p><button className="primary small-button" onClick={() => setModal('about')}>How it works</button></section>

      <section className="journal-card"><h2>Your journal</h2><button onClick={() => navigate('journal')}><span>Posts</span><strong>{returned.length}</strong></button><button onClick={() => navigate('saved')}><span>Bookmarks</span><strong>{visibleBookmarks.length}</strong></button></section>
      <footer className="sidebar-footer"><button onClick={openSettings}>Settings</button><button onClick={exportJournal}>Export journal</button><button onClick={() => setModal('about')}>About</button><span>Private journal · simulated engagement</span></footer>
    </aside>

    <nav className="mobile-nav" aria-label="Mobile navigation"><button aria-label="Home" onClick={() => goHome()} className={page === 'home' ? 'active' : ''}><Home size={25}/></button><button aria-label="Search" onClick={openSearch}><Search size={25}/></button><button aria-label="Bookmarks" onClick={() => navigate('saved')} className={page === 'saved' ? 'active' : ''}><Bookmark size={24}/></button><button aria-label="Journal" onClick={() => navigate('journal')} className={page === 'journal' ? 'active' : ''}><BookOpen size={25}/></button><button aria-label="Settings" onClick={openSettings}><Settings size={24}/></button></nav>
    {menu && <div className="menu-dismiss" onClick={() => setMenu(null)}/>}
    {toast && <div className="toast" role="status"><span>{toast}</span><button onClick={() => setToast('')} className="icon-button" aria-label="Dismiss notification"><X size={18}/></button></div>}
    <dialog ref={dialogRef} className={`dialog ${modal === 'image' ? 'media-dialog' : ''} ${modal === 'reflect' ? 'reply-dialog' : ''}`} aria-label={modal === 'about' ? 'About VoidTweet' : modal === 'settings' ? 'Settings' : modal === 'reflect' ? 'Reply to your post' : modal === 'image' ? 'Image viewer' : modal === 'alt' ? 'Image description' : modal === 'activity' ? 'Post activity' : 'Delete a post'} onCancel={() => setModal(null)} onKeyDown={e => {
      if (modal !== 'image') return;
      if (e.key === 'ArrowLeft' && imageIndex > 0) { e.preventDefault(); setImageIndex(imageIndex - 1); }
      if (e.key === 'ArrowRight' && imageIndex < viewerImages.length - 1) { e.preventDefault(); setImageIndex(imageIndex + 1); }
    }} onClick={e => { if (e.target === e.currentTarget) setModal(null); }}>
      <div className="dialog-inner"><button className="icon-button dialog-close" onClick={() => setModal(null)} aria-label="Close dialog"><X size={21}/></button>
        {modal === 'about' && <><h2>About VoidTweet</h2><p className="dialog-description">A private journal with a timeline. Write a post, choose a return time, and revisit it later.</p><ol className="about-steps"><li>Posts disappear into the void until their return time. They cannot be opened, searched, or exported from the app while hidden.</li><li>Once the time arrives, they appear in <strong>For you</strong>, Journal, and any saved Bookmarks.</li><li>Reply to yourself, like or bookmark a post, or reschedule it for another week from its menu.</li></ol><p className="simulation-note">Likes, reposts, replies, and views include simulated counts. There is no public audience, and nothing is sent to X.</p><div className="privacy-note"><LockKeyhole size={18}/><p>Your journal is stored in this browser. It isn’t encrypted or synced to a server. Exports include resurfaced posts only; clearing browser data also removes posts still in the void.</p></div><button className="primary full-width" onClick={() => { setModal(null); focusComposer(); }}>Write a post</button></>}
        {modal === 'settings' && <><h2>Settings</h2><fieldset className="theme-settings"><legend>Appearance</legend><div className="theme-options"><label className="theme-option"><input type="radio" name="theme" value="light" checked={theme === 'light'} onChange={() => changeTheme('light')}/><Sun size={21}/><span>Light</span></label><label className="theme-option"><input type="radio" name="theme" value="dark" checked={theme === 'dark'} onChange={() => changeTheme('dark')}/><Moon size={21}/><span>Dark</span></label></div></fieldset><form onSubmit={e => { e.preventDefault(); const value = editingName.trim() || 'You'; try { localStorage.setItem('voidtweet.name', value); setName(value); notify('Name updated'); } catch { notify('Unable to save your name'); } }}><label className="settings-label" htmlFor="display-name">Display name</label><div className="name-input-row"><input id="display-name" maxLength={24} value={editingName} onChange={e => setEditingName(e.target.value)}/><button className="primary" type="submit">Save</button></div></form><div className="settings-section"><h3>Export journal</h3><p>Download resurfaced posts, images, bookmarks, and replies as JSON. Posts in the void and sample posts are excluded.</p><button className="secondary" disabled={exporting} onClick={exportJournal}><Download size={17}/>{exporting ? 'Exporting…' : 'Export your journal'}</button></div>{thoughts.some(t => t.example) && <div className="settings-section"><h3>Sample posts</h3><p>Remove the example posts included with VoidTweet.</p><button className="secondary" onClick={() => { if (saveThoughts(thoughts.filter(t => !t.example))) notify('Sample posts removed'); }}>Remove example thoughts</button></div>}<div className="settings-section"><button className="settings-row" onClick={() => { setModal(null); navigate('insights'); }}><BarChart3 size={19}/>Statistics</button><button className="settings-row" onClick={() => setModal('about')}><Info size={19}/>About VoidTweet</button></div></>}
        {modal === 'reflect' && activeThought && hasReturned(activeThought, now) && <>
          <h2 className="visually-hidden">Reply to your post</h2>
          <div className="reply-original"><Avatar/><div><div className="reply-author"><strong>{name}</strong><span>@you · {timeAgo(activeThought.createdAt)}</span></div><p className="thought-text">{activeThought.text}</p><MediaGrid images={activeThought.images || []}/><p className="replying-label">Replying to <span>@you</span></p></div></div>
          <form className="reply-form" onSubmit={e => {
            e.preventDefault(); if (!reflection.trim() || characterCount(reflection.trim()) > 1000) return;
            if (!saveThoughts(thoughts.map(t => t.id === activeThought.id ? { ...t, reflections: [...t.reflections, { text: reflection.trim(), createdAt: Date.now() }] } : t))) return;
            setModal(null); notify('Reply posted');
          }}>
            <Avatar/><div className="reply-compose"><textarea ref={replyRef} autoFocus className="reflection-input" aria-label="Your reply" placeholder="Post your reply" value={reflection} onChange={e => setReflection(e.target.value)} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}/><div className="reflection-submit">
              <div className="reply-emoji"><button type="button" className="icon-button blue" aria-label="Add emoji to reply" aria-expanded={menu === 'reply-emoji'} onClick={() => setMenu(menu === 'reply-emoji' ? null : 'reply-emoji')}><Smile size={20}/></button></div>
              <span>{characterCount(reflection)}/1000</span><button className="primary reply-submit" disabled={!reflection.trim() || characterCount(reflection.trim()) > 1000} type="submit">Reply</button></div>
              {menu === 'reply-emoji' && <div className="reply-emoji-panel"><EmojiPicker onSelect={emoji => insertEmoji(emoji, true)} onClose={() => { setMenu(null); replyRef.current?.focus(); }}/></div>}
            </div>
          </form>
          {activeThought.reflections.length > 0 && <div className="past-replies"><h3>Replies</h3>{activeThought.reflections.map((reply, index) => <div className="reply" key={`${reply.createdAt}-${index}`}><Avatar/><div className="reply-content"><div className="reply-author"><strong>{name}</strong><span>@you · {timeAgo(reply.createdAt, now)}</span></div><p className="thought-text">{reply.text}</p></div></div>)}</div>}
        </>}
        {modal === 'image' && <ImageViewer images={viewerImages} index={imageIndex} onChange={setImageIndex}/>}
        {modal === 'alt' && altImage && <><h2>{editingAlt ? 'Image description' : 'Alt text'}</h2>
          {editingAlt ? <form onSubmit={e => { e.preventDefault(); if (saveDraftImages(draftImages.map(image => image.id === altImage.id ? { ...image, alt: altText.trim() } : image))) setModal(null); }}>
            <div className="alt-preview"><LocalImage image={altImage}/></div><label className="settings-label" htmlFor="image-alt">Describe what’s in this image.</label><textarea id="image-alt" className="alt-input" value={altText} maxLength={1000} onChange={e => setAltText(e.target.value)} placeholder="Include details that matter to your post."/>{mediaError && <p className="media-error" role="alert">{mediaError}</p>}<div className="reflection-submit"><span>{altText.length}/1000</span><button className="primary" type="submit">Done</button></div>
          </form> : <p className="alt-description">{altImage.alt}</p>}
        </>}
        {modal === 'activity' && activity && <><h2>Post activity</h2><p className="activity-post">{activeThought?.text || 'Image post'}</p><div className="activity-views"><strong>{activity.views.toLocaleString()}</strong><span>Views</span></div><dl className="engagement-details">{[['Likes', activity.likes], ['Reposts', activity.reposts], ['Replies', activity.replies], ['Bookmarks', activity.bookmarks]].map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count.toLocaleString()}</dd></div>)}</dl><p className="simulation-note">Simulated engagement, just for the experience. Your posts stay private.</p></>}
        {modal === 'delete' && selected && hasReturned(selected, now) && <><h2>Delete post?</h2><p className="dialog-description">This will permanently delete the post, images, and replies from your journal.</p><p className="delete-preview">{selected.text}</p><div className="delete-actions"><button className="danger-button" onClick={() => { if (!saveThoughts(thoughts.filter(t => t.id !== selected.id))) return; void Promise.allSettled((selected.images || []).map(image => deleteImage(image.id))); setModal(null); notify('Post deleted'); }}>Delete</button><button className="secondary" onClick={() => setModal(null)}>Cancel</button></div></>}
      </div>
    </dialog>
  </div>;
}
