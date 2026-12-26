// Read ISO BMFF metadata locally. Skip media payloads and cap work on malformed files.
(() => {
  'use strict';

  const codecs = new Map(Object.entries({
    avc1: 'H.264', avc3: 'H.264', hvc1: 'H.265', hev1: 'H.265',
    dvhe: 'H.265', dvh1: 'H.265', av01: 'AV1', vp09: 'VP9',
    vp08: 'VP8', mp4v: 'MPEG-4', jpeg: 'Motion JPEG',
    apch: 'ProRes', apcn: 'ProRes', ap4h: 'ProRes', apcs: 'ProRes',
    mp4a: 'mp4a', 'ac-3': 'AC-3', 'ec-3': 'E-AC-3', Opus: 'Opus',
    alac: 'ALAC', fLaC: 'FLAC', lpcm: 'PCM', sowt: 'PCM', twos: 'PCM',
    '.mp3': 'MP3'
  }));
  const decoder = new TextDecoder();
  const fourCC = (v, offset) => decoder.decode(new Uint8Array(v.buffer, offset, 4));
  const uint64 = (v, offset) => v.getUint32(offset) * 4294967296 + v.getUint32(offset + 4);

  function sphericalXML(view, track) {
    const xml = decoder.decode(view);
    if (!/GSpherical:|ns\.google\.com\/videos\/1\.0\/spherical/i.test(xml)) return;
    const projection = xml.match(/ProjectionType\s*(?:>|=\s*["'])\s*(equirectangular|cubemap|mesh)\b/i);
    const stereo = xml.match(/StereoMode\s*(?:>|=\s*["'])\s*(mono|left-right|top-bottom)\b/i);
    if (projection) track.projection ??= projection[1].toLowerCase();
    if (stereo) track.stereo ??= { mono: 'mono', 'left-right': 'sbs', 'top-bottom': 'tb' }[stereo[1].toLowerCase()];
  }

  globalThis.inspectVideo = async function inspectVideo(file) {
    const result = {
      codec: null, width: null, height: null, duration: null, fps: null,
      projection: null, stereo: null, audioCodec: null
    };
    let budget = 2 * 1024 * 1024;
    let boxes = 4096;

    async function read(start, length) {
      if (length > budget || start < 0 || length < 0 || start + length > file.size) return null;
      budget -= length;
      const buffer = await file.slice(start, start + length).arrayBuffer();
      return buffer.byteLength === length ? new DataView(buffer) : null;
    }

    async function* children(start, end) {
      while (start + 8 <= end && boxes-- > 0) {
        const header = await read(start, 8);
        if (!header) return;
        let size = header.getUint32(0);
        let data = start + 8;
        if (size === 1) {
          if (data + 8 > end) return;
          const large = await read(data, 8);
          if (!large) return;
          size = uint64(large, 0);
          data += 8;
        } else if (!size) size = end - start;
        if (size < data - start || size > end - start) return;
        start += size;
        yield { type: fourCC(header, 4), start: start - size, data, end: start, length: start - data };
      }
    }

    async function parse(start, end, track, depth = 0) {
      if (depth > 12) return;
      for await (const box of children(start, end)) {
        const { type, data, length } = box;
        const prefix = n => length >= n ? read(data, n) : null;
        if (['mdia', 'minf', 'stbl', 'sv3d', 'proj', 'udta'].includes(type)) {
          await parse(data, box.end, track, depth + 1);
        } else if (type === 'mvhd' || type === 'mdhd') {
          const v = await read(data, Math.min(length, 32));
          if (!v || length < 20 || v.getUint8(0) > 1) continue;
          const long = v.getUint8(0) === 1;
          if (long && length < 32) continue;
          track.scale = v.getUint32(long ? 20 : 12);
          const ticks = long ? uint64(v, 24) : v.getUint32(16);
          if (track.scale && ticks && Number.isSafeInteger(ticks) && (long || ticks !== 0xffffffff)) {
            track.duration = ticks / track.scale;
          }
        } else if (type === 'hdlr') {
          const v = await prefix(12);
          if (v && ['vide', 'soun'].includes(fourCC(v, 8))) track.handler = fourCC(v, 8);
        } else if (type === 'tkhd') {
          const v = await prefix(1);
          if (!v) continue;
          const offset = v.getUint8(0) === 1 ? 88 : 76;
          const dims = await prefix(offset + 8);
          if (dims) {
            track.width ||= dims.getUint16(offset);
            track.height ||= dims.getUint16(offset + 4);
          }
        } else if (type === 'stsd') {
          const v = await prefix(8);
          if (!v || !v.getUint32(4)) continue;
          for await (const entry of children(data + 8, box.end)) {
            track.codec = codecs.get(entry.type) || (/^[\w. -]{4}$/.test(entry.type) ? entry.type : null);
            if (track.handler === 'vide' && entry.length >= 78) {
              const dims = await read(entry.data + 24, 4);
              if (dims) {
                track.width = dims.getUint16(0) || track.width;
                track.height = dims.getUint16(2) || track.height;
              }
              await parse(entry.data + 78, entry.end, track, depth + 1);
            }
            break;
          }
        } else if (type === 'stts') {
          const v = await prefix(8);
          const count = v?.getUint32(4);
          if (!count || count > 65536 || 8 + count * 8 > length) continue;
          const table = await read(data + 8, count * 8);
          if (!table) continue;
          let frames = 0, ticks = 0;
          for (let i = 0; i < count * 8; i += 8) {
            const n = table.getUint32(i);
            frames += n;
            ticks += n * table.getUint32(i + 4);
          }
          if (ticks && Number.isSafeInteger(ticks)) track.framesPerTick = frames / ticks;
        } else if (type === 'st3d') {
          const v = await prefix(5);
          if (v) track.stereo = ['mono', 'tb', 'sbs'][v.getUint8(4)] ?? track.stereo;
        } else if (['equi', 'cbmp', 'mshp'].includes(type)) {
          track.projection = { equi: 'equirectangular', cbmp: 'cubemap', mshp: 'mesh' }[type];
        } else if (type === 'uuid' || type === 'XMP_') {
          const xml = await read(data, Math.min(length, 65536));
          if (xml) sphericalXML(xml, track);
        }
      }
    }

    if (!Number.isSafeInteger(file?.size) || !file.slice) return result;
    for await (const movie of children(0, file.size)) {
      if (movie.type !== 'moov') continue;
      const info = {};
      let video;
      for await (const box of children(movie.data, movie.end)) {
        if (box.type === 'trak') {
          const track = {};
          await parse(box.data, box.end, track);
          if (track.handler === 'vide') video ??= track;
          if (track.handler === 'soun') result.audioCodec ??= track.codec ?? null;
        } else if (['mvhd', 'uuid', 'udta', 'XMP_'].includes(box.type)) {
          await parse(box.start, box.end, info);
        }
      }
      result.duration = info.duration ?? video?.duration ?? null;
      if (video) {
        for (const key of ['codec', 'width', 'height', 'projection', 'stereo']) {
          result[key] = video[key] || info[key] || null;
        }
        if (video.scale && video.framesPerTick) result.fps = video.scale * video.framesPerTick;
      }
      break;
    }
    return result;
  };
})();
