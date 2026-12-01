/* Platform: reads answer sheets off the main thread */
importScripts('omr.js?v=163689d6e3');
onmessage = (e) => {
  const m = e.data;
  try {
    const g = new Uint8Array(m.buf);
    if (m.type === 'preview') {
      const f = OMR.findSheet(g, m.w, m.h, true);
      postMessage({ type: 'preview', id: m.id, found: !!f, q: f ? f.q : null, ppm: f ? f.ppm : 0 });
    } else if (m.type === 'analyze') {
      const t0 = Date.now(), r = OMR.analyze(g, m.w, m.h);
      if (!r) { postMessage({ type: 'analyze', id: m.id, found: false, ms: Date.now() - t0 }); return; }
      postMessage({ type: 'analyze', id: m.id, found: true, q: r.q, ppm: r.ppm, far: r.far, dec: r.dec, rect: r.rect.buffer,
        PW: OMR.PW, PH: OMR.PH, S: OMR.S, ms: Date.now() - t0 }, [r.rect.buffer]);
    }
  } catch (err) { postMessage({ type: m.type, id: m.id, error: String((err && err.message) || err) }); }
};
