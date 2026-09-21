import type { TyreCompound } from "../types";
import { TYRE_IMAGES, TYRE_LABELS } from "../compounds";

export type TyreIconSize = "xs" | "sm" | "md" | "lg";

const SIZE_PX: Record<TyreIconSize, number> = {
  xs: 24,
  sm: 52,
  md: 28,
  lg: 112,
};

export function TyreCompoundImage({
  compound,
  size = "xs",
  label,
}: {
  compound: TyreCompound;
  size?: TyreIconSize;
  label?: boolean;
}) {
  const px = SIZE_PX[size];
  return (
    <span className={`figma-tyre-asset figma-tyre-asset--${size}`}>
      <img
        src={TYRE_IMAGES[compound]}
        alt={TYRE_LABELS[compound]}
        width={px}
        height={px}
        draggable={false}
      />
      {label ? <span>{TYRE_LABELS[compound]}</span> : null}
    </span>
  );
}
