"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import Lenis from "lenis";

import Atmosphere from "@/components/Atmosphere";
import Cursor from "@/components/Cursor";
import IntroOverlay from "@/components/IntroOverlay";
import Navbar from "@/components/Navbar";
import DotNav from "@/components/DotNav";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Timeline from "@/components/Timeline";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import { LanguageProvider } from "@/components/LanguageProvider";
import { useReducedMotion, useIsTouch } from "@/hooks/useReducedMotion";

// three + @react-three/* + postprocessing is 1.35 MB of JavaScript — bigger
// than everything else on the site combined. Imported statically it sat in the
// first-paint bundle, so the browser had to download and parse all of it before
// it could draw a single word of the intro. Split out, the overlay paints
// immediately and the WebGL door streams in behind it (`ssr: false` because the
// canvas is client-only anyway, and the whole site is a static export).
const Background = dynamic(() => import("@/components/three/Background"), {
  ssr: false,
});

/**
 * Chamber — the experience orchestrator.
 *  • Owns the shared `fx` ref read by the WebGL scene every frame.
 *  • Plays the grand-door intro (GSAP), then reveals the portfolio.
 *  • Sets up Lenis smooth scrolling once entered.
 */
export default function Chamber() {
  const [entered, setEntered] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const reduced = useReducedMotion();
  const isTouch = useIsTouch();

  // Shared animation state — mutated by GSAP, read by <Background/> useFrame.
  const fx = useRef({
    mode: "door", // 'door' | 'ambient'
    glow: 0, // vein emissive multiplier
    warp: 0, // particle warp amount (0..1)
    open: 0, // door unfold progress (0..1)
    seam: 0, // light leaking through the central crack (0..1.6)
    shake: 0, // handheld camera shake amount (0..1)
    rumble: 0, // pre-open door vibration (0..1)
    camZ: 8,
    camFov: 60,
    doorVisible: true,
  });

  const [manualMode, setManualMode] = useState(false);
  const titleRef = useRef(null);
  const hintRef = useRef(null);
  const flashRef = useRef(null);
  const lenisRef = useRef(null);
  const enteredRef = useRef(false);
  const introStartedRef = useRef(false);
  // The door timeline, reachable from enter() so it can be stopped. It is not
  // enough to let it play out: see the comment in enter() — a timeline that is
  // still holding fx.warp when the portfolio is already on screen is the bug
  // that made the backdrop explode after a tab switch.
  const introTlRef = useRef(null);

  // Smooth-scroll helper handed to nav components.
  const scrollTo = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return;
    if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: 0 });
    else el.scrollIntoView({ behavior: "smooth" });
  };

  const enter = () => {
    if (enteredRef.current) return;
    enteredRef.current = true;

    // THE INTRO IS OVER, HOWEVER WE GOT HERE — so nothing is allowed to keep
    // animating the door's scene values afterwards.
    //
    // This is the fix for the reported "leave the site, come back, the
    // background goes white and swarms" bug, and the race is worth spelling
    // out because nothing about it is visible from either half alone:
    //
    //   • GSAP is driven by requestAnimationFrame, and rAF stops in a hidden
    //     tab. GSAP's lagSmoothing then treats the whole absence as one 33 ms
    //     hiccup, so the door timeline does NOT fast-forward — it FREEZES and
    //     later resumes exactly where it was.
    //   • setTimeout does not freeze. The 9 s safety net below kept counting
    //     and fired while the tab was away.
    //
    // So the visitor came back to a portfolio that the safety net had already
    // revealed, with the door timeline still queued to run
    // `.to(fx.current, { warp: 1 })`. It did — over the top of the hero. And
    // because enteredRef was already set, the timeline's own `.add(enter)`
    // was a no-op, so the tween that eases warp back to 0 never ran again:
    // fx.warp stayed pinned at 1 for the rest of the visit.
    //
    // ParticleField reads that value every frame as
    // `uSize = 4.5 + warp * 22` and `uMaxSize = 22 + warp * 44` — 26.5 and 66
    // against the resting 4.5 and 22 — while streaming every star toward the
    // camera at 95 units/s. That is precisely the recording: enormous, dense,
    // over-bright stars tearing across the hero.
    //
    // Killing the timeline here makes enter() the single authority over
    // fx.current. `overwrite: true` on the settle below is the same guarantee
    // for any stray tween: one writer, always.
    introTlRef.current?.kill();
    introTlRef.current = null;
    gsap.killTweensOf(fx.current);

    fx.current.mode = "ambient";
    // Retire the door instantly — it happens under the full whiteout, so the
    // 3D door can never bleed through behind the portfolio as it paints in.
    fx.current.doorVisible = false;
    setEntered(true);
    document.body.style.overflow = "";

    // Put the whole backdrop into its final RESTING state instantly, while the
    // whiteout below is fully opaque, so the dissolve reveals a scene that is
    // already finished and still — nothing slides, zooms or rushes into place as
    // the light lifts. That motion-during-the-reveal was the "something shows in
    // the wrong place / bad for the eyes" at the end of the intro, and it had two
    // sources, both killed here:
    //   • The WARP tunnel + handheld SHAKE — ParticleField blows its stars up to
    //     ~6x and streams them at the lens, and the camera trembles. Snapped to 0.
    //   • The CAMERA itself flew THROUGH the door to z=-1.8 / fov 100; in ambient
    //     mode the rig eases it the whole way back to z=8 / fov 60 over ~2s, so
    //     the entire starfield was visibly zooming back out as the white faded.
    //     `snapCam` tells the rig (Background.jsx) to jump straight to the resting
    //     pose on its next frame — under the cover, invisibly.
    fx.current.warp = 0;
    fx.current.shake = 0;
    fx.current.camZ = 8;
    fx.current.camFov = 60;
    fx.current.snapCam = true;
    gsap.to(fx.current, {
      glow: 0.5,
      seam: 0,
      duration: 0.5,
      ease: "power2.out",
      overwrite: true,
    });

    // The whiteout is dissolved HERE rather than by the timeline, because the
    // timeline no longer survives this function. Whoever called enter() — the
    // timeline, the 9 s safety net, the manual button — the flash always ends
    // up transparent, so the screen can never be left white.
    // Dissolve the whiteout WITHOUT ever washing the hero through muddy grey.
    //
    // The old reveal faded a white pane straight to transparent over the dark
    // portfolio (--void-2, #070a1e). White over dark at partial opacity is grey,
    // so for most of the fade the whole page sat under a flat washed-out veil —
    // the "muddy / washed-out" look at the end of the intro.
    //
    // Instead the cover is DIMMED first: opaque white -> the exact page void,
    // which reads as the blinding doorway light settling into the room, and only
    // THEN fades out. Because it is already the void colour by the time it turns
    // transparent, every frame of the fade is void-over-void: the finished scene
    // simply appears, with no grey wash across it at any point.
    if (flashRef.current) {
      gsap.killTweensOf(flashRef.current);
      // Read the real page background (--void-2) rather than hard-coding it, so
      // the dim target can never drift out of step with the design token.
      const voidColor =
        getComputedStyle(document.body).backgroundColor ||
        "rgb(7, 10, 30)"; // ds-allow-hardcode: fallback mirror of --void-2 if the read fails
      gsap
        .timeline({
          // Hold fully opaque a beat first: the portfolio paints, the backdrop
          // snaps to rest, and the hero's entrance has begun, all under cover.
          delay: 0.4,
        })
        .to(flashRef.current, {
          backgroundColor: voidColor,
          duration: 0.45,
          ease: "power2.inOut",
          overwrite: true,
        })
        .to(flashRef.current, {
          opacity: 0,
          duration: 0.8,
          ease: "power2.out",
        });
    }
  };

  /* ----------------------------- Intro sequence ----------------------------- */
  // Runs EXACTLY once on mount. It must never restart: the deciding inputs
  // (reduced motion / touch / WebGL support) are read synchronously here instead
  // of from async React state, so a late state flip can no longer revert and
  // re-fire the in-flight GSAP door timeline (the old cause of the intro
  // occasionally "going everywhere" — two timelines fighting over fx.current).
  useEffect(() => {
    if (introStartedRef.current || enteredRef.current) return;
    introStartedRef.current = true;

    // Always begin at the very top: a browser-restored scroll position from a
    // previous visit made the reveal paint mid-page and look broken on reload.
    if (typeof history !== "undefined" && "scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    window.scrollTo(0, 0);

    document.body.style.overflow = "hidden";

    // Reduced motion / touch / no-WebGL → show a manual "Enter" affordance.
    // Probed synchronously so the decision is correct on the very first run.
    const manual = (() => {
      try {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
        if (window.matchMedia("(pointer:coarse)").matches) return true;
        const c = document.createElement("canvas");
        const gl = c.getContext("webgl2") || c.getContext("webgl");
        return !gl;
      } catch {
        return true;
      }
    })();
    setManualMode(manual);

    let tl;
    const ctx = gsap.context(() => {
      if (manual) {
        gsap.to(titleRef.current, { opacity: 1, duration: 1 });
        gsap.to(hintRef.current, { opacity: 1, duration: 1, delay: 0.4 });
        fx.current.glow = 1.1;
        return;
      }

      // NOTE: no `gsap.set(titleRef, { opacity: 0 })` here any more, and that
      // omission is deliberate. The title's entrance is now a CSS animation
      // (`.intro-title` in globals.css) so it paints without waiting for this
      // bundle to download and execute — it was the LCP element and it was
      // costing twelve seconds on a throttled phone. Hiding it again from
      // JavaScript would undo exactly that: on a slow device the timeline
      // starts *after* the CSS animation has finished, so this line would
      // blank a title the visitor is already reading and re-fade it.
      //
      // The two opacity tweens below are kept, not because the title needs
      // them — it is already at 1 by the time they run, so they are a no-op —
      // but because they hold the timeline's shape. Every later beat is
      // positioned relative to them.
      // Timing tuned so the whole intro lands in ~5s: a brief "sensing" beat,
      // the leaves clearly beginning to part by ~3s, and the visitor through the
      // threshold by ~4.5s. Long enough to feel cinematic, short enough that
      // nobody waits on a door. Every duration/position below is paced to that.
      tl = gsap.timeline({ delay: 0.45 });

      // ── PHASE 1 · SENSING — title resolves, the veins draw their first breath
      tl.to(titleRef.current, { opacity: 1, duration: 0.9, ease: "power2.out" })
        .to(hintRef.current, { opacity: 0.85, duration: 0.6 }, "<0.25")
        .to(fx.current, { glow: 1, duration: 0.8, ease: "sine.inOut" }, ">-0.2")
        // a brisk dolly closer — we lean toward the door, drawn in
        .to(fx.current, { camZ: 6.2, duration: 1.3, ease: "sine.inOut" }, "<")

        // ── PHASE 2 · UNLATCH — a blade of light splits the seam; the door shudders
        .addLabel("unlatch")
        .to(fx.current, { rumble: 1, duration: 0.4, ease: "power2.in" }, "unlatch")
        .to(fx.current, { seam: 1.5, duration: 0.65, ease: "power3.out" }, "unlatch+=0.1")
        .to(fx.current, { glow: 1.5, duration: 0.65, ease: "power2.out" }, "unlatch+=0.1")
        // the mechanical "clunk" — a short shake spike that settles
        .to(fx.current, { shake: 0.5, duration: 0.12, ease: "power3.in" }, "unlatch+=0.5")
        .to(fx.current, { shake: 0.12, duration: 0.4, ease: "power2.out" }, ">")
        // anticipation beat before the leaves give way
        .to(fx.current, { rumble: 0.4, duration: 0.3 }, ">-0.15")

        // ── PHASE 3 · OPENING — heavy leaves unfold, light floods, camera pushes through
        .addLabel("open", ">-0.1")
        .to(fx.current, { glow: 1.9, duration: 1.1 }, "open")
        .to(fx.current, { seam: 1.0, duration: 1.1, ease: "power1.out" }, "open")
        .to(fx.current, { rumble: 0, duration: 0.5 }, "open")
        // weighty swing: slow to start, then surrenders (power4 feels like mass)
        .to(fx.current, { open: 1, duration: 1.5, ease: "power4.inOut" }, "open")
        // Lean INTO the doorway — but STOP SHORT of the door plane. The camera
        // used to fly all the way through to z=-1.8 / fov 100; the instant it
        // passed the threshold, the bright light plane (at z=-0.7) fell BEHIND
        // the lens and the raw inside of the scene was laid bare for ~half a
        // second — the back of the neon glyph as fat cyan/gold tubes, the box of
        // particles, a stray god-ray, the ground slab — before the whiteout
        // (which started far too late) finally covered it. THAT exposed geometry
        // was the end-of-intro glitch. Now the camera only eases to z=2.0, well
        // in front of the door, so the bright light plane is ALWAYS between the
        // lens and the void: the screen can never drop to the dark inside. The
        // growing light + bloom + the whiteout below do the "stepping through".
        .to(
          fx.current,
          { camZ: 2.0, camFov: 74, duration: 1.5, ease: "power2.inOut" },
          "open"
        )
        // a gentle swell of shake as the light floods — no longer a hurtling
        // punch through the frame
        .to(fx.current, { shake: 0.5, duration: 0.9, ease: "power2.in" }, "open+=0.4")
        // a soft push of warp toward the glow; it rises together with the
        // whiteout so the streak lives mostly under the white, and enter()
        // snaps it to 0 the instant the cover is opaque.
        .to(fx.current, { warp: 0.45, duration: 0.7, ease: "power2.in" }, "open+=0.85")
        .to(titleRef.current, { opacity: 0, duration: 0.35 }, "open+=0.5")
        .to(hintRef.current, { opacity: 0, duration: 0.35 }, "open+=0.5")

        // ── PHASE 4 · LIGHT BLOOMS TO WHITE → REVEAL
        // The whiteout now grows straight out of the doorway light AT ITS PEAK:
        // it reaches fully opaque exactly as the leaves finish opening and the
        // light core is brightest, so the frame goes from blinding doorway to
        // solid white with no seam and no gap — never a dark frame in between.
        // The portfolio paints in beneath it; enter() then dims the white down
        // into the room colour and lifts it.
        .to(flashRef.current, { opacity: 1, duration: 0.55, ease: "power2.in" }, "open+=0.95")
        // enter() kills this timeline, so it must be the last beat. The hold
        // and the dissolve of the whiteout moved inside enter() with it — that
        // way they still happen when the safety net or the manual button is
        // what ends the intro, instead of only on the happy path.
        .add(enter);

      introTlRef.current = tl;
    });

    // Safety net: never trap the visitor behind the door.
    //
    // It counts only while the tab is visible, because the thing it is
    // guarding against — an intro that stalls — can only happen while the
    // intro is actually running, and the intro is rAF-driven so it stops dead
    // in a background tab. A plain setTimeout kept counting through an absence
    // and fired against a frozen timeline; that mismatch between wall-clock
    // and animation-clock is what let enter() and the door timeline both be
    // half-finished at the same moment. enter() is now robust to being called
    // at any point, but the two clocks may as well agree: leaving for a minute
    // should cost the visitor no part of the intro they never saw.
    let safety = 0;
    let budget = 9000;
    let startedAt = performance.now();
    const arm = () => {
      startedAt = performance.now();
      safety = setTimeout(enter, budget);
    };
    const disarm = () => {
      clearTimeout(safety);
      safety = 0;
      budget = Math.max(0, budget - (performance.now() - startedAt));
    };
    const onVis = () => (document.hidden ? disarm() : arm());
    if (!document.hidden) arm();
    document.addEventListener("visibilitychange", onVis);

    return () => {
      clearTimeout(safety);
      document.removeEventListener("visibilitychange", onVis);
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Manual enter (reduced motion / touch / fallback button).
  const manualEnter = () => {
    gsap.to(flashRef.current, { opacity: 1, duration: 0.3 });
    gsap.delayedCall(0.3, () => {
      enter();
      gsap.to(flashRef.current, { opacity: 0, duration: 0.6 });
    });
  };

  /* ------------------------------- Lenis scroll ----------------------------- */
  useEffect(() => {
    if (!entered || reduced) return;
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1 });
    lenisRef.current = lenis;
    let raf;
    const loop = (time) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [entered, reduced]);

  /* ------------------- Lock the page while a project room is open ----------- */
  // When a door opens, freeze the underlying page so it can NEVER move or bleed
  // behind the room. Projects fires these events.
  //
  // NOTE: replacing `body{overflow:hidden}` with wheel/touchmove swallowing was
  // tried here and reverted — on a phone it changed nothing measurable (the
  // full-document Layout when a room opens dirties the same ~720 boxes either
  // way, because a phone has no scrollbar for the overflow change to remove).
  useEffect(() => {
    const lock = () => {
      lenisRef.current?.stop();
      document.body.style.overflow = "hidden";
      // The room covers the viewport completely, but every decorative
      // animation behind it kept running — fourteen door arrows pulsing under an
      // opaque panel nobody can see through. `data-room-open` parks them (see
      // globals.css); the IntersectionObserver above cannot, because the hall
      // is still, technically, intersecting.
      document.documentElement.setAttribute("data-room-open", "");
    };
    const unlock = () => {
      lenisRef.current?.start();
      document.body.style.overflow = "";
      document.documentElement.removeAttribute("data-room-open");
    };
    window.addEventListener("chamber:modal-open", lock);
    window.addEventListener("chamber:modal-close", unlock);
    return () => {
      window.removeEventListener("chamber:modal-open", lock);
      window.removeEventListener("chamber:modal-close", unlock);
    };
  }, []);

  /* ----------------- Pause animations in off-screen sections ---------------- */
  // A CSS animation keeps running when its element is scrolled out of view, and
  // these are all `infinite`: fourteen door arrows pulsing, the skill orbs
  // drifting, the contact ring spinning — all of it ticking while the visitor
  // is still reading the hero. Measured at idle, the always-on animations were
  // the whole main-thread cost of the page: 40% busy with them, 10% without.
  // Pausing whatever is off-screen leaves only what is actually being looked at.
  useEffect(() => {
    if (!entered) return;
    const sections = Array.from(document.querySelectorAll("main.scene .section"));
    if (!sections.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // `data-idle` drives `animation-play-state: paused` in globals.css.
          e.target.toggleAttribute("data-idle", !e.isIntersecting);
        }
      },
      // Was "100% 0px" — a full screen of margin either side. That is wide
      // enough that a section *adjacent* to the visible one always counts as
      // intersecting, so it never went idle. Measured: standing in #projects,
      // #skills stayed awake and span its twelve orb haloes off-screen the
      // whole time, while the sections further away were correctly paused.
      // 25% is still a comfortable quarter-screen of lead, and pausing is
      // resumption, not a restart: an arrow picks its pulse back up mid-cycle,
      // so there is nothing to "catch starting".
      { rootMargin: "25% 0px" }
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [entered]);

  /* ------------------- Click-and-drag scrolling (grab to scroll) ------------ */
  // Grab anywhere on the page (except real interactive elements) and move up or
  // down to scroll — makes navigating and lining up hovers effortless on
  // desktop. Routed through Lenis so it stays buttery-smooth.
  useEffect(() => {
    if (!entered || isTouch) return;
    const SKIP =
      "a, button, input, textarea, select, label, video, iframe, canvas, [role='button'], .modal";
    let downEl = null;
    let down = false;
    let dragging = false;
    let startY = 0;
    let startScroll = 0;
    let pid = null;

    const curScroll = () => (lenisRef.current ? lenisRef.current.scroll : window.scrollY);
    const scrollToY = (y) => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const clamped = Math.max(0, Math.min(y, max));
      if (lenisRef.current) lenisRef.current.scrollTo(clamped, { immediate: true, force: true });
      else window.scrollTo(0, clamped);
    };

    const onDown = (e) => {
      if (e.button !== 0 || (e.target.closest && e.target.closest(SKIP))) return;
      downEl = e.target;
      down = true;
      dragging = false;
      startY = e.clientY;
      startScroll = curScroll();
      pid = e.pointerId;
    };
    const onMove = (e) => {
      if (!down) return;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) < 6) return;
        dragging = true;
        document.body.classList.add("dragging");
        try {
          downEl.setPointerCapture?.(pid);
        } catch {}
      }
      scrollToY(startScroll - dy);
      e.preventDefault();
    };
    const onUp = () => {
      down = false;
      if (dragging) {
        dragging = false;
        document.body.classList.remove("dragging");
      }
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.classList.remove("dragging");
    };
  }, [entered, isTouch]);

  // True while the door is parked waiting for a tap rather than playing itself.
  // This is the normal path on any touch device (see the `pointer:coarse` probe
  // in the intro effect above), so it is not an edge case — it is what most
  // phone visitors see, for as long as they take to press the button.
  const showEnterBtn = (manualMode || webglFailed) && !entered;

  return (
    <LanguageProvider>
      <Atmosphere />
      <Background
        fx={fx}
        entered={entered}
        // Waiting is not playing. Told this, the canvas paces itself at 30fps
        // on demand instead of running the full door animation at 60.
        awaitingEntry={showEnterBtn}
        onError={() => setWebglFailed(true)}
      />
      <Cursor />

      <IntroOverlay
        titleRef={titleRef}
        hintRef={hintRef}
        showEnter={showEnterBtn}
        onEnter={manualEnter}
        hidden={entered}
      />
      <div ref={flashRef} className="flash" />

      <main
        className="scene"
        style={{
          opacity: entered ? 1 : 0,
          visibility: entered ? "visible" : "hidden",
          // Pure opacity — no scale settle. The scene is fully in place beneath
          // the whiteout, so when the white lifts it reveals a finished, static
          // portfolio (the hero's own entrance animations do the elegant part).
          transition: "opacity 0.5s ease",
        }}
        aria-hidden={!entered}
      >
        <Navbar scrollTo={scrollTo} revealed={entered} />
        <DotNav scrollTo={scrollTo} revealed={entered} />
        <Hero revealed={entered} scrollTo={scrollTo} />
        <About />
        <Skills />
        <Projects />
        <Timeline />
        <Contact />
        <Footer />
      </main>
    </LanguageProvider>
  );
}
