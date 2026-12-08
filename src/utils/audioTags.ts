export interface AudioTagInfo {
  title: string;
  artist: string;
  album: string;
  coverDataUrl?: string;
}

function cleanText(raw: string): string {
  return raw.replace(/\0+/g, '').trim();
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const encoding = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (encoding === 0) {
      return cleanText(new TextDecoder('latin1').decode(payload));
    }
    if (encoding === 1) {
      return cleanText(new TextDecoder('utf-16').decode(payload));
    }
    if (encoding === 2) {
      return cleanText(new TextDecoder('utf-16be').decode(payload));
    }
    return cleanText(new TextDecoder('utf-8').decode(payload));
  } catch {
    return cleanText(new TextDecoder('utf-8', { fatal: false }).decode(payload));
  }
}

function bytesToDataUrl(mime: string, data: Uint8Array): string | undefined {
  if (!data || data.length === 0 || data.length > 4 * 1024 * 1024) return undefined;
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < data.length; i += chunk) {
    binary += String.fromCharCode(...data.subarray(i, i + chunk));
  }
  return `data:${mime || 'image/jpeg'};base64,${btoa(binary)}`;
}

function parseApicFrame(bytes: Uint8Array): string | undefined {
  if (bytes.length < 4) return undefined;
  const encoding = bytes[0];
  let idx = 1;
  while (idx < bytes.length && bytes[idx] !== 0) idx++;
  const mime = new TextDecoder('latin1').decode(bytes.slice(1, idx)) || 'image/jpeg';
  idx += 1; // skip null
  idx += 1; // skip picture type byte

  // Skip description string (UTF-16 has double-null terminator, single-byte has 0x00)
  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < bytes.length && !(bytes[idx] === 0 && bytes[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < bytes.length && bytes[idx] !== 0) idx++;
    idx += 1;
  }

  if (idx >= bytes.length) return undefined;
  return bytesToDataUrl(mime, bytes.slice(idx));
}

function syncSafeToInt(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
}

function parseId3v2(view: DataView, buf: Uint8Array): Partial<AudioTagInfo> {
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
    return {};
  }
  const version = buf[3];
  const flags = buf[5];
  const tagSize = syncSafeToInt(buf[6], buf[7], buf[8], buf[9]);
  const end = Math.min(buf.length, 10 + tagSize);

  let offset = 10;
  if ((flags & 0x40) !== 0 && offset + 4 <= end) {
    const extSize =
      version === 4
        ? syncSafeToInt(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3])
        : view.getUint32(offset);
    offset += extSize;
  }

  const out: Partial<AudioTagInfo> = {};
  if (version === 2) {
    // ID3v2.2 3-char frame IDs
    while (offset + 6 <= end) {
      const id = String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2]);
      const size = (buf[offset + 3] << 16) | (buf[offset + 4] << 8) | buf[offset + 5];
      offset += 6;
      if (!id.trim() || size <= 0 || offset + size > end) break;
      const frame = buf.slice(offset, offset + size);
      if (id === 'TT2') out.title = decodeTextFrame(frame);
      else if (id === 'TP1') out.artist = decodeTextFrame(frame);
      else if (id === 'TAL') out.album = decodeTextFrame(frame);
      offset += size;
    }
    return out;
  }

  while (offset + 10 <= end) {
    const id = String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3]);
    if (id === '\0\0\0\0') break;
    const size =
      version >= 4
        ? syncSafeToInt(buf[offset + 4], buf[offset + 5], buf[offset + 6], buf[offset + 7])
        : view.getUint32(offset + 4);
    offset += 10;
    if (size <= 0 || offset + size > end) break;
    const frame = buf.slice(offset, offset + size);
    if (id === 'TIT2') out.title = decodeTextFrame(frame);
    else if (id === 'TPE1') out.artist = decodeTextFrame(frame);
    else if (id === 'TALB') out.album = decodeTextFrame(frame);
    else if (id === 'APIC' && !out.coverDataUrl) out.coverDataUrl = parseApicFrame(frame);
    offset += size;
  }
  return out;
}

function parseId3v1(tail: Uint8Array): Partial<AudioTagInfo> {
  if (tail.length < 128 || tail[0] !== 0x54 || tail[1] !== 0x41 || tail[2] !== 0x47) {
    return {};
  }
  const dec = new TextDecoder('latin1');
  return {
    title: cleanText(dec.decode(tail.slice(3, 33))),
    artist: cleanText(dec.decode(tail.slice(33, 63))),
    album: cleanText(dec.decode(tail.slice(63, 93))),
  };
}

function parseMp4Ilst(buf: Uint8Array, view: DataView): Partial<AudioTagInfo> {
  const out: Partial<AudioTagInfo> = {};
  const textDec = new TextDecoder('utf-8', { fatal: false });
  const needle = (code: string) => [code.charCodeAt(0), code.charCodeAt(1), code.charCodeAt(2), code.charCodeAt(3)];

  const findAtomData = (tag: string): Uint8Array | null => {
    const n = needle(tag);
    for (let i = 0; i + 16 < buf.length; i++) {
      if (buf[i] === n[0] && buf[i + 1] === n[1] && buf[i + 2] === n[2] && buf[i + 3] === n[3]) {
        const atomSize = i >= 4 ? view.getUint32(i - 4) : 0;
        if (atomSize < 16 || i - 4 + atomSize > buf.length) continue;
        // Locate 'data' sub-atom inside
        for (let j = i + 4; j + 16 < i - 4 + atomSize; j++) {
          if (buf[j] === 0x64 && buf[j + 1] === 0x61 && buf[j + 2] === 0x74 && buf[j + 3] === 0x61) {
            const dataSize = view.getUint32(j - 4);
            const payloadStart = j + 12;
            const payloadEnd = Math.min(buf.length, j - 4 + dataSize);
            if (payloadEnd > payloadStart) {
              return buf.slice(payloadStart, payloadEnd);
            }
          }
        }
      }
    }
    return null;
  };

  const nam = findAtomData('\xa9nam');
  const art = findAtomData('\xa9ART');
  const alb = findAtomData('\xa9alb');
  const covr = findAtomData('covr');
  if (nam) out.title = cleanText(textDec.decode(nam));
  if (art) out.artist = cleanText(textDec.decode(art));
  if (alb) out.album = cleanText(textDec.decode(alb));
  if (covr) {
    const isPng = covr[0] === 0x89 && covr[1] === 0x50;
    out.coverDataUrl = bytesToDataUrl(isPng ? 'image/png' : 'image/jpeg', covr);
  }
  return out;
}

export function stripAudioExtension(filename: string): string {
  return filename.replace(/\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i, '').trim() || filename;
}

export async function extractAudioTags(file: Blob, fileName: string): Promise<AudioTagInfo> {
  const fallbackTitle = stripAudioExtension(fileName);
  const base: AudioTagInfo = {
    title: fallbackTitle,
    artist: 'Local Audio',
    album: '',
  };

  try {
    // Read first 512 KB for ID3v2 / MP4 header metadata & cover art
    const headSlice = file.slice(0, Math.min(file.size, 512 * 1024));
    const headBuf = new Uint8Array(await headSlice.arrayBuffer());
    const headView = new DataView(headBuf.buffer, headBuf.byteOffset, headBuf.byteLength);

    let parsed: Partial<AudioTagInfo> = {};
    if (headBuf.length >= 10 && headBuf[0] === 0x49 && headBuf[1] === 0x44 && headBuf[2] === 0x33) {
      parsed = parseId3v2(headView, headBuf);
    } else if (headBuf.length >= 12 && headBuf[4] === 0x66 && headBuf[5] === 0x74 && headBuf[6] === 0x79 && headBuf[7] === 0x70) {
      parsed = parseMp4Ilst(headBuf, headView);
    }

    if ((!parsed.title || !parsed.artist) && file.size >= 128) {
      const tailSlice = file.slice(file.size - 128, file.size);
      const tailBuf = new Uint8Array(await tailSlice.arrayBuffer());
      const v1 = parseId3v1(tailBuf);
      parsed = {
        title: parsed.title || v1.title,
        artist: parsed.artist || v1.artist,
        album: parsed.album || v1.album,
        coverDataUrl: parsed.coverDataUrl,
      };
    }

    return {
      title: parsed.title || base.title,
      artist: parsed.artist || base.artist,
      album: parsed.album || base.album,
      coverDataUrl: parsed.coverDataUrl,
    };
  } catch {
    return base;
  }
}
