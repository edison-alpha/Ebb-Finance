"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin);
gsap.defaults({ ease: "power3.out", duration: 0.9 });

export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const DESKTOP = "(min-width: 1024px)";

/** Room enough to pin the exit walkthrough. Same query as the `pin:` variant in globals.css. */
export const PINNED = "(min-width: 1024px) and (min-height: 680px)";

/** Entrances wait until the splash starts to drain away. Zero when it is not showing. */
export const introDelay = () => (document.documentElement.classList.contains("splash") ? 0.85 : 0);

export { gsap, ScrollTrigger, SplitText, useGSAP };
