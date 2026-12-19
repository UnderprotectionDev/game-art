import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// A node splitting into branches, drawn with DrawSVGPlugin
// (https://gsap.com/docs/v3/Plugins/DrawSVGPlugin/): the trunk draws from
// the root, the orthogonal branches draw from the split point with a
// stagger, then the leaf nodes pop in. Strokes are square-capped and
// crisp-edged; `steps` quantizes the drawing.

gsap.registerPlugin(useGSAP, DrawSVGPlugin);

export interface DrawBranchesProps {
  /** Number of branches (leaf nodes). */
  count?: number;
  /** Optional text beside each leaf. */
  labels?: string[];
  width?: number;
  height?: number;
  color?: string;
  nodeColor?: string;
  strokeWidth?: number;
  /** Node square size in px. */
  nodeSize?: number;
  duration?: number;
  stagger?: number;
  /** Discrete steps per drawn path; 0 draws smoothly. */
  steps?: number;
  /** Accessible description of the diagram. */
  title?: string;
  className?: string;
}

const NO_LABELS: string[] = [];

export function DrawBranches({
  count = 4,
  labels = NO_LABELS,
  width = 480,
  height = 240,
  color = "#a3a3a3",
  nodeColor = "#fafafa",
  strokeWidth = 2,
  nodeSize = 10,
  duration = 0.5,
  stagger = 0.12,
  steps = 8,
  title,
  className,
}: DrawBranchesProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const isStatic = useStaticMotion();
  const n = Math.max(1, Math.round(count));
  const pad = nodeSize * 2;
  const rootX = pad;
  const midY = Math.round(height / 2);
  const splitX = Math.round(width * 0.35);
  const leafX = Math.round(width * (labels.length > 0 ? 0.7 : 0.9));
  const leafYs = Array.from({ length: n }, (_, i) =>
    n === 1 ? midY : Math.round(pad + (i * (height - pad * 2)) / (n - 1))
  );

  useGSAP(
    () => {
      if (isStatic) {
        return;
      }
      const ease = steps > 0 ? `steps(${Math.round(steps)})` : "power1.inOut";
      const pop =
        steps > 0
          ? `steps(${Math.max(2, Math.round(steps / 2))})`
          : "back.out(2)";
      gsap
        .timeline()
        .from("[data-root]", {
          scale: 0,
          transformOrigin: "50% 50%",
          duration: 0.2,
          ease: pop,
        })
        .from("[data-trunk]", { drawSVG: 0, duration, ease })
        .from("[data-branch]", { drawSVG: 0, duration, ease, stagger })
        .from(
          "[data-leaf]",
          {
            scale: 0,
            transformOrigin: "50% 50%",
            duration: 0.2,
            ease: pop,
            stagger,
          },
          `-=${duration * 0.5}`
        )
        .from(
          "[data-label]",
          { autoAlpha: 0, duration: 0.2, ease: "steps(2)", stagger },
          "<"
        );
    },
    {
      scope: svgRef,
      dependencies: [
        isStatic,
        n,
        width,
        height,
        duration,
        stagger,
        steps,
        labels.length,
      ],
      revertOnUpdate: true,
    }
  );

  const half = nodeSize / 2;
  return (
    <svg
      aria-hidden={title === undefined ? true : undefined}
      aria-label={title}
      className={cn("overflow-visible", className)}
      height={height}
      ref={svgRef}
      role={title === undefined ? undefined : "img"}
      shapeRendering="crispEdges"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
    >
      <g
        fill="none"
        stroke={color}
        strokeLinecap="square"
        strokeWidth={strokeWidth}
      >
        <path d={`M${rootX} ${midY}H${splitX}`} data-trunk />
        {leafYs.map((y) => (
          <path
            d={`M${splitX} ${midY}V${y}H${leafX}`}
            data-branch
            key={`b${y}`}
          />
        ))}
      </g>
      <rect
        data-root
        fill={nodeColor}
        height={nodeSize}
        width={nodeSize}
        x={rootX - half}
        y={midY - half}
      />
      {leafYs.map((y) => (
        <rect
          data-leaf
          fill={nodeColor}
          height={nodeSize}
          key={`l${y}`}
          width={nodeSize}
          x={leafX - half}
          y={y - half}
        />
      ))}
      {labels.slice(0, n).map((label, i) => (
        <text
          data-label
          dominantBaseline="middle"
          fill={nodeColor}
          fontSize={12}
          key={`t${leafYs[i] ?? 0}`}
          x={leafX + nodeSize}
          y={leafYs[i]}
        >
          {label}
        </text>
      ))}
    </svg>
  );
}

export default DrawBranches;
