// The badge package ships plain JSX with no types.
declare module "graceissufficient-badge" {
  import type { CSSProperties, ReactNode } from "react";

  export default function PartnerBadge(props: {
    label?: ReactNode;
    className?: string;
    style?: CSSProperties;
  }): JSX.Element;
}
