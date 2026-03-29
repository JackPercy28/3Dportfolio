import React, { Suspense, useRef, useLayoutEffect, useState, useCallback, useEffect, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  useGLTF, Environment, ScrollControls, OrbitControls, Html,
  Scroll, useScroll, Resize, ContactShadows, PresentationControls,
  Stars, MeshReflectorMaterial
} from '@react-three/drei';
import { motion, useTransform, useSpring, useMotionValue } from 'framer-motion';
import * as THREE from 'three';
import './Hero.css';

const PAGES = 4;

// ─── MANUAL SCROLL TUNING DICTIONARY ─────────────────────────────────────────
const SCROLL_TARGETS = {
  0: 0.0,   // Hero 
  1: 1.35,   // Specs 
  2: 2.63,   // Projects 
  3: 4.0    // Tech Stack
};

// ─── SCROLL-DRIVEN ANIMATION HOOK ───────────────────────────────────────────
function usePageProgress(pageIndex) {
  const scroll = useScroll();
  const initialLocal = Math.max(-1, Math.min(1, scroll.offset * (PAGES - 1) - pageIndex));
  const raw = useMotionValue(initialLocal);
  useFrame(() => {
    raw.set(Math.max(-1, Math.min(1, scroll.offset * (PAGES - 1) - pageIndex)));
  });
  return useSpring(raw, { stiffness: 800, damping: 35, mass: 0.2 });
}

function useSlideStyle(progress, slideFrom = 'up', distance = 60) {
  const axis = slideFrom === 'left' || slideFrom === 'right' ? 'x' : 'y';
  const sign = slideFrom === 'right' || slideFrom === 'down' ? 1 : -1;
  const translate = useTransform(progress, [-1, 0, 1], [sign * distance, 0, -sign * distance]);
  const opacity   = useTransform(progress, [-0.25, -0.05, 0, 0.05, 0.25], [0, 1, 1, 1, 0]);
  const blurVal   = useTransform(progress, [-0.25, -0.05, 0, 0.05, 0.25], [12, 0, 0, 0, 12]);
  const squeeze   = useTransform(progress, [-0.3, -0.02, 0, 0.02, 0.3], [0.7, 1, 1, 1, 0.7]);
  const filter    = useTransform(blurVal, b => `blur(${b}px)`);
  return axis === 'x' 
    ? { x: translate, scaleX: squeeze, opacity, filter } 
    : { y: translate, scaleY: squeeze, opacity, filter };
}

function Slide({ children, progress, from = 'up', distance = 60, className, style }) {
  const s = useSlideStyle(progress, from, distance);
  return <motion.div className={className} style={{ ...style, ...s, transformOrigin: 'center' }}>{children}</motion.div>;
}

// ─── 3D TILT GLASS CARD ──────────────────────────────────────────────────────
function TiltCard({ children, className, style, intensity = 10 }) {
  const cardRef  = useRef(null);
  const rotX     = useMotionValue(0);
  const rotY     = useMotionValue(0);
  const glowX    = useMotionValue(50);
  const glowY    = useMotionValue(50);
  const springX  = useSpring(rotX, { stiffness: 300, damping: 28 });
  const springY  = useSpring(rotY, { stiffness: 300, damping: 28 });

  const onMove = (e) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width  - 0.5;
    const ny = (e.clientY - rect.top)  / rect.height - 0.5;
    rotX.set(-ny * intensity); rotY.set(nx * intensity);
    glowX.set((nx + 0.5) * 100); glowY.set((ny + 0.5) * 100);
  };
  const onLeave = () => { rotX.set(0); rotY.set(0); glowX.set(50); glowY.set(50); };
  const transform = useTransform([springX, springY], ([rx, ry]) =>
    `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg)`
  );
  const glint = useTransform([glowX, glowY], ([gx, gy]) =>
    `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0) 60%)`
  );

  return (
    <motion.div ref={cardRef} className={`tilt-card ${className || ''}`}
      style={{ ...style, transform, transformStyle: 'preserve-3d' }}
      onMouseMove={onMove} onMouseLeave={onLeave}>
      <motion.div className="tilt-card__glint" style={{ background: glint }} />
      <div style={{ position: 'relative', zIndex: 2, height: '100%' }}>{children}</div>
    </motion.div>
  );
}

// ─── FLIP PROJECT CARD ────────────────────────────────────────────────────────
function FlipCard({ icon, name, type, desc, index }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="flip-card" onMouseEnter={() => setFlipped(true)} onMouseLeave={() => setFlipped(false)}>
      <motion.div className="flip-card__inner" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} style={{ transformStyle: 'preserve-3d' }}>
        <div className="flip-card__face flip-card__front">
          <TiltCard className="flip-card__glass" intensity={8}>
            <div className="flip-card__front-inner">
              <span className="flip-card__index">{String(index + 1).padStart(2, '0')}</span>
              <span className="flip-card__icon">{icon}</span>
              <div><span className="flip-card__type-label">Project</span><h3 className="flip-card__name">{name}</h3></div>
              <span className="flip-card__hint">Hover to explore →</span>
            </div>
          </TiltCard>
        </div>
        <div className="flip-card__face flip-card__back">
          <div className="flip-card__glass flip-card__glass--back">
            <div className="flip-card__glint-back" />
            <div className="flip-card__back-inner">
              <div className="flip-card__back-top">
                <div><span className="flip-card__type-label">Type</span><span className="flip-card__type-value">{type}</span></div>
                <span className="flip-card__icon flip-card__icon--sm">{icon}</span>
              </div>
              <h3 className="flip-card__name flip-card__name--back">{name}</h3>
              <p className="flip-card__desc">{desc}</p>
              <button className="flip-card__cta"><span>Explore Project</span><svg width="12" height="10" viewBox="0 0 12 10" fill="none"><path d="M5.45 0.39H7.02L10.3 4L7.02 7.61H5.45L8.4 4.58H0.7V3.43H8.42L5.45 0.39Z" fill="currentColor"/></svg></button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

const PROJECTS = [
  { icon: '🚗', name: 'Perodua Showcase', type: 'Unity 3D', desc: 'An interactive 3D showroom and experiential app developed for Perodua.' },
  { icon: '📸', name: 'AI Photobooth',    type: 'ComfyUI / Python', desc: 'A smart event photobooth generating stylized, AI-enhanced portraits in real-time.' },
  { icon: '🧹', name: 'Vacuum Rush',      type: 'Unity Game', desc: 'A quirky, physics-based cleaning mini-game with engaging movement mechanics.' },
  { icon: '🦅', name: 'Pressure Flap',    type: 'Unity + Arduino', desc: 'A Flappy Bird-style arcade game where you navigate obstacles using a real-world pressure plate.' },
  { icon: '🚀', name: 'Aero Dodge',       type: 'Unreal + Arduino', desc: 'A 3D flying game where you dodge obstacles in all directions using a custom accelerometer controller.' },
  { icon: '☕', name: 'Barista Sim',      type: '3D Simulation', desc: 'A hands-on virtual reality training simulation for aspiring baristas.' },
];

// ─── NAV ITEMS (Manual Target & Position Mapping) ───────────────────────────
const NAV_ITEMS = [
  { label: 'HOME',       target: 0, pos: [ 0.0,  2.2,  0.0] },
  { label: 'ABOUT',      target: 0, pos: [ 1.9,  1.0,  0.5] },
  { label: 'SPECS',      target: 1, pos: [-1.9,  1.0,  0.5] },
  { label: '3D WEBGL',   target: 1, pos: [ 0.0,  1.0, -1.9] },
  { label: 'PORTFOLIO',  target: 2, pos: [ 1.2, -0.5,  1.6] },
  { label: 'PROJECTS',   target: 2, pos: [-1.2, -0.5,  1.6] },
  { label: 'GAME DEV',   target: 2, pos: [ 1.9, -1.0, -0.8] },
  { label: 'TECH STACK', target: 3, pos: [-1.9, -1.0, -0.8] },
  { label: 'CONTACT',    target: 3, pos: [ 0.0, -2.2,  0.0] },
  { label: 'UI / UX',    target: 1, pos: [ 0.8,  1.6, -1.2] },
  { label: 'RESUME',     target: 0, pos: [-0.8,  1.6, -1.2] },
  { label: 'LOGIC',      target: 3, pos: [ 0.0, -1.5,  1.6] }
];

// ─── 3D POLYHEDRON WORD CLOUD (Manual Spiderweb) ────────────────────────────
function PolyhedronNav({ scrollToPage }) {
  const polyRef = useRef();

  useFrame(() => {
    if (polyRef.current) {
      polyRef.current.rotation.y -= 0.0015;
      polyRef.current.rotation.x -= 0.0005;
    }
  });

  const linesGeometry = useMemo(() => {
    const linePositions = [];
    for (let i = 0; i < NAV_ITEMS.length; i++) {
      for (let j = i + 1; j < NAV_ITEMS.length; j++) {
        linePositions.push(...NAV_ITEMS[i].pos);
        linePositions.push(...NAV_ITEMS[j].pos);
      }
    }
    const linesGeom = new THREE.BufferGeometry();
    linesGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    return linesGeom;
  }, []);

  return (
    <>
      <ambientLight intensity={1.5} />
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        mouseButtons={{ LEFT: null, MIDDLE: null, RIGHT: THREE.MOUSE.ROTATE }}
      />
      
      <group ref={polyRef}>
        <lineSegments geometry={linesGeometry}>
          <lineBasicMaterial color="#211D1D" transparent opacity={0.06} />
        </lineSegments>

        {NAV_ITEMS.map((item, i) => (
          <Html key={i} position={item.pos} center zIndexRange={[100, 0]}>
            <button
              className="poly-node"
              onClick={(e) => {
                e.stopPropagation();
                scrollToPage(item.target);
              }}
            >
              <span className="dot" />
              <span className="lbl">{item.label}</span>
            </button>
          </Html>
        ))}
      </group>
    </>
  );
}

// ─── SCENE ENVIRONMENT (Multi-Layer Parallax Dust) ──────────────────────────
function SpaceBackground({ starsRef }) {
  const layer1 = useRef();
  const layer2 = useRef();
  const layer3 = useRef();
  const scroll = useScroll();

  useFrame(() => {
    const s = scroll.offset;
    if (layer1.current) {
      layer1.current.position.y = s * 10;
      layer1.current.rotation.y = s * Math.PI * 0.05;
    }
    if (layer2.current) {
      layer2.current.position.y = s * 25;
      layer2.current.rotation.y = s * Math.PI * 0.1;
    }
    if (layer3.current) {
      layer3.current.position.y = s * 50;
      layer3.current.rotation.y = s * Math.PI * 0.2;
    }
  });

  return (
    <group ref={starsRef}>
      <group ref={layer1}><Stars radius={100} depth={50} count={4000} factor={2} saturation={0} fade speed={1} color="#ffffff" /></group>
      <group ref={layer2}><Stars radius={75} depth={50} count={2000} factor={4} saturation={0} fade speed={1.5} color="#ffffff" /></group>
      <group ref={layer3}><Stars radius={50} depth={20} count={1000} factor={6} saturation={0} fade speed={2} color="#ffffff" /></group>
    </group>
  );
}

// ─── ELEVATOR PLATFORM (10x10 Circle) ─────────────────────────────────────────
function ShowroomPlatform({ starsRef }) {
  const platformRef = useRef();
  const scroll = useScroll();

  useFrame(() => {
    if (!platformRef.current) return;
    const s = scroll.offset;
    
    if (s <= 2/3) {
      platformRef.current.visible = false;
      platformRef.current.position.y = -30; 
    } else {
      platformRef.current.visible = true;
      const p = (s - 2/3) * 3;
      const easeOut = 1 - Math.pow(1 - p, 4); 
      platformRef.current.position.y = THREE.MathUtils.lerp(-30, -0.75, easeOut);
    }
  });

  return (
    <group ref={platformRef} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5, 128]} />
        <MeshReflectorMaterial
          blur={[300, 100]}
          resolution={1024}
          mixBlur={1}
          mixStrength={100}
          roughness={0.1}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#DAD9D3"
          metalness={0.9}
          ignoreObjects={[starsRef]} 
        />
      </mesh>
    </group>
  );
}

// ─── 3D MODEL ────────────────────────────────────────────────────────────────
function MiataModel({ currentPage }) {
  const { scene } = useGLTF('/Miata.glb');
  const modelRef  = useRef();
  const autoRotateRef = useRef();
  const scroll    = useScroll();

  useLayoutEffect(() => {
    scene.traverse(child => {
      child.frustumCulled = false;
      if (child.isMesh) {
        if (child.geometry) {
          child.geometry.computeBoundingSphere();
          child.geometry.boundingSphere.radius = 100000;
        }
        if (child.material) {
          child.material.side = THREE.DoubleSide;
          child.material.depthWrite = true;
        }
      }
    });
  }, [scene]);

  useFrame((state, delta) => {
    if (!modelRef.current) return;
    const s = scroll.offset;

    state.scene.background = new THREE.Color('#DAD9D3');

    if (currentPage === 3 && autoRotateRef.current) {
      autoRotateRef.current.rotation.y -= delta * 0.3; 
    } else if (autoRotateRef.current) {
      autoRotateRef.current.rotation.y = THREE.MathUtils.lerp(autoRotateRef.current.rotation.y, 0, 0.1); 
    }

    if (s <= 1/3) {
      const p = s * 3;
      modelRef.current.position.x = THREE.MathUtils.lerp(2.5, 0, p);
      modelRef.current.rotation.y = THREE.MathUtils.lerp(-0.7, -Math.PI / 2, p);
      modelRef.current.rotation.x = 0;
      modelRef.current.position.y = -0.5;
      modelRef.current.scale.setScalar(THREE.MathUtils.lerp(1.2, 1, p));
    } 
    else if (s <= 2/3) {
      const p = (s - 1/3) * 3;
      const easeIn = p * p; 
      modelRef.current.position.x = THREE.MathUtils.lerp(0, -15, easeIn); 
      modelRef.current.rotation.y = -Math.PI / 2;
      modelRef.current.rotation.x = THREE.MathUtils.lerp(0, 0.2, p);
      modelRef.current.position.y = -0.5;
      modelRef.current.scale.setScalar(1);
    } 
    else {
      const p = (s - 2/3) * 3;
      modelRef.current.position.x = 0.3;
      const easeOut = 1 - Math.pow(1 - p, 4);
      modelRef.current.position.y = THREE.MathUtils.lerp(-10, -0.7, easeOut);
      modelRef.current.rotation.x = 0.05;
      modelRef.current.rotation.y = -Math.PI / 2;
      modelRef.current.scale.setScalar(1);
    }
  });

  return (
    <group ref={modelRef} frustumCulled={false}>
      <PresentationControls
        enabled={currentPage === 3}
        global={currentPage === 3}
        cursor={true}
        speed={1.5}
        polar={[-0.1, 0.2]}
        azimuth={[-Math.PI / 2, Math.PI / 2]}
      >
        <group ref={autoRotateRef} frustumCulled={false}>
          <Resize center scale={5} position={[0, 0, 0]} frustumCulled={false}>
            <primitive object={scene} frustumCulled={false} />
          </Resize>
        </group>
      </PresentationControls>
    </group>
  );
}

// ─── UI COMPONENTS ───────────────────────────────────────────────────────────
const SocialIcons = [
  <svg key="ig" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>,
  <svg key="fb" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>,
  <svg key="x"  width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>,
];
function SocialRail({ progress }) {
  return (
    <div className="social-rail">
      {SocialIcons.map((icon, i) => (
        <Slide key={i} progress={progress} from="right" distance={28}><button className="social-btn" aria-label="social">{icon}</button></Slide>
      ))}
    </div>
  );
}

function PageDots({ currentPage, onGoto }) {
  const labels = ['Hero', 'Specs', 'Projects', 'Tech Stack'];
  return (
    <div className="page-dots">
      {[0,1,2,3].map(i => (
        <button key={i} className={`page-dot${currentPage === i ? ' page-dot--active' : ''}`} onClick={() => onGoto(i)} title={labels[i]} aria-label={labels[i]} />
      ))}
    </div>
  );
}

// ─── GLOBAL INACTIVITY SCROLL HINT ───────────────────────────────────────────
function GlobalScrollHint() {
  const [isIdle, setIsIdle] = useState(false);

  useEffect(() => {
    let timeout;
    const resetIdle = () => {
      setIsIdle(false);
      clearTimeout(timeout);
      timeout = setTimeout(() => setIsIdle(true), 2000);
    };

    timeout = setTimeout(() => setIsIdle(true), 2000);

    window.addEventListener('mousemove', resetIdle);
    window.addEventListener('wheel', resetIdle);
    window.addEventListener('touchstart', resetIdle);
    window.addEventListener('keydown', resetIdle);

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('mousemove', resetIdle);
      window.removeEventListener('wheel', resetIdle);
      window.removeEventListener('touchstart', resetIdle);
      window.removeEventListener('keydown', resetIdle);
    };
  }, []);

  return (
    <motion.div
      className="scroll-hint"
      initial={{ opacity: 0, y: 10, x: '-50%' }}
      animate={{ opacity: isIdle ? 1 : 0, y: isIdle ? 0 : 10, x: '-50%' }}
      transition={{ duration: 0.5 }}
      style={{ position: 'fixed', bottom: '2.5rem', left: '50%', zIndex: 500 }}
    >
      <div className="scroll-mouse"><div className="scroll-dot" /></div>
      <span>Scroll to explore more</span>
    </motion.div>
  );
}

// ─── HTML CONTENT ────────────────────────────────────────────────────────────
function HtmlContent({ onPageChange, scrollToPage, setScrollEl }) {
  const scroll = useScroll();
  useEffect(() => { if (scroll.el) setScrollEl(scroll.el); }, [scroll.el, setScrollEl]);

  const p0 = usePageProgress(0);
  const p1 = usePageProgress(1);
  const p2 = usePageProgress(2);
  const p3 = usePageProgress(3);

  const lastPage = useRef(-1);
  useFrame(() => {
    const page = Math.round(scroll.offset * (PAGES - 1));
    if (page !== lastPage.current) { lastPage.current = page; onPageChange(page); }
  });

  return (
    <Scroll html style={{ width: '100%' }}>
      <div className="scroll-pages">

        {/* ══ PAGE 1 — HERO ══ */}
        <div className="s-page">
          <div className="page-inner">
            <Slide progress={p0} from="up" distance={20} className="p1-counter">[1/4]</Slide>
            <div className="p1-headline-stack">
              {['BUILDING','DIGITAL','. EXPERIENCES','THAT STICK'].map((line,i) => (
                <Slide key={line} progress={p0} from="left" distance={60+i*15} className="p1-headline-line">{line}</Slide>
              ))}
            </div>
            <Slide progress={p0} from="up" distance={30} className="p1-cta-row">
              <motion.button onClick={() => scrollToPage(2)} className="btn-orange" whileHover={{ scale:1.04 }} whileTap={{ scale:0.97 }}>Explore Projects</motion.button>
              <motion.a href="#contact" className="btn-ghost" whileHover={{ scale:1.04 }} whileTap={{ scale:0.97 }}>Contact Me</motion.a>
            </Slide>
            <Slide progress={p0} from="right" distance={60} className="p1-stat-block">
              <div className="p1-stat-arrow">↑</div>
              <div className="p1-stat-headline"><span className="p1-stat-number">132%</span><span className="p1-stat-word">GROWTH</span></div>
              <p className="p1-stat-desc">Clients see measurable brand growth through strategic visuals and digital thinking.</p>
            </Slide>
            <div className="p1-wordmark" aria-hidden="true"><span>ATG</span><span>DEV</span></div>
            <SocialRail progress={p0} />
          </div>
        </div>

        {/* ══ PAGE 2 — SPECS ══ */}
        <div className="s-page">
          <div className="page-inner">
            <div className="p2-wordmark" aria-hidden="true">SPECS</div>
            <Slide progress={p1} from="left" distance={80} className="p2-spec-col">
              <span className="pr-label">Architecture</span>
              <h2 className="p2-spec-value">WebGL</h2>
              <p className="p2-spec-desc">Hardware-accelerated rendering via Three.js and React Three Fiber, with custom GLSL shaders.</p>
              <div className="p2-tags">{['R3F','Drei','GLSL','Three.js'].map(t=><span key={t} className="p2-tag">{t}</span>)}</div>
            </Slide>
            <Slide progress={p1} from="right" distance={80} className="p2-spec-col p2-spec-col--right">
              <span className="pr-label">Performance</span>
              <h2 className="p2-spec-value">60 FPS</h2>
              <p className="p2-spec-desc">Optimised across all devices with frustum culling, LOD tuning, and compressed textures.</p>
              <div className="p2-tags p2-tags--right">{['Optimised','Mobile-ready','Compressed'].map(t=><span key={t} className="p2-tag">{t}</span>)}</div>
            </Slide>
            <Slide progress={p1} from="up" distance={40} className="p2-stat-strip">
              {[['3+','Years XP'],['12','Projects'],['∞','Iterations']].map(([n,l]) => (
                <div key={l} className="p2-strip-item"><span className="p2-strip-number">{n}</span><span className="p2-strip-label">{l}</span></div>
              ))}
            </Slide>
            <SocialRail progress={p1} />
          </div>
        </div>

        {/* ══ PAGE 3 — PORTFOLIO GRID ══ */}
        <div className="s-page p3-page">
          <div className="p3-wordmark" aria-hidden="true">PROJECTS</div>
          <div className="p3-layout">
            <Slide progress={p2} from="up" distance={30} className="p3-header">
              <div className="p3-header-left">
                <span className="p3-eyebrow">Portfolio</span>
                <h2 className="p3-title">Explore my latest projects</h2>
              </div>
              <p className="p3-subtitle">A collection of interactive 3D experiences, games, and technical setups. <span className="p3-count">[{PROJECTS.length}]</span></p>
            </Slide>
            <div className="p3-grid">
              {PROJECTS.map((proj, i) => (
                <Slide
                  key={proj.name}
                  progress={p2}
                  from="up"
                  distance={40 + (i % 6) * 15}
                  style={{ animationDelay: `${i * 0.04}s` }}
                >
                  <FlipCard {...proj} index={i} />
                </Slide>
              ))}
            </div>
          </div>
        </div>

        {/* ══ PAGE 4 — TECH STACK ══ */}
        <div className="s-page p4-page">
          <div className="p4-layout">
            <Slide progress={p3} from="left" distance={40} className="p4-brand-block">
              <h1 className="p4-brand-name">ANG TIONG GEE <span className="p4-info-icon">ⓘ</span></h1>
              <p className="p4-brand-sub">Unity Developer · 2026</p>
            </Slide>
            <div className="p4-mid-row">
              <Slide progress={p3} from="left" distance={60} className="p4-sidebar">
                {[{label:'Performance',active:false},{label:'Design',active:true},{label:'Physics',active:false},{label:'WebGL',active:false},{label:'UI / UX',active:false}].map(({label,active}) => (
                  <button key={label} className={`p4-side-btn${active?' p4-side-btn--active':''}`}>{label}</button>
                ))}
              </Slide>
            </div>
            <Slide progress={p3} from="down" distance={50} className="p4-bottom">
              <div className="p4-bottom-header">
                <div className="p4-highlights-title">Feature Highlights <span className="p4-info-icon">ⓘ</span></div>
                <div className="p4-colors-row">
                  <span className="p4-colors-label">Colors</span>
                  {['#00f0ff','#cc2200','#1155cc','#c8903a','#211D1D'].map(c=><div key={c} className="p4-color-dot" style={{background:c}} />)}
                </div>
              </div>
              <div className="p4-cards-grid">
                <TiltCard className="p4-card p4-card--photo">
                  <div className="p4-card-photo-bg" />
                  <div className="p4-card-overlay">
                    <div className="p4-card-icon">👤</div>
                    <span className="p4-card-sub">Passenger</span><span className="p4-card-label">capacity</span><span className="p4-card-big">2</span>
                  </div>
                </TiltCard>
                <TiltCard className="p4-card">
                  <div className="p4-card-icon">⚙️</div>
                  <span className="p4-card-sub">Handcrafted</span><span className="p4-card-label">Engine</span><span className="p4-card-text">2.0L Skyactiv</span>
                </TiltCard>
                <TiltCard className="p4-card">
                  <div className="p4-card-icon">✦</div>
                  <span className="p4-card-label">Power</span>
                  <div className="p4-card-num-row"><span className="p4-card-big">181</span><span className="p4-card-unit">hp</span></div>
                  <span className="p4-card-sub">@ 7,000 rpm</span>
                </TiltCard>
                <TiltCard className="p4-card p4-card--dark">
                  <div className="p4-card-icon">🔧</div>
                  <span className="p4-card-label" style={{color:'rgba(255,255,255,0.6)'}}>Automatic transmission</span>
                  <div className="p4-trans-box"><span className="p4-trans-brand">MX-5</span><span className="p4-trans-detail">6-Speed Manual</span></div>
                </TiltCard>
                <TiltCard className="p4-card">
                  <div className="p4-card-icon">⏱</div>
                  <span className="p4-card-label">0–100 km/h</span>
                  <div className="p4-card-num-row"><span className="p4-card-big">6.5</span><span className="p4-card-unit">sec</span></div>
                </TiltCard>
              </div>
            </Slide>
          </div>
        </div>
      </div>
    </Scroll>
  );
}

// ─── MAIN ────────────────────────────────────────────────────────────────────
export default function Hero() {
  const [currentPage, setCurrentPage] = useState(0);
  const [scrollEl, setScrollEl] = useState(null);
  
  const starsRef = useRef(null); 
  const canvasWrapRef = useRef(null);

  const scrollToPage = useCallback((page) => {
    if (!scrollEl) return;
    
    const targetPage = Math.max(0, Math.min(PAGES - 1, page));
    const multiplier = SCROLL_TARGETS[targetPage] !== undefined ? SCROLL_TARGETS[targetPage] : targetPage; 

    scrollEl.scrollTo({ 
      top: multiplier * scrollEl.clientHeight, 
      behavior: 'smooth' 
    });
  }, [scrollEl]);

  return (
    <div className="hero-container" ref={canvasWrapRef}>
      <nav className="pr-nav">
        <div className="pr-nav__logo"><div className="pr-logo-mark"><span /><span /><span /><span /></div>ATG</div>
        <div className="pr-nav__links">
          <button onClick={() => scrollToPage(0)} className="pr-nav__link">Home</button>
          <button onClick={() => scrollToPage(1)} className="pr-nav__link">Specs</button>
          <button onClick={() => scrollToPage(2)} className="pr-nav__link">Projects</button>
          <button onClick={() => scrollToPage(3)} className="pr-nav__link">Tech Stack</button>
        </div>
        <a href="https://angtionggee.framer.website/" target="_blank" rel="noreferrer" className="pr-nav__cta">Resume ↗</a>
      </nav>

      {/* ── 3D POLYGON OVERLAY (Static in Top Right) ── */}
      <div 
        className="globe-3d-wrapper"
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas camera={{ position: [0, 0, 6], fov: 45 }}>
          <PolyhedronNav scrollToPage={scrollToPage} />
        </Canvas>
        <div className="globe-drag-hint">Right-click & drag to rotate</div>
      </div>

      <PageDots currentPage={currentPage} onGoto={scrollToPage} />
      
      {/* ── GLOBAL INACTIVITY HINT ── */}
      <GlobalScrollHint />

      <Canvas style={{ position:'fixed', top:0, left:0, width:'100%', height:'100vh', zIndex:1 }} camera={{ position:[0,2,8], fov:40, near:0.01, far:10000 }} gl={{ logarithmicDepthBuffer:true, antialias:true }}>
        <Environment preset="city" />
        <ambientLight intensity={1.1} />
        <spotLight position={[10,15,10]} angle={0.3} penumbra={1} intensity={2.5} />
        
        <ScrollControls pages={PAGES} damping={0.08}>
          
          <SpaceBackground starsRef={starsRef} />
          
          <Suspense fallback={null}>
            <ShowroomPlatform starsRef={starsRef} />
            <MiataModel currentPage={currentPage} />
            <ContactShadows position={[0,-1,0]} opacity={0.3} scale={50} blur={2} far={10} />
          </Suspense>
          <HtmlContent onPageChange={setCurrentPage} scrollToPage={scrollToPage} setScrollEl={setScrollEl} />
        </ScrollControls>
      </Canvas>
    </div>
  );
}