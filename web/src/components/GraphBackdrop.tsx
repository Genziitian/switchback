import { useEffect, useRef } from 'react';

// A faint ownership network behind the landing page. Nodes drift slowly; as the page scrolls,
// one path lights up hop by hop, like a walk. Static for people who prefer reduced motion.
export default function GraphBackdrop({ scroller }: { scroller: () => HTMLElement | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0, t0 = performance.now();
    // deterministic layout so every visit looks the same
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = 46;
    const nodes = Array.from({ length: N }, () => ({ x: rnd(), y: rnd() * 2.2, p: rnd() * Math.PI * 2, r: 2.2 + rnd() * 2.4 }));
    const edges: [number, number][] = [];
    nodes.forEach((a, i) => {
      const near = nodes.map((b, j) => [j, (a.x - b.x) ** 2 + ((a.y - b.y) * 0.6) ** 2] as [number, number]).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 2);
      near.forEach(([j]) => { if (!edges.some(([p, q]) => (p === j && q === i))) edges.push([i, j]); });
    });
    // a walk: from the lowest node, keep stepping to the neighbour that is highest up
    const walk: number[] = [nodes.reduce((m, n, i) => (n.y > nodes[m].y ? i : m), 0)];
    for (let k = 0; k < 9; k++) {
      const cur = walk[walk.length - 1];
      const nb = edges.filter(([p, q]) => p === cur || q === cur).map(([p, q]) => (p === cur ? q : p)).filter((j) => !walk.includes(j));
      if (!nb.length) break;
      walk.push(nb.sort((a, b) => nodes[a].y - nodes[b].y)[0]);
    }
    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (now: number) => {
      const el = scroller();
      const sy = el ? el.scrollTop : 0;
      const prog = el ? Math.min(1, sy / Math.max(1, el.scrollHeight - el.clientHeight)) : 0;
      const tt = still ? 0 : (now - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      const pos = nodes.map((n) => [n.x * w + Math.sin(tt * 0.25 + n.p) * 14, n.y * h - sy * 0.35 + Math.cos(tt * 0.2 + n.p) * 10]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(35,87,59,0.16)';
      ctx.beginPath();
      edges.forEach(([a, b]) => { ctx.moveTo(pos[a][0], pos[a][1]); ctx.lineTo(pos[b][0], pos[b][1]); });
      ctx.stroke();
      const lit = Math.round(prog * (walk.length - 1)) + 1;
      ctx.strokeStyle = 'rgba(21,128,61,0.55)'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 1; k < lit; k++) { const a = pos[walk[k - 1]], b = pos[walk[k]]; ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
      nodes.forEach((n, i) => {
        const on = walk.indexOf(i); const hot = on >= 0 && on < lit;
        ctx.fillStyle = hot ? 'rgba(21,128,61,0.75)' : 'rgba(35,87,59,0.22)';
        ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], hot ? n.r + 1.5 : n.r, 0, Math.PI * 2); ctx.fill();
      });
      if (!still) raf = requestAnimationFrame(draw);
    };
    resize(); addEventListener('resize', resize);
    const el = scroller(); const onScroll = () => { if (still) draw(0); };
    el?.addEventListener('scroll', onScroll, { passive: true });
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); el?.removeEventListener('scroll', onScroll); };
  }, [scroller]);
  return <canvas ref={ref} className="v3-backdrop" aria-hidden />;
}
