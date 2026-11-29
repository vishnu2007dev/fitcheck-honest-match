// The Screening Desk: resumes fly onto a desk, the top one is scanned against the posting,
// stamped Verified and filed in the shortlist tray; a resume with a made-up claim is torn in half.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { resumeTexture, postingTexture, stampTexture } from './textures.js';

const RW = 2.0;            // resume width (world units)
const PW = 2.5;            // posting width
const AMBER = '#f5b54a';

const LAND = {
  P: { x: 5.3, y: 1.85, z: 0.01, r: 0.03 },
  C: { x: 3.95, y: -0.25, z: 0.02, r: -0.035 },
  A: { x: 2.75, y: -0.6, z: 0.05, r: 0.06 },
  B: { x: 5.05, y: -0.95, z: 0.08, r: -0.08 },
  TRAY: { x: 6.75, y: -2.1 },
};

const RESUME_A = [
  { kind: 'h1', text: 'Jordan Patel' },
  { kind: 'sub', text: 'Computer Science, Arizona State University, Dec 2028' },
  { kind: 'label', text: 'PROJECTS' },
  { kind: 'body', text: 'Built a React front end used by 40 classmates', key: 'react' },
  { kind: 'body', text: 'Python bot for a 300-member Discord server', key: 'py' },
  { kind: 'body', text: 'Git: 120 commits on StudyBuddy', key: 'git' },
  { kind: 'label', text: 'EXPERIENCE' },
  { kind: 'body', text: 'IT help desk, ASU Library' },
];
const RESUME_B = [
  { kind: 'h1', text: 'Sam Rivera' },
  { kind: 'sub', text: 'Computer Science, Dec 2028' },
  { kind: 'label', text: 'PROJECTS' },
  { kind: 'body', text: 'Course planner web app' },
  { kind: 'body', text: 'Deployed the API on AWS Lambda', key: 'aws' },
  { kind: 'body', text: 'Led a team of 5 at a hackathon' },
  { kind: 'label', text: 'SKILLS' },
  { kind: 'body', text: 'Java, Python, SQL' },
];
const RESUME_C = [
  { kind: 'h1', text: 'Taylor Kim' },
  { kind: 'sub', text: 'Software Engineering, May 2029' },
  { kind: 'label', text: 'PROJECTS' },
  { kind: 'body', text: 'Portfolio site and blog' },
  { kind: 'body', text: 'Data structures coursework' },
];
const REQS = [
  { key: 'py', text: 'Python or Java' },
  { key: 'react', text: 'React web interfaces' },
  { key: 'git', text: 'Git version control' },
  { key: 'aws', text: 'Cloud services such as AWS' },
];

// point on a sheet (u,v in 0..1 from top-left) -> world, using the landed pose
function sheetPoint(pose, w, h, u, v, lift = 0) {
  const lx = (u - 0.5) * w, ly = (0.5 - v) * h;
  const c = Math.cos(pose.r), s = Math.sin(pose.r);
  return new THREE.Vector3(pose.x + lx * c - ly * s, pose.y + lx * s + ly * c, pose.z + lift);
}

function Overlay({ rect, w, h, color, matRef, z = 0.004 }) {
  const cx = ((rect.x0 + rect.x1) / 2 - 0.5) * w;
  const cy = (0.5 - (rect.y0 + rect.y1) / 2) * h;
  return (
    <mesh position={[cx, cy, z]}>
      <planeGeometry args={[(rect.x1 - rect.x0) * w, (rect.y1 - rect.y0) * h * 1.15]} />
      <meshBasicMaterial ref={matRef} color={color} transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

// A bendable sheet: a segmented plane whose edges lift while it flies.
function BendSheet({ texture, w, h, bend, matRef, children, groupRef }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h, 24, 2), [w, h]);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo]);
  const last = useRef(-1);
  useFrame(() => {
    const b = bend.v;
    if (Math.abs(b - last.current) < 0.001) return;
    last.current = b;
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3] / (w / 2), y = base[i * 3 + 1] / (h / 2);
      p.setZ(i, b * (x * x * 0.55 + y * y * 0.15));
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <group ref={groupRef}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial ref={matRef} map={texture} roughness={0.85} transparent side={THREE.DoubleSide} />
      </mesh>
      {children}
    </group>
  );
}

// Two halves of one sheet along a jagged tear, sharing one texture.
function useTornHalves(w, h) {
  return useMemo(() => {
    const pts = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const y = h / 2 - (i / n) * h;
      const x = 0.04 + (i % 2 === 0 ? 1 : -1) * (0.035 + Math.random() * 0.05) + Math.sin(i * 1.7) * 0.03;
      pts.push(new THREE.Vector2(x, y));
    }
    const left = new THREE.Shape();
    left.moveTo(-w / 2, -h / 2); left.lineTo(-w / 2, h / 2);
    pts.forEach((p) => left.lineTo(p.x, p.y));
    left.lineTo(-w / 2, -h / 2);
    const right = new THREE.Shape();
    right.moveTo(w / 2, h / 2); right.lineTo(w / 2, -h / 2);
    [...pts].reverse().forEach((p) => right.lineTo(p.x, p.y));
    right.lineTo(w / 2, h / 2);
    const mk = (shape) => {
      const g = new THREE.ShapeGeometry(shape);
      const pos = g.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + w / 2) / w; uv[i * 2 + 1] = (pos.getY(i) + h / 2) / h; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      return g;
    };
    return { left: mk(left), right: mk(right) };
  }, [w, h]);
}

function Connector({ from, to, color, lineRef }) {
  const { points, length } = useMemo(() => {
    const mid = from.clone().lerp(to, 0.5); mid.z += 0.9;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    return { points: curve.getPoints(40), length: curve.getLength() };
  }, [from, to]);
  return <Line ref={lineRef} points={points} color={color} lineWidth={2.6} dashed dashSize={length} gapSize={length} dashOffset={length} transparent opacity={0.95} userData={{ length }} />;
}

function CameraRig() {
  const { camera, size } = useThree();
  const target = useRef(new THREE.Vector3());
  const base = useRef(new THREE.Vector3());
  const off = useRef({ x: 0, y: 0 });
  const mouse = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (size.width < 760 || size.width / size.height < 1.05) { base.current.set(4.7, -4.6, 10.8); target.current.set(4.7, -0.5, 0); }
    else { base.current.set(1.0, -3.9, 9.7); target.current.set(1.75, -0.4, 0); }
    camera.position.copy(base.current);
    camera.lookAt(target.current);
  }, [size.width, size.height, camera]);
  useEffect(() => {
    const onMove = (e) => { mouse.current.x = e.clientX / window.innerWidth - 0.5; mouse.current.y = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  useFrame(() => {
    // small, smoothed tilt toward the pointer, always relative to the same base position
    off.current.x += (mouse.current.x * 0.6 - off.current.x) * 0.05;
    off.current.y += (-mouse.current.y * 0.4 - off.current.y) * 0.05;
    camera.position.set(base.current.x + off.current.x, base.current.y + off.current.y, base.current.z);
    camera.lookAt(target.current);
  });
  return null;
}

function Scene({ scoreRef, reduced }) {
  const texA = useMemo(() => resumeTexture(RESUME_A), []);
  const texB = useMemo(() => resumeTexture(RESUME_B), []);
  const texC = useMemo(() => resumeTexture(RESUME_C), []);
  const texP = useMemo(() => postingTexture('Software Engineering Intern', 'Summer 2027, Phoenix, AZ', REQS), []);
  const stampTex = useMemo(() => stampTexture('VERIFIED', '#1e8f5c'), []);
  const trayTex = useMemo(() => stampTexture('SHORTLIST', '#c9a15a'), []);
  const RH = RW * texA.aspect, PH = PW * texP.aspect;
  const halves = useTornHalves(RW, RH);

  const g = { A: useRef(), B: useRef(), C: useRef(), P: useRef(), L: useRef(), R: useRef(), stamp: useRef(), scan: useRef() };
  const m = { A: useRef(), C: useRef(), P: useRef(), L: useRef(), R: useRef(), decal: useRef(), scan: useRef(), glow: useRef(), red: useRef(),
    hA: [useRef(), useRef(), useRef()], hP: [useRef(), useRef(), useRef()] };
  const lines = [useRef(), useRef(), useRef()];
  const bendA = useMemo(() => ({ v: 0 }), []);
  const bendC = useMemo(() => ({ v: 0 }), []);
  const keys = ['py', 'react', 'git'];

  const conns = useMemo(() => keys.map((k) => {
    const pr = texP.rects[k], rr = texA.rects[k];
    return {
      from: sheetPoint(LAND.P, PW, PH, pr.x0, (pr.y0 + pr.y1) / 2, 0.02),
      to: sheetPoint(LAND.A, RW, RH, rr.x1, (rr.y0 + rr.y1) / 2, 0.02),
    };
  }), []);

  useEffect(() => {
    const set = (o, p) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, 0, p.r); };
    const fade = (refs, v) => refs.forEach((r) => r.current && (r.current.opacity = v));
    const tl = gsap.timeline({ repeat: reduced ? 0 : -1, repeatDelay: 0.4, defaults: { ease: 'power3.out' } });

    tl.call(() => {
      set(g.P.current, { ...LAND.P, y: LAND.P.y + 4.5, r: 0.25 });
      set(g.C.current, { x: 10, y: 5, z: 2.5, r: 0.9 });
      set(g.A.current, { x: 9.5, y: 6.5, z: 3.2, r: -0.7 });
      set(g.B.current, { x: 11, y: 4, z: 3.6, r: 1.2 });
      g.A.current.scale.setScalar(1);
      [g.L, g.R].forEach((r) => { r.current.position.set(0, 0, 0); r.current.rotation.set(0, 0, 0); });
      fade([m.A, m.C, m.P, m.L, m.R], 1);
      fade([m.decal, m.scan, m.glow, m.red, ...m.hA, ...m.hP], 0);
      g.stamp.current.position.set(LAND.A.x + 0.05, LAND.A.y - 0.75, 2.6);
      g.stamp.current.visible = false;
      g.scan.current.position.y = RH / 2;
      bendA.v = 0.5; bendC.v = 0.4;
      lines.forEach((l) => { if (l.current) { l.current.visible = true; l.current.material.dashOffset = l.current.userData.length; l.current.material.opacity = 0.95; } });
      if (scoreRef.current) { scoreRef.current.textContent = '0'; scoreRef.current.parentElement.style.opacity = '0'; }
    });

    // 1. posting drops in, resumes fly onto the desk
    tl.to(g.P.current.position, { y: LAND.P.y, duration: 0.8 }, 0.1)
      .to(g.P.current.rotation, { z: LAND.P.r, duration: 0.8 }, 0.1)
      .to(g.C.current.position, { x: LAND.C.x, y: LAND.C.y, z: LAND.C.z, duration: 1.1 }, 0.3)
      .to(g.C.current.rotation, { z: LAND.C.r, duration: 1.1 }, 0.3)
      .to(bendC, { v: 0, duration: 1.1 }, 0.3)
      .to(g.A.current.position, { x: LAND.A.x, y: LAND.A.y, z: LAND.A.z, duration: 1.15 }, 0.55)
      .to(g.A.current.rotation, { z: LAND.A.r, duration: 1.15 }, 0.55)
      .to(bendA, { v: 0, duration: 1.2, ease: 'elastic.out(1, 0.6)' }, 0.55)
      .to(g.B.current.position, { x: LAND.B.x, y: LAND.B.y, z: LAND.B.z, duration: 1.15 }, 0.8)
      .to(g.B.current.rotation, { z: LAND.B.r, duration: 1.15 }, 0.8);

    // 2. scan the top resume, highlight matching lines, draw connectors from the posting
    tl.to([m.scan.current, m.glow.current], { opacity: (i) => (i ? 0.25 : 1), duration: 0.2 }, 2.0)
      .to(g.scan.current.position, { y: -RH / 2, duration: 1.3, ease: 'none' }, 2.0)
      .to([m.scan.current, m.glow.current], { opacity: 0, duration: 0.2 }, 3.25);
    keys.forEach((k, i) => {
      const t = 2.2 + i * 0.32;
      tl.to(m.hP[i].current, { opacity: 0.55, duration: 0.25 }, t)
        .to(m.hA[i].current, { opacity: 0.55, duration: 0.25 }, t + 0.2)
        .to(lines[i].current.material, { dashOffset: 0, duration: 0.7, ease: 'power2.inOut' }, t);
    });

    // 3. stamp it Verified
    tl.set(g.stamp.current, { visible: true }, 3.6)
      .to(g.stamp.current.position, { z: 0.16, duration: 0.36, ease: 'power4.in' }, 3.6)
      .to(m.decal.current, { opacity: 0.95, duration: 0.05 }, 3.97)
      .to(g.A.current.position, { z: LAND.A.z - 0.03, duration: 0.06, yoyo: true, repeat: 1 }, 3.97)
      .to(g.stamp.current.position, { z: 2.6, duration: 0.4, ease: 'power2.in' }, 4.15)
      .set(g.stamp.current, { visible: false }, 4.55);

    // 4. file it in the shortlist tray
    tl.to(lines.map((l) => l.current.material), { opacity: 0, duration: 0.35 }, 4.55)
      .set(lines.map((l) => l.current), { visible: false }, 4.95)
      .to([...m.hP.map((r) => r.current)], { opacity: 0, duration: 0.35 }, 4.55)
      .to(g.A.current.position, { x: LAND.TRAY.x, y: LAND.TRAY.y, z: 0.12, duration: 0.95, ease: 'power2.inOut' }, 4.7)
      .to(g.A.current.rotation, { z: 0.18, duration: 0.95, ease: 'power2.inOut' }, 4.7)
      .to(g.A.current.scale, { x: 0.82, y: 0.82, z: 0.82, duration: 0.95 }, 4.7);

    // 5. the made-up claim flashes red, then the resume tears in half
    tl.to(m.red.current, { opacity: 0.6, duration: 0.18, yoyo: true, repeat: 5, ease: 'none' }, 5.6)
      .to(m.red.current, { opacity: 0.6, duration: 0.1 }, 6.7)
      .to(g.L.current.position, { x: -1.4, y: -2.6, z: 0.4, duration: 1.2, ease: 'power2.in' }, 6.95)
      .to(g.L.current.rotation, { z: 0.85, y: -0.6, duration: 1.2, ease: 'power2.in' }, 6.95)
      .to(g.R.current.position, { x: 1.6, y: -3.0, z: 0.6, duration: 1.25, ease: 'power2.in' }, 6.95)
      .to(g.R.current.rotation, { z: -1.0, x: 0.5, duration: 1.25, ease: 'power2.in' }, 6.95)
      .to([m.L.current, m.R.current, m.red.current], { opacity: 0, duration: 0.5 }, 7.75);

    // 6. score
    const sc = { v: 0 };
    tl.to(scoreRef.current?.parentElement || {}, { opacity: 1, duration: 0.3 }, 7.9)
      .to(sc, { v: 68, duration: 1.0, ease: 'power2.out', onUpdate: () => { if (scoreRef.current) scoreRef.current.textContent = String(Math.round(sc.v)); } }, 7.9)
      .call(() => { if (scoreRef.current) scoreRef.current.textContent = '68'; }, null, 8.95);

    // 7. clear the desk for the next round
    if (!reduced) {
      tl.to([m.A.current, m.C.current, m.P.current, m.decal.current, ...m.hA.map((r) => r.current)], { opacity: 0, duration: 0.6 }, 10.0)
        .to(scoreRef.current?.parentElement || {}, { opacity: 0, duration: 0.6 }, 10.0);
    } else {
      tl.progress(1);
    }
    if (typeof window !== 'undefined') window.__deskTl = tl;
    return () => tl.kill();
  }, []);

  return (
    <>
      <color attach="background" args={['#0d0b09']} />
      <fog attach="fog" args={['#0d0b09', 12, 26]} />
      <ambientLight intensity={0.7} />
      <spotLight position={[3.2, 2.5, 9]} angle={0.62} penumbra={0.75} intensity={190} color="#ffe2b8" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-bias={-0.0004} />
      <pointLight position={[9, -4, 3]} intensity={6} color="#7fb6ff" />
      <CameraRig />

      <mesh position={[3.5, 0, 0]} receiveShadow>
        <planeGeometry args={[44, 30]} />
        <meshStandardMaterial color="#1c1611" roughness={0.92} />
      </mesh>

      {/* shortlist tray */}
      <group position={[LAND.TRAY.x, LAND.TRAY.y, 0]}>
        <mesh position={[0, 0, 0.01]} receiveShadow><planeGeometry args={[2.25, 2.95]} /><meshStandardMaterial color="#2a2119" roughness={0.8} /></mesh>
        {[[0, 1.5, 2.35, 0.08], [0, -1.5, 2.35, 0.08], [1.15, 0, 0.08, 3.05], [-1.15, 0, 0.08, 3.05]].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.09]} castShadow><boxGeometry args={[w, h, 0.18]} /><meshStandardMaterial color="#3a2d21" roughness={0.6} /></mesh>
        ))}
        <mesh position={[0, -1.75, 0.02]} rotation={[0, 0, 0]}><planeGeometry args={[1.1, 0.43]} /><meshBasicMaterial map={trayTex} transparent opacity={0.8} depthWrite={false} /></mesh>
      </group>

      {/* posting */}
      <group ref={g.P}>
        <mesh castShadow receiveShadow><planeGeometry args={[PW, PH]} /><meshStandardMaterial ref={m.P} map={texP.texture} roughness={0.85} transparent /></mesh>
        {keys.map((k, i) => <Overlay key={k} rect={texP.rects[k]} w={PW} h={PH} color="#ffd34d" matRef={m.hP[i]} />)}
        <mesh position={[0, PH / 2 - 0.06, 0.03]} castShadow><cylinderGeometry args={[0.07, 0.07, 0.06, 20]} /><meshStandardMaterial color="#d2453b" roughness={0.4} /></mesh>
      </group>

      {/* decor resume underneath */}
      <BendSheet groupRef={g.C} texture={texC.texture} w={RW} h={RW * texC.aspect} bend={bendC} matRef={m.C} />

      {/* resume A: matches, stamped, filed */}
      <BendSheet groupRef={g.A} texture={texA.texture} w={RW} h={RH} bend={bendA} matRef={m.A}>
        {keys.map((k, i) => <Overlay key={k} rect={texA.rects[k]} w={RW} h={RH} color="#ffd34d" matRef={m.hA[i]} />)}
        <group ref={g.scan} position={[0, RH / 2, 0.012]}>
          <mesh><planeGeometry args={[RW * 1.06, 0.025]} /><meshBasicMaterial ref={m.scan} color={AMBER} transparent opacity={0} depthWrite={false} /></mesh>
          <mesh position={[0, 0.12, -0.001]}><planeGeometry args={[RW * 1.06, 0.26]} /><meshBasicMaterial ref={m.glow} color={AMBER} transparent opacity={0} depthWrite={false} /></mesh>
        </group>
        <mesh position={[0.25, -RH / 2 + 0.55, 0.008]} rotation={[0, 0, -0.14]}><planeGeometry args={[1.05, 0.41]} /><meshBasicMaterial ref={m.decal} map={stampTex} transparent opacity={0} depthWrite={false} /></mesh>
      </BendSheet>

      {/* resume B: made-up claim, torn */}
      <group ref={g.B}>
        <group ref={g.L}><mesh geometry={halves.left} castShadow receiveShadow><meshStandardMaterial ref={m.L} map={texB.texture} roughness={0.85} transparent side={THREE.DoubleSide} /></mesh></group>
        <group ref={g.R}><mesh geometry={halves.right} castShadow receiveShadow><meshStandardMaterial ref={m.R} map={texB.texture} roughness={0.85} transparent side={THREE.DoubleSide} /></mesh></group>
        <Overlay rect={texB.rects.aws} w={RW} h={RH} color="#ff4d4d" matRef={m.red} z={0.01} />
      </group>

      {/* rubber stamp */}
      <group ref={g.stamp}>
        <mesh castShadow><boxGeometry args={[1.0, 0.42, 0.14]} /><meshStandardMaterial color="#1e6e49" roughness={0.5} /></mesh>
        <mesh position={[0, 0, 0.3]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.1, 0.13, 0.46, 24]} /><meshStandardMaterial color="#5a3e27" roughness={0.6} /></mesh>
        <mesh position={[0, 0, 0.6]} castShadow><sphereGeometry args={[0.2, 24, 16]} /><meshStandardMaterial color="#6b4a2e" roughness={0.5} /></mesh>
      </group>

      {conns.map((c, i) => <Connector key={i} from={c.from} to={c.to} color={AMBER} lineRef={lines[i]} />)}
    </>
  );
}

export default function DeskScene({ scoreRef }) {
  const wrap = useRef(null);
  const [visible, setVisible] = useState(true);
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const small = typeof window !== 'undefined' && window.innerWidth < 720;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className="desk-canvas" aria-hidden="true">
      <Canvas shadows={!small} dpr={small ? [1, 1.5] : [1, 1.75]} frameloop={visible ? 'always' : 'never'} camera={{ fov: 38, near: 0.1, far: 60, position: [2.6, -3.4, 9.2] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
        <Scene scoreRef={scoreRef} reduced={reduced} />
      </Canvas>
    </div>
  );
}
