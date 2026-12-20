"use client";
import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export function useReceptionMotion(loaded: boolean) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(
        "(prefers-reduced-motion: no-preference)",
        () => {
          const intro = gsap.timeline({
            defaults: { ease: "power3.out", duration: 0.9 },
          });
          intro
            .from(
              ".brand, .workspace-label, .nav-item",
              { x: -15, autoAlpha: 0, stagger: 0.06 },
              0,
            )
            .from(
              ".hero-kicker, .hero-title-line, .hero-copy, .hero-actions",
              { y: 28, autoAlpha: 0, stagger: 0.12 },
              0.12,
            )
            .from(
              ".flow-composition",
              { y: 18, scale: 0.94, autoAlpha: 0, duration: 1.5 },
              0.3,
            )
            .from(
              ".flow-ticket",
              { x: -14, autoAlpha: 0, stagger: 0.11, duration: 0.65 },
              0.65,
            )
            .from(
              ".flow-destination",
              { y: 12, autoAlpha: 0, duration: 0.7 },
              1.05,
            );

          // Finite ambient movement settles after the introduction; the desk stays calm.
          gsap.to(".flow-orbit", {
            rotation: 16,
            transformOrigin: "50% 50%",
            duration: 2.2,
            ease: "sine.inOut",
            repeat: 1,
            yoyo: true,
          });
          gsap.fromTo(
            ".flow-particle",
            { x: -30, autoAlpha: 0 },
            {
              x: 44,
              autoAlpha: 1,
              stagger: 0.2,
              duration: 0.7,
              repeat: 2,
              repeatDelay: 0.3,
              ease: "sine.inOut",
              yoyo: true,
            },
          );
        },
        root,
      );
      return () => media.revert();
    },
    { scope: root },
  );

  useGSAP(
    () => {
      if (!loaded) return;
      const media = gsap.matchMedia();
      media.add(
        "(prefers-reduced-motion: no-preference)",
        () => {
          gsap.from(
            ".stat, .desk-heading, .queue-panel, .station-panel, .fairness-strip, .activity-panel",
            {
              y: 20,
              autoAlpha: 0,
              stagger: 0.065,
              duration: 0.75,
              ease: "power3.out",
              clearProps: "transform,opacity,visibility",
            },
          );
        },
        root,
      );
      return () => media.revert();
    },
    { scope: root, dependencies: [loaded], revertOnUpdate: true },
  );
  return root;
}
