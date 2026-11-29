// The Screening Desk: resumes fly onto a desk, the top one is scanned against the posting,
// stamped Verified and slipped into the shortlist folder; a resume with a made-up claim is torn in half.
// Plays once and rests on the final scene.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { resumeTexture, postingTexture, stampTexture, labelTexture } from './textures.js';

const RW = 1.6;            // resume width (world units)
const PW = 2.3;            // posting width
const FS = 0.8;            // folder scale
const AMBER = '#f5b54a';  // scan line colour

const LAND = {
  A: { x: 3.05, y: 0.55, z: 0.03, r: 0.02 },
  B: { x: 5.25, y: 0.5, z: 0.03, r: -0.03 },
  P: { x: 5.25, y: 2.85, z: 0.01, r: 0.02 },
  FOLDER: { x: 3.1, y: -2.15, r: 0 },
};
// where the Verified mark sits on resume A (local to the sheet); the stamp lands exactly here
const DECAL = { x: 0.1, y: -0.62, r: -0.09, w: 0.92, h: 0.36 };

const RESUME_A = {
  name: 'Jordan Patel', contact: 'Tempe, AZ  ·  Computer Science, ASU  ·  Dec 2028',
  sections: [
    { title: 'Projects', lines: [
      { text: 'Built a React front end used by 40 classmates', key: 'react' },
      { text: 'Python bot for a 300-member Discord server', key: 'py' },
      { text: 'Git: 120 commits across 3 repositories', key: 'git' },
    ] },
    { title: 'Experience', lines: [{ text: 'IT help desk assistant, ASU Library' }, { text: 'Resolved 200+ laptop and network tickets' }] },
  ],
};
const RESUME_B = {
  name: 'Sam Rivera', contact: 'Phoenix, AZ  ·  Computer Science  ·  Dec 2028',
  sections: [
    { title: 'Projects', lines: [
      { text: 'Course planner app serving 10,000 users', key: 'users' },
      { text: 'Deployed the API on AWS Lambda', key: 'aws' },
      { text: 'Led a team of 5 at a weekend hackathon', key: 'lead' },
    ] },
    { title: 'Skills', lines: [{ text: 'Expert in Java, Python, SQL, Kubernetes', key: 'expert' }] },
  ],
};
const REQS = [
  { key: 'py', text: 'Python or Java' },
  { key: 'react', text: 'React web interfaces' },
  { key: 'git', text: 'Git version control' },
  { key: 'aws', text: 'Cloud services such as AWS' },
];

function Overlay({ rect, w, h, color, matRef, z = 0.004 }) {
  const cx = ((rect.x0 + rect.x1) / 2 - 0.5) * w;
  const cy = (0.5 - (rect.y0 + rect.y1) / 2) * h;
  return (
    <mesh position={[cx, cy, z]}>
      <planeGeometry args={[(rect.x1 - rect.x0) * w, (rect.y1 - rect.y0) * h * 1.1]} />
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
        <meshStandardMaterial ref={matRef} map={texture} roughness={0.9} transparent side={THREE.DoubleSide} />
      </mesh>
      {children}
    </group>
  );
}

// Irregular rip line (layered noise, like real torn paper) and the two halves on each side of it.
function useTear(w, h) {
  return useMemo(() => {
    const n = 90, ph1 = Math.random() * 6, ph2 = Math.random() * 6;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const y = h / 2 - t * h;
      const x = 0.05 + 0.07 * Math.sin(t * 3.3 + ph1) + 0.03 * Math.sin(t * 11.7 + ph2) + (Math.random() - 0.5) * 0.022;
      pts.push(new THREE.Vector2(x, y));
    }
    const bottom = pts[pts.length - 1];
    const build = (shape) => {
      const g = new THREE.ShapeGeometry(shape, 1);
      const pos = g.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + w / 2) / w; uv[i * 2 + 1] = (pos.getY(i) + h / 2) / h; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      // pivot at the bottom of the rip so the halves open from the top
      g.translate(-bottom.x, -bottom.y, 0);
      return g;
    };
    const left = new THREE.Shape();
    left.moveTo(-w / 2, -h / 2); left.lineTo(-w / 2, h / 2);
    pts.forEach((p) => left.lineTo(p.x, p.y));
    left.lineTo(-w / 2, -h / 2);
    const right = new THREE.Shape();
    right.moveTo(w / 2, h / 2); right.lineTo(w / 2, -h / 2);
    [...pts].reverse().forEach((p) => right.lineTo(p.x, p.y));
    right.lineTo(w / 2, h / 2);
    // white torn fibres along each edge
    const edge = pts.map((p) => new THREE.Vector3(p.x - bottom.x, p.y - bottom.y, 0.003));
    return { left: build(left), right: build(right), pivot: bottom, edge };
  }, [w, h]);
}

function CameraRig() {
  const { camera, size } = useThree();
  const target = useRef(new THREE.Vector3());
  const base = useRef(new THREE.Vector3());
  const off = useRef({ x: 0, y: 0 });
  const mouse = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (size.width < 760 || size.width / size.height < 1.05) { base.current.set(4.2, -3.4, 12.4); target.current.set(4.2, 0.15, 0); }
    else { base.current.set(0.45, -3.9, 10.6); target.current.set(1.15, -0.3, 0); }
    camera.position.copy(base.current);
    camera.lookAt(target.current);
  }, [size.width, size.height, camera]);
  useEffect(() => {
    const onMove = (e) => { mouse.current.x = e.clientX / window.innerWidth - 0.5; mouse.current.y = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  useFrame(() => {
    off.current.x += (mouse.current.x * 0.6 - off.current.x) * 0.05;
    off.current.y += (-mouse.current.y * 0.4 - off.current.y) * 0.05;
    camera.position.set(base.current.x + off.current.x, base.current.y + off.current.y, base.current.z);
    camera.lookAt(target.current);
  });
  return null;
}

function Folder({ frontRef }) {
  const tab = useMemo(() => labelTexture('Shortlist'), []);
  const { x, y, r } = LAND.FOLDER;
  return (
    <group position={[x, y, 0]} rotation={[0, 0, r]} scale={[FS, FS, 1]}>
      {/* back panel with tab */}
      <mesh position={[0, 0.1, 0.012]} receiveShadow castShadow><planeGeometry args={[2.35, 2.7]} /><meshStandardMaterial color="#d2ad72" roughness={0.85} /></mesh>
      <mesh position={[-0.62, 1.58, 0.012]} receiveShadow><planeGeometry args={[1.0, 0.36]} /><meshStandardMaterial color="#d2ad72" roughness={0.85} /></mesh>
      <mesh position={[-0.62, 1.58, 0.014]}><planeGeometry args={[0.9, 0.28]} /><meshBasicMaterial map={tab} transparent depthWrite={false} /></mesh>
      {/* front panel, above the filed sheet */}
      <mesh ref={frontRef} position={[0, -0.42, 0.13]} castShadow receiveShadow><planeGeometry args={[2.39, 1.7]} /><meshStandardMaterial color="#dcb87c" roughness={0.8} /></mesh>
    </group>
  );
}

function Scene({ scoreRef, reduced }) {
  const texA = useMemo(() => resumeTexture(RESUME_A), []);
  const texB = useMemo(() => resumeTexture(RESUME_B), []);
  const texP = useMemo(() => postingTexture('Software Engineering Intern', 'Northwind  ·  Summer 2027  ·  Phoenix, AZ', REQS, ['Unit testing', 'SQL databases']), []);
  const stampTex = useMemo(() => stampTexture('VERIFIED', '#1e8f5c'), []);
  const RH = RW * texA.aspect, PH = PW * texP.aspect;
  const tear = useTear(RW, RH);
  const redKeys = ['users', 'aws', 'lead', 'expert'];

  const g = { A: useRef(), B: useRef(), P: useRef(), L: useRef(), R: useRef(), stamp: useRef(), scan: useRef() };
  const m = { A: useRef(), P: useRef(), L: useRef(), R: useRef(), decal: useRef(), scan: useRef(), glow: useRef(),
    hA: [useRef(), useRef(), useRef()], hP: [useRef(), useRef(), useRef()], red: [useRef(), useRef(), useRef(), useRef()] };
  const edgeL = useRef(), edgeR = useRef(), intactB = useRef();
  const bendA = useMemo(() => ({ v: 0 }), []);
  const keys = ['py', 'react', 'git'];

  // the stamp's landing pose = the decal's pose on resume A, in world space
  const hit = useMemo(() => {
    const c = Math.cos(LAND.A.r), s = Math.sin(LAND.A.r);
    return { x: LAND.A.x + DECAL.x * c - DECAL.y * s, y: LAND.A.y + DECAL.x * s + DECAL.y * c, r: LAND.A.r + DECAL.r };
  }, []);
  const F = LAND.FOLDER;
  const entryY = F.y + 1.6;   // high enough that the sheet clears the folder's front flap
  const filedY = F.y + 0.18;

  useEffect(() => {
    const set = (o, p) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, 0, p.r); };
    const reds = m.red.map((r) => r.current);
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

    tl.call(() => {
      set(g.P.current, { ...LAND.P, y: LAND.P.y + 4.5, r: 0.25 });
      set(g.A.current, { x: 9.5, y: 6.5, z: 3.2, r: -0.7 });
      set(g.B.current, { x: 11, y: 4.5, z: 3.6, r: 1.2 });
      g.A.current.scale.setScalar(1);
      g.L.current.position.set(tear.pivot.x, tear.pivot.y, 0); g.L.current.rotation.set(0, 0, 0);
      g.R.current.position.set(tear.pivot.x, tear.pivot.y, 0); g.R.current.rotation.set(0, 0, 0);
      g.L.current.visible = false; g.R.current.visible = false; intactB.current.visible = true;
      [m.decal, m.scan, m.glow, ...m.hA, ...m.hP].forEach((r) => (r.current.opacity = 0));
      reds.forEach((r) => (r.opacity = 0));
      [edgeL, edgeR].forEach((e) => { if (e.current) e.current.material.opacity = 0; });
      g.stamp.current.position.set(hit.x, hit.y, 2.4); g.stamp.current.rotation.set(0, 0, hit.r);
      g.stamp.current.visible = false;
      g.scan.current.position.y = RH / 2;
      bendA.v = 0.5;
      if (scoreRef.current) { scoreRef.current.textContent = '0'; scoreRef.current.parentElement.style.opacity = '0'; }
    });

    // 1. posting drops in, two resumes fly onto the desk
    tl.to(g.P.current.position, { y: LAND.P.y, duration: 0.8 }, 0.1)
      .to(g.P.current.rotation, { z: LAND.P.r, duration: 0.8 }, 0.1)
      .to(g.A.current.position, { x: LAND.A.x, y: LAND.A.y, z: LAND.A.z, duration: 1.15 }, 0.45)
      .to(g.A.current.rotation, { z: LAND.A.r, duration: 1.15 }, 0.45)
      .to(bendA, { v: 0, duration: 1.2, ease: 'elastic.out(1, 0.6)' }, 0.45)
      .to(g.B.current.position, { x: LAND.B.x, y: LAND.B.y, z: LAND.B.z, duration: 1.15 }, 0.75)
      .to(g.B.current.rotation, { z: LAND.B.r, duration: 1.15 }, 0.75);

    // 2. scan resume A; each matching line lights up on the posting, then on the resume
    tl.to([m.scan.current, m.glow.current], { opacity: (i) => (i ? 0.22 : 0.9), duration: 0.2 }, 2.0)
      .to(g.scan.current.position, { y: -RH / 2, duration: 1.3, ease: 'none' }, 2.0)
      .to([m.scan.current, m.glow.current], { opacity: 0, duration: 0.2 }, 3.25);
    keys.forEach((k, i) => {
      const t = 2.2 + i * 0.34;
      tl.to(m.hP[i].current, { opacity: 0.45, duration: 0.25 }, t)
        .to(m.hA[i].current, { opacity: 0.45, duration: 0.25 }, t + 0.35);
    });

    // 3. the stamp comes down exactly where the mark will be, at the same angle
    tl.set(g.stamp.current, { visible: true }, 3.55)
      .to(g.stamp.current.position, { z: LAND.A.z + 0.03, duration: 0.34, ease: 'power4.in' }, 3.55)
      .set(m.decal.current, { opacity: 0.92 }, 3.89)
      .to(g.A.current.position, { z: LAND.A.z - 0.02, duration: 0.06, yoyo: true, repeat: 1 }, 3.89)
      .to(g.stamp.current.position, { z: 2.4, duration: 0.38, ease: 'power2.in' }, 4.08)
      .set(g.stamp.current, { visible: false }, 4.46);

    // 4. pick resume A up and slide it down into the folder from the top, behind the front flap
    tl.to(m.hP.map((r) => r.current), { opacity: 0, duration: 0.35 }, 4.4)
      .to(g.A.current.position, { z: 0.45, duration: 0.3, ease: 'power2.out' }, 4.55)
      .to(g.A.current.position, { x: F.x, y: entryY, duration: 0.65, ease: 'power2.inOut' }, 4.75)
      .to(g.A.current.rotation, { z: F.r, duration: 0.65, ease: 'power2.inOut' }, 4.75)
      .to(g.A.current.scale, { x: 0.97, y: 0.97, z: 0.97, duration: 0.65 }, 4.75)
      .to(g.A.current.position, { z: 0.06, duration: 0.22, ease: 'power2.in' }, 5.4)
      .to(g.A.current.position, { y: filedY, duration: 0.8, ease: 'power2.out' }, 5.62);

    // 5. resume B: its unsupported claims light up red one by one, hold, then the page rips
    reds.forEach((r, i) => tl.to(r, { opacity: 0.5, duration: 0.18 }, 6.7 + i * 0.16));
    tl.to(reds, { opacity: 0.28, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 7.45)
      .set(reds, { opacity: 0 }, 8.05)
      .set(intactB.current, { visible: false }, 8.05)
      .set([g.L.current, g.R.current], { visible: true }, 8.05)
      .to([edgeL.current.material, edgeR.current.material], { opacity: 1, duration: 0.12 }, 8.05)
      .to(g.L.current.rotation, { z: 0.09, duration: 0.5, ease: 'power2.out' }, 8.05)
      .to(g.R.current.rotation, { z: -0.09, duration: 0.5, ease: 'power2.out' }, 8.05)
      .to(g.L.current.position, { x: tear.pivot.x - 1.6, y: tear.pivot.y - 6.0, z: 0.6, duration: 1.2, ease: 'power2.in' }, 8.6)
      .to(g.L.current.rotation, { z: 0.6, duration: 1.2, ease: 'power2.in' }, 8.6)
      .to(g.R.current.position, { x: tear.pivot.x + 1.8, y: tear.pivot.y - 6.3, z: 0.7, duration: 1.25, ease: 'power2.in' }, 8.6)
      .to(g.R.current.rotation, { z: -0.7, duration: 1.25, ease: 'power2.in' }, 8.6)
      .set([g.L.current, g.R.current], { visible: false }, 9.9);

    // 6. score
    const sc = { v: 0 };
    tl.to(scoreRef.current?.parentElement || {}, { opacity: 1, duration: 0.3 }, 9.3)
      .to(sc, { v: 68, duration: 1.0, ease: 'power2.out', onUpdate: () => { if (scoreRef.current) scoreRef.current.textContent = String(Math.round(sc.v)); } }, 9.3);

    tl.eventCallback('onComplete', () => { if (scoreRef.current) { scoreRef.current.textContent = '68'; scoreRef.current.parentElement.style.opacity = '1'; } });
    if (reduced) tl.progress(1);
    if (typeof window !== 'undefined') window.__deskTl = tl;
    return () => tl.kill();
  }, []);

  return (
    <>
      <color attach="background" args={['#0d0b09']} />
      <fog attach="fog" args={['#0d0b09', 13, 28]} />
      <ambientLight intensity={0.7} />
      <spotLight position={[4.2, 1.2, 9.5]} angle={0.62} penumbra={0.85} intensity={210} color="#ffe2b8" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-bias={-0.0004} shadow-radius={6} />
      <pointLight position={[9, -4, 3]} intensity={5} color="#7fb6ff" />
      <CameraRig />

      <mesh position={[3.5, 0, 0]} receiveShadow>
        <planeGeometry args={[44, 30]} />
        <meshStandardMaterial color="#1c1611" roughness={0.92} />
      </mesh>

      <Folder />

      {/* posting */}
      <group ref={g.P}>
        <mesh castShadow receiveShadow><planeGeometry args={[PW, PH]} /><meshStandardMaterial ref={m.P} map={texP.texture} roughness={0.9} /></mesh>
        {keys.map((k, i) => <Overlay key={k} rect={texP.rects[k]} w={PW} h={PH} color="#ffd34d" matRef={m.hP[i]} />)}
        <mesh position={[0, PH / 2 - 0.07, 0.03]} castShadow><cylinderGeometry args={[0.06, 0.06, 0.05, 24]} /><meshStandardMaterial color="#c8423a" roughness={0.35} metalness={0.2} /></mesh>
      </group>

      {/* resume A: matches, stamped, filed (slides in between the folder's back and front) */}
      <BendSheet groupRef={g.A} texture={texA.texture} w={RW} h={RH} bend={bendA} matRef={m.A}>
        {keys.map((k, i) => <Overlay key={k} rect={texA.rects[k]} w={RW} h={RH} color="#ffd34d" matRef={m.hA[i]} />)}
        <group ref={g.scan} position={[0, RH / 2, 0.012]}>
          <mesh><planeGeometry args={[RW * 1.04, 0.018]} /><meshBasicMaterial ref={m.scan} color={AMBER} transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
          <mesh position={[0, 0.1, -0.001]}><planeGeometry args={[RW * 1.04, 0.2]} /><meshBasicMaterial ref={m.glow} color={AMBER} transparent opacity={0} depthWrite={false} /></mesh>
        </group>
        <mesh position={[DECAL.x, DECAL.y, 0.008]} rotation={[0, 0, DECAL.r]}><planeGeometry args={[DECAL.w, DECAL.h]} /><meshBasicMaterial ref={m.decal} map={stampTex} transparent opacity={0} depthWrite={false} /></mesh>
      </BendSheet>

      {/* resume B: unsupported claims, ripped in two */}
      <group ref={g.B}>
        <mesh ref={intactB} castShadow receiveShadow><planeGeometry args={[RW, RH]} /><meshStandardMaterial map={texB.texture} roughness={0.9} /></mesh>
        <group ref={g.L} visible={false}>
          <mesh geometry={tear.left} castShadow receiveShadow><meshStandardMaterial ref={m.L} map={texB.texture} roughness={0.9} side={THREE.DoubleSide} /></mesh>
          <Line ref={edgeL} points={tear.edge} color="#ffffff" lineWidth={1.4} transparent opacity={0} />
        </group>
        <group ref={g.R} visible={false}>
          <mesh geometry={tear.right} castShadow receiveShadow><meshStandardMaterial ref={m.R} map={texB.texture} roughness={0.9} side={THREE.DoubleSide} /></mesh>
          <Line ref={edgeR} points={tear.edge} color="#ffffff" lineWidth={1.4} transparent opacity={0} />
        </group>
        {redKeys.map((k, i) => <Overlay key={k} rect={texB.rects[k]} w={RW} h={RH} color="#ff5a5a" matRef={m.red[i]} z={0.01} />)}
      </group>

      {/* rubber stamp: the rubber face sits at the group's origin, same size and angle as the mark it leaves */}
      <group ref={g.stamp}>
        <mesh castShadow position={[0, 0, 0.065]}><boxGeometry args={[DECAL.w + 0.06, DECAL.h + 0.06, 0.1]} /><meshStandardMaterial color="#1f2a24" roughness={0.6} /></mesh>
        <mesh position={[0, 0, 0]}><boxGeometry args={[DECAL.w, DECAL.h, 0.03]} /><meshStandardMaterial color="#1e8f5c" roughness={0.7} /></mesh>
        <mesh position={[0, 0, 0.34]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.09, 0.12, 0.44, 32]} /><meshStandardMaterial color="#6b4a2e" roughness={0.5} /></mesh>
        <mesh position={[0, 0, 0.64]} castShadow><sphereGeometry args={[0.19, 32, 20]} /><meshStandardMaterial color="#7a5434" roughness={0.45} /></mesh>
      </group>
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
      <Canvas shadows={!small ? 'soft' : false} dpr={small ? [1, 1.5] : [1, 2]} frameloop={visible ? 'always' : 'never'} camera={{ fov: 38, near: 0.1, far: 60, position: [1.0, -3.9, 9.7] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
        <Scene scoreRef={scoreRef} reduced={reduced} />
      </Canvas>
    </div>
  );
}
