import {z} from 'zod';
import {findingSchema, type Evidence} from '../model';

const scanSchema = z.object({
  run_id: z.string(),
  evidence_id: z.string(),
  sha256: z.string(),
  findings: z.array(findingSchema),
  summary: z.object({result:z.enum(['inconclusive','unavailable']), completed_checks:z.number(), total_checks:z.number(), reason:z.string()}),
});
export type DetectionScan = z.infer<typeof scanSchema>;

export async function scanEvidence(base: string, evidence: Evidence): Promise<DetectionScan> {
  if (!evidence.source || evidence.type === 'video') throw new Error('This scan requires an available image or audio file.');
  const media = await fetch(evidence.source);
  if (!media.ok) throw new Error('The evidence file could not be read.');
  return scanFile(base, await media.blob(), evidence);
}

export async function scanFile(base: string, file: Blob, evidence: Pick<Evidence, 'id'|'name'|'type'|'hash'>): Promise<DetectionScan> {
  if (evidence.type === 'video') throw new Error('This scan supports images and audio.');
  const form = new FormData();
  form.set('file', file, evidence.name);
  form.set('evidence_id', evidence.id);
  form.set('media_type', evidence.type);
  const useDevProxy = import.meta.env.DEV && base === import.meta.env.VITE_D1_API_BASE_URL?.trim();
  const endpoint = (useDevProxy ? '' : base.replace(/\/$/, '')) + '/api/d1/scan';
  let response: Response;
  try {
    response = await fetch(endpoint, {method:'POST', body:form});
  } catch {
    throw new Error('Could not connect to the detection API. Check that the workspace and backend are running, then retry.');
  }
  if (!response.ok) {
    const body = await response.json().catch(()=>null);
    if (typeof body?.detail === 'string') throw new Error(body.detail);
    if (useDevProxy && response.status >= 500 && !body) {
      throw new Error('The workspace could not reach the local detection backend (HTTP '+response.status+'). Check that it is running at '+base+'.');
    }
    throw new Error('The detection API returned HTTP '+response.status+'.');
  }
  const payload: unknown = await response.json().catch(()=>null);
  const parsed = scanSchema.safeParse(payload);
  if (!parsed.success) throw new Error('The detection API returned an unexpected scan result.');
  const scan = parsed.data;
  if (scan.evidence_id !== evidence.id || scan.sha256 !== evidence.hash.toLowerCase() ||
      scan.findings.some(item=>item.run_id!==scan.run_id || item.evidence_id!==evidence.id)) {
    throw new Error('The returned scan could not be matched to the recorded evidence hash and ID.');
  }
  return scan;
}

export async function scanLocalFile(base: string, file: File, type: 'image'|'audio') {
  if (!crypto.subtle) throw new Error('Open the workspace on localhost or HTTPS to calculate the evidence hash.');
  const bytes = await file.arrayBuffer().catch(()=>{ throw new Error('The evidence file could not be read. Reopen it and retry.'); });
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), byte=>byte.toString(16).padStart(2,'0')).join('');
  return scanFile(base,file,{id:'TEST-'+crypto.randomUUID(),name:file.name,type,hash});
}
