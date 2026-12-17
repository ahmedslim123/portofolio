"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const W = 2.6;
const H = 4.2;
const D = 0.22;
const FRONT = D / 2 + 0.01;

/** Veins relative to a leaf's slab centre (thin emissive bars). */
function Veins({ matBlue, matCyan, matGold }) {
  return (
    <group position={[0, 0, D / 2 + 0.01]}>
      {/* central spine */}
      <mesh material={matBlue}>
        <boxGeometry args={[0.05, H * 0.82, 0.04]} />
      </mesh>
      {/* branch verticals */}
      <mesh material={matCyan} position={[-0.34, 0.7, 0]}>
        <boxGeometry args={[0.04, H * 0.3, 0.04]} />
      </mesh>
      <mesh material={matGold} position={[0.34, -0.6, 0]}>
        <boxGeometry args={[0.04, H * 0.28, 0.04]} />
      </mesh>
      {/* branch horizontals */}
      <mesh material={matCyan} position={[-0.1, 0.7, 0]}>
        <boxGeometry args={[0.5, 0.04, 0.04]} />
      </mesh>
      <mesh material={matGold} position={[0.12, -0.6, 0]}>
        <boxGeometry args={[0.42, 0.04, 0.04]} />
      </mesh>
      <mesh material={matBlue} position={[-0.18, 1.45, 0]}>
        <boxGeometry args={[0.04, H * 0.18, 0.04]} />
      </mesh>
    </group>
  );
}

/** Forged metal studs running down a leaf — small spheres catch the key light.
 *  Rendered inside the slab's local frame (slab spans x ∈ [-W/4, W/4]); the
 *  inner edge (toward the seam) sits at local x = -side * W/4. */
function Studs({ side, material }) {
  const ys = [1.55, 0.9, 0.25, -0.4, -1.05, -1.7];
  const inner = -side * (W / 4 - 0.16); // column just in from the seam edge
  const outer = side * (W / 4 - 0.16); // column near the hinge edge
  const z = D / 2 + 0.006;
  return (
    <group>
      {ys.map((y, i) => (
        <mesh key={`in-${i}`} material={material} position={[inner, y, z]}>
          <sphereGeometry args={[0.05, 14, 14]} />
        </mesh>
      ))}
      {ys
        .filter((_, i) => i % 2 === 0)
        .map((y, i) => (
          <mesh key={`out-${i}`} material={material} position={[outer, y, z]}>
            <sphereGeometry args={[0.045, 14, 14]} />
          </mesh>
        ))}
    </group>
  );
}

/** A single hinged leaf: pivot at the outer edge, slab + veins span inward. */
function Leaf({ side, pivotRef, mats }) {
  return (
    <group ref={pivotRef} position={[side * (W / 2), 0, 0]}>
      <group position={[-side * (W / 4), 0, 0]}>
        <mesh material={mats.metal}>
          <boxGeometry args={[W / 2, H, D]} />
        </mesh>
        {/* recessed inner panel for depth */}
        <mesh material={mats.panel} position={[0, 0, D / 2 + 0.002]}>
          <boxGeometry args={[W / 2 - 0.22, H - 0.3, 0.03]} />
        </mesh>
        <Veins {...mats} />
        <Studs side={side} material={mats.stud} />
      </group>
    </group>
  );
}

/** One clockwork rune-ring: a thin emissive torus studded with tick glyphs.
 *  Given its own group ref so each ring can turn at its own rate and direction. */
function RuneRing({ innerRef, radius, ticks, matRing, matTick, tickLen = 0.1 }) {
  const marks = useMemo(() => {
    const a = [];
    for (let i = 0; i < ticks; i++) a.push((i / ticks) * Math.PI * 2);
    return a;
  }, [ticks]);
  return (
    <group ref={innerRef}>
      <mesh material={matRing}>
        <torusGeometry args={[radius, 0.022, 8, 96]} />
      </mesh>
      {marks.map((ang, i) => {
        const x = Math.cos(ang) * radius;
        const y = Math.sin(ang) * radius;
        const long = i % 3 === 0;
        return (
          <mesh
            key={i}
            material={matTick}
            position={[x, y, 0]}
            rotation={[0, 0, ang]}
          >
            <boxGeometry args={[long ? tickLen * 1.8 : tickLen, 0.03, 0.03]} />
          </mesh>
        );
      })}
    </group>
  );
}

/** A soft round sprite for the ember particles (built once). */
function emberTexture() {
  const s = 64;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.3, "rgba(190,230,255,0.75)");
  grd.addColorStop(1, "rgba(120,180,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * The grand clockwork door. Rune-rings spin up (fx.spin), two heavy leaves
 * unfold (fx.open), a blade of light splits the seam (fx.seam), the veins pulse
 * (fx.glow), rings of force punch outward as the lock breaks and the leaves tear
 * apart (fx.burst), embers stream from the threshold, the door shudders before it
 * gives way (fx.rumble), and light floods from the realm beyond.
 */
export default function GrandDoor({ fx }) {
  const groupRef = useRef(null);
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const haloRef = useRef(null);
  const seamRef = useRef(null);
  const pillarRef = useRef(null);
  const coreRef = useRef(null);
  const raysRef = useRef(null);

  // clockwork + burst elements
  const ringsRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);
  const ring3Ref = useRef(null);
  const sigilRef = useRef(null);
  const sigilRingRef = useRef(null);
  const shock1Ref = useRef(null);
  const shock2Ref = useRef(null);
  const flareRef = useRef(null);
  const embersRef = useRef(null);

  const mats = useMemo(() => {
    const emissive = (hex, intensity = 1.2) => {
      const m = new THREE.MeshStandardMaterial({
        color: 0x000000,
        emissive: new THREE.Color(hex),
        emissiveIntensity: intensity,
        metalness: 0,
        roughness: 1,
      });
      m.toneMapped = false; // let emissive exceed 1 so Bloom catches it
      return m;
    };
    return {
      metal: new THREE.MeshStandardMaterial({
        color: 0x0e0e12,
        metalness: 0.95,
        roughness: 0.2,
      }),
      panel: new THREE.MeshStandardMaterial({
        color: 0x0a0b14,
        metalness: 0.85,
        roughness: 0.45,
      }),
      frame: new THREE.MeshStandardMaterial({
        color: 0x16182c,
        metalness: 0.8,
        roughness: 0.4,
      }),
      stud: new THREE.MeshStandardMaterial({
        color: 0x9c7d3a,
        metalness: 1,
        roughness: 0.3,
        emissive: new THREE.Color(0xe5c16f),
        emissiveIntensity: 0.25,
      }),
      matBlue: emissive(0x1e9fff),
      matCyan: emissive(0x00f7ff),
      matGold: emissive(0xe5c16f),
      // Dedicated ring materials so the rings can be faded independently of the
      // leaf veins (which share matBlue/matCyan/matGold).
      ringCyan: emissive(0x00f7ff, 1.4),
      ringBlue: emissive(0x3fb0ff, 1.2),
      ringGold: emissive(0xe8c974, 1.1),
      tickGold: emissive(0xe8c974, 1.3),
      tickCyan: emissive(0x7af0ff, 1.3),
      sigil: emissive(0xd8f3ff, 1.6),
    };
  }, []);

  const ember = useMemo(() => {
    if (typeof document === "undefined") return null;
    const N = 150;
    const positions = new Float32Array(N * 3);
    const speeds = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.15 + Math.random() * 1.15;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = Math.sin(ang) * r * 1.3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
      speeds[i] = 0.4 + Math.random() * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const tex = emberTexture();
    const matE = new THREE.PointsMaterial({
      size: 0.14,
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xcfeaff,
      toneMapped: false,
    });
    return { geo, matE, speeds, base: positions.slice(0), N };
  }, []);

  // God-ray blades fanning out from the threshold.
  const rays = useMemo(
    () => [-0.62, -0.44, -0.28, -0.12, 0.0, 0.12, 0.28, 0.44, 0.62],
    []
  );

  useFrame((state, delta) => {
    const f = fx.current;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    if (groupRef.current) groupRef.current.visible = f.doorVisible;
    if (!f.doorVisible) return;

    const open = f.open;
    const glow = f.glow;
    const spin = f.spin || 0;
    const burst = f.burst || 0;
    const seam = f.seam || 0;

    // Pulsing emissive veins — faster + hotter as glow rises.
    const pulse = Math.sin(t * (2 + glow * 3)) * 0.5 + 0.5;
    const inten = (1.0 + pulse * 1.6) * (1 + glow * 2.2);
    mats.matBlue.emissiveIntensity = inten;
    mats.matCyan.emissiveIntensity = inten * 1.1;
    mats.matGold.emissiveIntensity = inten * 0.85;
    mats.stud.emissiveIntensity = 0.2 + glow * 0.5 + pulse * 0.1;

    // ── Clockwork rune-rings — turn ever faster as they charge, flare with the
    // glow, then dissolve the instant the leaves begin to part.
    if (ringsRef.current) {
      const fade = 1 - THREE.MathUtils.smoothstep(open, 0.0, 0.32);
      ringsRef.current.visible = fade > 0.001;
      const ringInten = (0.8 + glow * 1.4 + spin * 1.2 + pulse * 0.4) * fade;
      mats.ringCyan.emissiveIntensity = ringInten * 1.1;
      mats.ringBlue.emissiveIntensity = ringInten * 0.9;
      mats.ringGold.emissiveIntensity = ringInten * 0.8;
      mats.tickGold.emissiveIntensity = ringInten * 1.1;
      mats.tickCyan.emissiveIntensity = ringInten * 1.1;
      // as they vanish they bloom outward a touch — swallowed by the light
      const s = 1 + (1 - fade) * 0.5;
      ringsRef.current.scale.set(s, s, 1);
      const w = (0.35 + spin * 2.6) * dt;
      if (ring1Ref.current) ring1Ref.current.rotation.z += w;
      if (ring2Ref.current) ring2Ref.current.rotation.z -= w * 1.45;
      if (ring3Ref.current) ring3Ref.current.rotation.z += w * 0.7;
    }

    // ── Central sigil — a breathing emblem over the seam; flares on each burst.
    if (sigilRef.current && sigilRingRef.current) {
      const fade = 1 - THREE.MathUtils.smoothstep(open, 0.0, 0.3);
      const flare = Math.sin(Math.min(burst, 1) * Math.PI);
      mats.sigil.emissiveIntensity = (0.9 + glow * 1.2 + pulse * 0.5 + flare * 3.5) * fade;
      sigilRingRef.current.rotation.z -= (0.5 + spin * 1.5) * dt;
      const ss = (1 + pulse * 0.06 + flare * 0.5) * fade + 0.0001;
      sigilRef.current.scale.set(ss, ss, ss);
    }

    // ── Shockwaves — two expanding rings of force. burst is swept 0→1 per blast;
    // each ring grows and fades across that sweep so the pulse is self-contained.
    if (shock1Ref.current) {
      const p = Math.min(burst, 1);
      const sc = 0.3 + p * 3.6;
      shock1Ref.current.scale.set(sc, sc, 1);
      shock1Ref.current.material.opacity = Math.sin(p * Math.PI) * 0.9;
    }
    if (shock2Ref.current) {
      const p = Math.min(burst, 1);
      const sc = 0.3 + p * 5.4;
      shock2Ref.current.scale.set(sc, sc, 1);
      shock2Ref.current.material.opacity = Math.sin(p * Math.PI) * 0.5;
    }

    // ── Core flare — a hot kernel of light at the seam that punches on burst and
    // then blooms wide as the door floods open.
    if (flareRef.current) {
      const flare = Math.sin(Math.min(burst, 1) * Math.PI);
      flareRef.current.material.opacity = Math.min(
        1,
        seam * 0.1 + flare * 0.8 + open * 0.6 + glow * 0.05
      );
      const sc = 0.5 + flare * 1.6 + open * 2.4 + pulse * 0.1;
      flareRef.current.scale.set(sc, sc, 1);
    }

    // Heavy leaves unfold; they also pull back slightly as they swing (mass).
    const rumble = f.rumble || 0;
    const jitter = rumble * 0.012 * Math.sin(t * 60);
    if (leftRef.current) {
      leftRef.current.rotation.y = open * 2.05 + jitter;
      leftRef.current.position.z = -open * 0.35;
    }
    if (rightRef.current) {
      rightRef.current.rotation.y = -open * 2.05 - jitter;
      rightRef.current.position.z = -open * 0.35;
    }

    // The blade of light in the seam: brightens as it unlatches, then is
    // swallowed by the flood once the leaves part.
    if (seamRef.current) {
      const m = seamRef.current.material;
      m.opacity = Math.min(1, seam * (1 - open * 0.8));
      seamRef.current.scale.x = 1 + seam * 1.4 + Math.sin(t * 18) * 0.06 * seam;
      seamRef.current.scale.y = 1 + open * 0.05;
    }
    // A tall pillar of light standing in the seam — reads as the realm beyond
    // pressing through the crack before the leaves give way.
    if (pillarRef.current) {
      const m = pillarRef.current.material;
      m.opacity = Math.min(0.85, seam * 0.5 * (1 - open * 0.9));
      pillarRef.current.scale.x = 0.5 + seam * 2.2 + Math.sin(t * 9) * 0.1 * seam;
    }

    // The light core beyond the door — floods out as the leaves open.
    if (coreRef.current) {
      const m = coreRef.current.material;
      m.opacity = Math.min(1.0, seam * 0.18 + open * 0.95 + glow * 0.08);
      const sc = 1 + open * 0.6 + (0.04 + seam * 0.04) * pulse;
      coreRef.current.scale.set(sc, sc, 1);
    }

    // ── Embers — sparks swirling in the threshold that stream out toward us as
    // the door opens, then dissolve past the camera.
    if (embersRef.current && ember) {
      embersRef.current.rotation.z += (0.3 + spin * 1.2) * dt;
      embersRef.current.position.z = FRONT + open * 5.5;
      const arr = embersRef.current.geometry.attributes.position.array;
      for (let i = 0; i < ember.N; i++) {
        const r = 1 + open * ember.speeds[i] * 2.2; // fan outward as it opens
        arr[i * 3] = ember.base[i * 3] * r;
        arr[i * 3 + 1] = ember.base[i * 3 + 1] * r;
      }
      embersRef.current.geometry.attributes.position.needsUpdate = true;
      const appear = seam * 0.25 + Math.sin(Math.min(open, 1) * Math.PI) * 0.95;
      ember.matE.opacity = Math.min(1, appear);
      ember.matE.size = 0.12 + open * 0.14;
    }

    // Volumetric god-rays — only resolve once the threshold cracks open.
    if (raysRef.current) {
      const vis = Math.max(seam ? seam * 0.25 : 0, open);
      raysRef.current.children.forEach((ray, i) => {
        ray.material.opacity = vis * (0.26 + 0.14 * Math.sin(t * 1.5 + i)) * (0.6 + open);
        ray.scale.y = 1 + open * 1.5;
      });
      raysRef.current.rotation.z = Math.sin(t * 0.3) * 0.04;
    }

    if (haloRef.current) {
      haloRef.current.material.opacity =
        0.05 + pulse * 0.08 + glow * 0.35 + open * 0.25 + Math.sin(Math.min(burst, 1) * Math.PI) * 0.25;
    }

    // subtle parallax sway driven by pointer (settles to centre as it opens)
    const sway = 1 - open;
    groupRef.current.rotation.y = state.pointer.x * 0.18 * sway;
    groupRef.current.rotation.x = state.pointer.y * 0.08 * sway;
  });

  return (
    <group ref={groupRef}>
      {/* arch frame */}
      <mesh material={mats.frame} position={[-(W / 2 + 0.18), 0, -0.1]}>
        <boxGeometry args={[0.28, H + 0.5, 0.5]} />
      </mesh>
      <mesh material={mats.frame} position={[W / 2 + 0.18, 0, -0.1]}>
        <boxGeometry args={[0.28, H + 0.5, 0.5]} />
      </mesh>
      <mesh material={mats.frame} position={[0, H / 2 + 0.3, -0.1]}>
        <boxGeometry args={[W + 0.9, 0.32, 0.5]} />
      </mesh>

      {/* light core beyond the threshold (behind the leaves) */}
      <mesh ref={coreRef} position={[0, 0, -0.7]}>
        <planeGeometry args={[W * 1.05, H * 1.04]} />
        <meshBasicMaterial
          color={0xeaf6ff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* god-rays fanning from the doorway */}
      <group ref={raysRef} position={[0, 0, -0.55]}>
        {rays.map((x, i) => (
          <mesh key={i} position={[x, 0, 0]} rotation={[0, 0, x * 0.5]}>
            <planeGeometry args={[0.16, H * 1.5]} />
            <meshBasicMaterial
              color={0xbfe6ff}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* leaves */}
      <Leaf side={-1} pivotRef={leftRef} mats={mats} />
      <Leaf side={1} pivotRef={rightRef} mats={mats} />

      {/* clockwork rune-rings on the closed door face */}
      <group ref={ringsRef} position={[0, 0, FRONT + 0.035]}>
        <RuneRing
          innerRef={ring3Ref}
          radius={1.12}
          ticks={48}
          matRing={mats.ringBlue}
          matTick={mats.tickCyan}
          tickLen={0.12}
        />
        <RuneRing
          innerRef={ring2Ref}
          radius={0.84}
          ticks={30}
          matRing={mats.ringGold}
          matTick={mats.tickGold}
          tickLen={0.1}
        />
        <RuneRing
          innerRef={ring1Ref}
          radius={0.56}
          ticks={18}
          matRing={mats.ringCyan}
          matTick={mats.tickCyan}
          tickLen={0.09}
        />
        {/* central sigil */}
        <group ref={sigilRef}>
          <group ref={sigilRingRef}>
            <mesh material={mats.sigil}>
              <torusGeometry args={[0.3, 0.028, 8, 64]} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i / 6) * Math.PI * 2;
              return (
                <mesh
                  key={i}
                  material={mats.sigil}
                  position={[Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0]}
                  rotation={[0, 0, a + Math.PI / 2]}
                >
                  <boxGeometry args={[0.03, 0.16, 0.03]} />
                </mesh>
              );
            })}
          </group>
          <mesh>
            <circleGeometry args={[0.16, 40]} />
            <meshBasicMaterial
              color={0xdef5ff}
              transparent
              opacity={0.85}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* expanding shockwaves */}
      <mesh ref={shock1Ref} position={[0, 0, FRONT + 0.06]}>
        <ringGeometry args={[0.82, 1.0, 72]} />
        <meshBasicMaterial
          color={0xbfe9ff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={shock2Ref} position={[0, 0, FRONT + 0.05]}>
        <ringGeometry args={[0.9, 0.98, 72]} />
        <meshBasicMaterial
          color={0xe5c16f}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* hot core flare at the seam */}
      <mesh ref={flareRef} position={[0, 0, FRONT + 0.04]}>
        <circleGeometry args={[0.5, 48]} />
        <meshBasicMaterial
          color={0xffffff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* embers swirling in the threshold */}
      {ember && (
        <points
          ref={embersRef}
          geometry={ember.geo}
          material={ember.matE}
          position={[0, 0, FRONT]}
        />
      )}

      {/* a tall pillar of light standing in the seam */}
      <mesh ref={pillarRef} position={[0, 0, FRONT + 0.015]}>
        <planeGeometry args={[0.22, H * 1.08]} />
        <meshBasicMaterial
          color={0xdff2ff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* the blade of light splitting the central seam */}
      <mesh ref={seamRef} position={[0, 0, FRONT + 0.02]}>
        <planeGeometry args={[0.08, H * 0.92]} />
        <meshBasicMaterial
          color={0xffffff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* halo glow behind the door */}
      <mesh ref={haloRef} position={[0, 0, -0.6]}>
        <planeGeometry args={[W * 2.4, H * 1.6]} />
        <meshBasicMaterial
          color={0x1e9fff}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
