import { useRef } from "react";

import { useFrameLoop, useStaticMotion } from "../motion/motion-control";

const tau = Math.PI * 2;
function Leg({ far }: { far: boolean }) {
  return (
    <g className="runner-leg" opacity={far ? 0.86 : 1}>
      {[0, 1].map((i) => (
        <g key={i}>
          <rect
            x="-17"
            y="-14"
            width="34"
            height="124"
            rx="14"
            fill="url(#joint-brass)"
            stroke="#45240e"
            strokeWidth="5"
          />
          <rect
            x="-8"
            y="26"
            width="16"
            height="45"
            rx="6"
            fill="#49280e"
            stroke="#e6af64"
            strokeWidth="3"
          />
          <circle
            r="24"
            fill="url(#joint-brass)"
            stroke="#331e14"
            strokeWidth="5"
          />
          <circle r="13" fill="#725039" stroke="#edc282" strokeWidth="3" />
        </g>
      ))}
      <g>
        <path
          d="M-30 -8Q-27 -30 1 -23L44 -10Q63 -6 64 16H-31Z"
          fill="url(#shoe-brass)"
          stroke="#4b2b13"
          strokeWidth="5"
        />
        <path d="M-32 14H65V23H-32Z" fill="#35261a" />
        <circle
          r="13"
          fill="url(#joint-brass)"
          stroke="#41220b"
          strokeWidth="4"
        />
      </g>
    </g>
  );
}
// Anchor the foot during contact, then lift it through the recovery arc.
// The two equal-length links meet at the forward solution of the knee.
function stride(leg: Element, phase: number, hipX: number, hipY: number) {
  const t = (phase + 0.5) % 1;
  const contact = t < 0.38;
  const f = contact ? t / 0.38 : (t - 0.38) / 0.62;
  const dx = contact ? 105 - 210 * f : -105 * Math.cos(Math.PI * f);
  const lift = contact ? 0 : 108 * Math.sin(Math.PI * f) ** 2;
  const dy = 536 - lift - hipY;
  const angle = Math.atan2(dx, dy);
  const bend = Math.acos(Math.min(1, Math.hypot(dx, dy) / 192));
  const thigh = angle + bend;
  const rotate = (a: number) => (-a * 360) / tau;
  leg.children[0].setAttribute(
    "transform",
    `translate(${hipX} ${hipY}) rotate(${rotate(thigh)})`
  );
  leg.children[1].setAttribute(
    "transform",
    `translate(${hipX + 96 * Math.sin(thigh)} ${hipY + 96 * Math.cos(thigh)}) rotate(${rotate(angle - bend)})`
  );
  leg.children[2].setAttribute(
    "transform",
    `translate(${hipX + dx} ${536 - lift}) rotate(${contact ? 0 : 32 * Math.sin(tau * f)})`
  );
}
function Runner() {
  const root = useRef<HTMLDivElement>(null);
  const elapsed = useRef(0);
  useFrameLoop(
    (_, delta) => {
      const svg = root.current?.querySelector("svg");
      if (!svg) {
        return;
      }
      elapsed.current = (elapsed.current + delta) % 780;
      const phase = elapsed.current / 780;
      const bounce = 10 * Math.cos(2 * tau * (phase - 0.19));
      const legs = svg.querySelectorAll(".runner-leg");
      stride(legs[0], phase, 281, 390 + bounce);
      stride(legs[1], phase + 0.5, 349, 390 + bounce);
      svg
        .querySelector("image")
        ?.setAttribute(
          "transform",
          `translate(0 ${bounce}) rotate(${2 + 1.6 * Math.sin(2 * tau * phase)} 320 360)`
        );
    },
    { target: root }
  );
  return (
    <div className="runner" ref={root}>
      <svg viewBox="0 0 640 640" role="img" aria-label="Running camera robot">
        <defs>
          <linearGradient id="joint-brass">
            <stop stopColor="#553421" />
            <stop offset=".3" stopColor="#d49a4b" />
            <stop offset=".45" stopColor="#ffe1a0" />
            <stop offset=".7" stopColor="#ad7133" />
            <stop offset="1" stopColor="#62361a" />
          </linearGradient>
          <linearGradient id="shoe-brass" x2="0" y2="1">
            <stop stopColor="#ffe3a0" />
            <stop offset=".42" stopColor="#ae7134" />
            <stop offset=".84" stopColor="#69411f" />
            <stop offset="1" stopColor="#e1ae60" />
          </linearGradient>
          <clipPath id="run-case">
            <path d="M0 0H640V380H439L418 389H207L175 372H0Z" />
          </clipPath>
        </defs>
        <Leg far />
        <Leg far={false} />
        <image
          href="/art/showcase/bot-3.webp"
          width="640"
          height="640"
          clipPath="url(#run-case)"
        />
      </svg>
    </div>
  );
}
export function RobotCycle({ frame, name }: { frame: number; name: string }) {
  const still = useStaticMotion();
  return (
    <div className="robot-cycle" data-action={name}>
      {frame === 3 && !still ? (
        <Runner />
      ) : (
        <img alt={name} src={`/art/showcase/bot-${frame}.webp`} />
      )}
      {frame === 2 && (
        <span className="sleep-notes" aria-hidden="true">
          <i>z</i>
          <i>z</i>
          <i>Z</i>
        </span>
      )}
    </div>
  );
}
