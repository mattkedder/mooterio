/**
 * Reads the few fields we need from Android's native crash record (tombstone.proto in AOSP):
 * the signal, the abort message and where the crashing thread was. The record also holds
 * memory and log contents; those are never read.
 */
export type NativeCrash = { signal: string; abort: string; thread: string; frames: string[] };

type Field = { no: number; num: number; bytes: Uint8Array | null };

/** Protobuf fields of one message; stops quietly where a cut-off record ends. */
function* fieldsOf(b: Uint8Array): Generator<Field> {
  let i = 0;
  const varint = () => {
    let v = 0;
    for (let m = 1; i < b.length; m *= 128) {
      const x = b[i++];
      v += (x & 127) * m;
      if (x < 128) return v;
    }
    return NaN;
  };
  while (i < b.length) {
    const key = varint();
    const no = Math.floor(key / 8);
    const wire = key % 8;
    if (wire === 0) yield { no, num: varint(), bytes: null };
    else if (wire === 2) {
      const n = varint();
      if (!(i + n <= b.length)) return;
      yield { no, num: 0, bytes: b.subarray(i, i + n) };
      i += n;
    } else if (wire === 1) i += 8;
    else if (wire === 5) i += 4;
    else return;
  }
}

const text = (b: Uint8Array | null) => {
  let s = '';
  for (const c of b ?? []) s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' ';
  return s.trim();
};

const MAX_FRAMES = 14;

function frame(b: Uint8Array): string {
  let fn = '';
  let file = '';
  for (const f of fieldsOf(b)) {
    if (f.no === 4) fn = text(f.bytes);
    if (f.no === 6) file = text(f.bytes);
  }
  // "/data/app/~~abc==/com.x/lib/arm64/libfoo.so" → "libfoo.so"
  return [file.split('/').pop(), fn.slice(0, 90)].filter(Boolean).join(' · ');
}

export function parseTombstone(record: Uint8Array): NativeCrash | null {
  const out: NativeCrash = { signal: '', abort: '', thread: '', frames: [] };
  let tid = -1;
  const threads: Uint8Array[] = [];
  for (const f of fieldsOf(record)) {
    if (f.no === 6) tid = f.num;
    else if (f.no === 14) out.abort = text(f.bytes).slice(0, 300);
    else if (f.no === 16 && f.bytes) threads.push(f.bytes);
    else if (f.no === 10 && f.bytes) {
      const names: string[] = [];
      for (const s of fieldsOf(f.bytes)) if ((s.no === 2 || s.no === 4) && s.bytes) names.push(text(s.bytes));
      out.signal = names.join(' ');
    }
  }
  for (const entry of threads) {
    let id = -1;
    let body: Uint8Array | null = null;
    for (const f of fieldsOf(entry)) {
      if (f.no === 1) id = f.num;
      if (f.no === 2) body = f.bytes;
    }
    if (id !== tid || !body) continue;
    for (const f of fieldsOf(body)) {
      if (f.no === 2) out.thread = text(f.bytes);
      if (f.no === 4 && f.bytes && out.frames.length < MAX_FRAMES) out.frames.push(frame(f.bytes));
    }
  }
  return out.signal || out.frames.length ? out : null;
}
