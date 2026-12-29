import type { CameraAngle } from "@gameartcraft/contracts";

const cameras: Record<CameraAngle, { x: number; y: number; sight: string }> = {
  side: { x: 10, y: 58, sight: "M31 64h19M42 59l8 5-8 5" },
  lowTopDown: { x: 10, y: 12, sight: "M24 26l26 26M41 50l9 2-2-9" },
  highTopDown: { x: 36, y: 6, sight: "M46 22l12 28M50 45l8 5 1-9" },
};

/** Where the camera stands and looks at the character from. */
export function CameraDrawing({
  camera,
  size = 120,
}: {
  camera: CameraAngle;
  size?: number;
}) {
  const { x, y, sight } = cameras[camera];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      stroke="var(--color-workbench-text)"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 92h84M62 73v19" />
      <circle cx="62" cy="64" r="9" />
      <path d={sight} />
      <rect x={x} y={y} width="16" height="12" rx="2" />
    </svg>
  );
}
