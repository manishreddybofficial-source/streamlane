export type Video = { id: string; title: string; author: string; kind: 'youtube' | 'direct' | 'local'; url?: string; duration?: number; views?: number; published?: string; start?: number };
export type Playlist = { id: string; name: string; videos: Video[] };
export type Library = { version: 1; saved: Video[]; liked: Video[]; history: Video[]; playlists: Playlist[]; progress: Record<string, number> };
export const EMPTY: Library = { version: 1, saved: [], liked: [], history: [], playlists: [], progress: {} };
export const DEFAULT_INSTANCE = 'https://yt.chocolatemoo53.com';
export const STARTERS: Video[] = [
 ['WhWc3b3KhnY', 'Spring', 'Blender Studio'],
 ['aqz-KE-bpKQ', 'Big Buck Bunny — 60fps 4K', 'Blender'],
 ['eRsGyueVLvQ', 'Sintel', 'Blender'],
 ['_cMxraX_5RE', 'Sprite Fright', 'Blender Studio'],
 ['mN0zPOpADL4', 'Agent 327: Operation Barbershop', 'Blender Studio'],
 ['UXqq0ZvbOnk', 'CHARGE', 'Blender Studio'],
 ['Y-rmzh0PI3c', 'Cosmos Laundromat — First Cycle', 'Blender'],
].map(([id,title,author]) => ({ id, title, author, kind: 'youtube' }));
export const thumb = (v: Video) => v.kind === 'youtube' ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : '';
export function time(seconds = 0) { if (!Number.isFinite(seconds)) return 'Live'; const s = Math.max(0, Math.floor(seconds)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}` : `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; }
export function publicHttps(input: string): string {
 const u = new URL(input.trim());
 if (u.protocol !== 'https:' || u.username || u.password || u.port || !u.hostname.includes('.') || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname) || u.hostname.endsWith('.local') || u.hostname.startsWith('[')) throw new Error('Use a public HTTPS address without credentials or a custom port.');
 return u.href;
}
export function instanceUrl(input: string) { const u = new URL(publicHttps(input)); if(u.pathname !== '/' || u.search || u.hash) throw new Error('Enter only the source origin, for example https://your-instance.example.'); return u.origin; }
export function parseVideo(input: string): Video | null {
 const value = input.trim(); let id = ''; let start = 0;
 if (/^[\w-]{11}$/.test(value)) id = value;
 else {
  let u: URL; try { u = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(host)) id = u.searchParams.get('v') || (/^\/(shorts|embed|live)\//.test(u.pathname) ? u.pathname.split('/')[2] : '');
  else return null;
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '0';
  start = /^\d+$/.test(t) ? +t : (+(t.match(/(\d+)h/)?.[1]||0)*3600 + +(t.match(/(\d+)m/)?.[1]||0)*60 + +(t.match(/(\d+)s/)?.[1]||0));
 }
 return /^[\w-]{11}$/.test(id) ? { id, title: `YouTube video · ${id}`, author: 'YouTube', kind: 'youtube', start: Math.min(start,86400) } : null;
}
export function fromApi(raw: unknown): Video | null {
 if (!raw || typeof raw !== 'object') return null;
 const r = raw as Record<string, unknown>;
 if (typeof r.videoId !== 'string' || !/^[\w-]{11}$/.test(r.videoId) || typeof r.title !== 'string') return null;
 return { id: r.videoId, title: r.title.slice(0,300), author: typeof r.author === 'string' ? r.author.slice(0,150) : 'YouTube', kind: 'youtube', duration: typeof r.lengthSeconds === 'number' ? r.lengthSeconds : undefined, views: typeof r.viewCount === 'number' ? r.viewCount : undefined, published: typeof r.publishedText === 'string' ? r.publishedText.slice(0,100) : undefined };
}
export async function api(instance: string, path: string, signal?: AbortSignal) {
 const timeout = AbortSignal.timeout(12000);
 const response = await fetch(instance + '/api/v1/' + path, { signal: signal ? AbortSignal.any([signal,timeout]) : timeout, credentials: 'omit' });
 if (!response.ok) throw new Error(`Source returned ${response.status}. Try again later or change the source in Settings.`);
 if (!response.headers.get('content-type')?.includes('json')) throw new Error('This source returned a verification page instead of video data. Choose another source.');
 return response.json();
}
function cleanVideo(raw: unknown): Video | null {
 if (!raw || typeof raw !== 'object') return null;
 const r = raw as Record<string,unknown>;
 if (typeof r.title !== 'string' || typeof r.author !== 'string' || typeof r.id !== 'string') return null;
 if (r.kind === 'youtube' && /^[\w-]{11}$/.test(r.id)) return { id:r.id,title:r.title.slice(0,300),author:r.author.slice(0,150),kind:'youtube',duration:typeof r.duration==='number'&&r.duration>=0?r.duration:undefined };
 // Direct links may contain expiring tokens; exports intentionally include YouTube library entries only.
 return null;
}
function cleanArray(raw: unknown): Video[] { return Array.isArray(raw) ? Array.from(new Map(raw.slice(0,500).map(cleanVideo).filter((v):v is Video=>!!v).map(v=>[v.id,v])).values()) : []; }
export function cleanLibrary(raw: unknown): Library {
 if (!raw || typeof raw !== 'object' || (raw as {version?:unknown}).version !== 1) throw new Error('Choose a Streamlane library JSON export.');
 const r=raw as Record<string,unknown>; const progress:Record<string,number>={};
 if(r.progress && typeof r.progress==='object') for(const [k,v] of Object.entries(r.progress).slice(0,500)) if(/^[\w-]{11}$/.test(k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0) progress[k]=Math.min(v,86400);
 const playlists:Playlist[]=Array.isArray(r.playlists)?r.playlists.slice(0,100).flatMap((p:unknown)=>{
  if(!p||typeof p!=='object')return []; const x=p as Record<string,unknown>;
  if(typeof x.id!=='string'||typeof x.name!=='string'||!/^[\w-]{1,80}$/.test(x.id))return [];
  return [{id:x.id,name:x.name.slice(0,80),videos:cleanArray(x.videos)}];
 }):[];
 return {version:1,saved:cleanArray(r.saved),liked:cleanArray(r.liked),history:cleanArray(r.history).slice(0,200),playlists:Array.from(new Map(playlists.map(p=>[p.id,p])).values()),progress};
}
export function toggleVideo(list: Video[], video: Video) { return list.some(v=>v.id===video.id) ? list.filter(v=>v.id!==video.id) : [video,...list].slice(0,500); }
