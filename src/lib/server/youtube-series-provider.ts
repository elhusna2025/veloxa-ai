import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { youtubeChannelId } from './youtube-google';

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const partNumber = z.number().int().min(1).max(50);
const videoId = z.string().regex(/^[\w-]{11}$/);
export const seriesPlan = z.object({
  workspaceId: z.string().regex(/^ws_[\w-]+$/), ownerUid: z.string().min(1).max(128),
  channelId: youtubeChannelId, playlistId: z.string().regex(/^PL[\w-]+$/),
  seriesName: z.string().trim().min(1).max(60), total: partNumber,
  due: z.number().int().positive(), expires: z.number().int().positive(),
  entries: z.array(z.object({
    n: partNumber, title: z.string().min(1).max(100), description: z.string().min(1).max(5000),
    hashes: z.object({ mp4: sha, srt: sha, jpg: sha }),
  })).min(1).max(7),
}).refine(p => p.expires > p.due && p.expires - p.due <= 6 * 3600000 &&
  p.entries.every((e,i) => e.n === p.total - p.entries.length + i + 1 &&
    e.title.startsWith('Part ' + String(e.n).padStart(2,'0') + '/' + p.total + ' • ' + p.seriesName + ' | ')));
export type Plan = z.infer<typeof seriesPlan>;
type Entry = Plan['entries'][number];

export class SeriesError extends Error {}
const item = z.object({
  snippet: z.object({title:z.string(),resourceId:z.object({videoId})}),
});
type Item = z.infer<typeof item>;
function numbers(rows: Item[], plan: Plan) {
  return rows.flatMap(row => {
    const title = row.snippet.title;
    const match = /\bpart\s*0*(\d+)\b/i.exec(title);
    if (!match || !title.toLowerCase().includes(plan.seriesName.toLowerCase())) return [];
    return [{n:Number(match[1]),id:row.snippet.resourceId.videoId}];
  });
}

// Refuse to publish into a gap, a reordered playlist, or over an existing draft.
export function checkOrder(plan: Plan, entry: Entry, playlist: Item[], uploads: Item[], ownId?: string) {
  const listed = numbers(playlist, plan);
  const posted = numbers(uploads, plan);
  if (listed.some((p,i) => p.n !== i+1) || listed.length < entry.n - 1 ||
      listed.length > entry.n || (listed.length === entry.n && listed.at(-1)?.id !== ownId))
    throw new SeriesError('playlist_order');
  if (posted.some(p => p.n >= entry.n && (p.n !== entry.n || p.id !== ownId)) ||
      uploads.some(row => /part[ _-]*0*(\d+)\b/i.test(row.snippet.title) &&
        Number(/part[ _-]*0*(\d+)\b/i.exec(row.snippet.title)?.[1]) >= entry.n &&
        row.snippet.resourceId.videoId !== ownId))
    throw new SeriesError('duplicate_or_draft');
  return listed.length === entry.n;
}

function multipart(resource: object, bytes: Buffer, mime: string) {
  const boundary = randomUUID();
  const header = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(resource) + '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n';
  return { type:'multipart/related; boundary=' + boundary,
    body:Buffer.concat([Buffer.from(header),bytes,Buffer.from('\r\n--' + boundary + '--\r\n')]) };
}

export function seriesProvider(token: string, send = fetch) {
  async function api(path: string, media?: {type:string;body:Buffer}) {
    const response = await send('https://www.googleapis.com/' + path, {
      method:media ? 'POST':'GET', cache:'no-store', redirect:'error',
      headers:{Authorization:'Bearer ' + token, ...(media ? {'Content-Type':media.type}:{})},
      body:media ? new Uint8Array(media.body) : undefined, signal:AbortSignal.timeout(media ? 75000:12000),
    });
    const data:unknown = await response.json();
    if (!response.ok) {
      const err = z.object({error:z.object({errors:z.array(z.object({reason:z.string().regex(/^\w{1,64}$/)}))})}).safeParse(data);
      throw new SeriesError(err.success && err.data.error.errors[0]?.reason || 'http_' + response.status);
    }
    return data;
  }

  async function items(id: string) {
    const rows = z.object({items:z.array(item),nextPageToken:z.never().optional()});
    return rows.parse(await api('youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=' + encodeURIComponent(id))).items;
  }
  return {
    async check(p: Plan, e: Entry, ownId?:string) {
      const channel = z.object({id:youtubeChannelId,contentDetails:z.object({relatedPlaylists:z.object({uploads:z.string()})})});
      const [mine] = z.object({items:z.array(channel).length(1)}).parse(
        await api('youtube/v3/channels?part=contentDetails&mine=true&maxResults=50')).items;
      if (mine.id !== p.channelId) throw new SeriesError('wrong_channel');
      const playlist = z.object({snippet:z.object({channelId:youtubeChannelId,title:z.string()}),status:z.object({privacyStatus:z.literal('public')})});
      const [target] = z.object({items:z.array(playlist).length(1)}).parse(
        await api('youtube/v3/playlists?part=snippet,status&id=' + p.playlistId)).items;
      if (target.snippet.channelId !== mine.id || !target.snippet.title.includes(p.seriesName)) throw new SeriesError('wrong_playlist');
      const [list,uploads] = await Promise.all([items(p.playlistId),items(mine.contentDetails.relatedPlaylists.uploads)]);
      return checkOrder(p,e,list,uploads,ownId);
    },
    async upload(e:Entry, bytes:Buffer) {
      const body = multipart({
        snippet:{title:e.title,description:e.description,categoryId:'27',defaultLanguage:'id',defaultAudioLanguage:'id'},
        status:{privacyStatus:'public',selfDeclaredMadeForKids:false,containsSyntheticMedia:true},
      },bytes,'video/mp4');
      return z.object({id:videoId}).parse(await api('upload/youtube/v3/videos?uploadType=multipart&part=snippet,status',body)).id;
    },
    async verify(p:Plan,e:Entry,id:string) {
      const v = z.object({snippet:z.object({title:z.string(),channelId:youtubeChannelId}),status:z.object({privacyStatus:z.string(),uploadStatus:z.string()})});
      const [row] = z.object({items:z.array(v).max(1)}).parse(await api('youtube/v3/videos?part=snippet,status&id=' + videoId.parse(id))).items;
      if (!row) return false;
      if (row.snippet.channelId !== p.channelId || row.snippet.title !== e.title) throw new SeriesError('unexpected_video');
      if (['failed','rejected','deleted'].includes(row.status.uploadStatus)) throw new SeriesError('not_processed');
      if (row.status.uploadStatus !== 'processed') return false;
      if (row.status.privacyStatus !== 'public') throw new SeriesError('not_public');
      return true;
    },
    async extras(p:Plan,id:string,srt:Buffer,jpg:Buffer,listed:boolean) {
      const track = z.object({snippet:z.object({language:z.string(),trackKind:z.string().optional()})});
      const captions = z.object({items:z.array(track)}).parse(await api('youtube/v3/captions?part=snippet&videoId=' + id));
      if (!captions.items.some(t => t.snippet.language === 'id' && t.snippet.trackKind !== 'ASR'))
        await api('upload/youtube/v3/captions?part=snippet&uploadType=multipart',
          multipart({snippet:{videoId:id,language:'id',name:'Bahasa Indonesia',isDraft:false}},srt,'application/octet-stream'));
      let thumbnail = 'accepted';
      try { await api('upload/youtube/v3/thumbnails/set?uploadType=media&videoId=' + id,{type:'image/jpeg',body:jpg}); }
      catch (err) {
        if (!(err instanceof SeriesError) || !['forbidden','uploadRateLimitExceeded','rateLimitExceeded','invalidImage','invalidVideoThumbnail'].includes(err.message)) throw err;
        thumbnail = 'automatic';
      }
      if (!listed) await api('youtube/v3/playlistItems?part=snippet',{type:'application/json',
        body:Buffer.from(JSON.stringify({snippet:{playlistId:p.playlistId,resourceId:{kind:'youtube#video',videoId:id}}}))});
      return thumbnail;
    },
  };
}
