import { useId, type SVGProps } from "react";
import { cn } from "../../lib/cn.ts";

export type SplashMarkProps = Omit<SVGProps<SVGSVGElement>, "width" | "height"> & {
  size?: number;
  animated?: boolean;
};

/** Marca Orch na splash — trilhas animadas e tubos âmbar/azul/verde (proposta SplashMark). */
export function SplashMark({ size = 84, animated = true, className, ...props }: SplashMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bg = `spm-bg-${uid}`;
  const glow = `spm-glow-${uid}`;
  const sheen = `spm-sheen-${uid}`;
  const halo = `spm-halo-${uid}`;
  const soft = `spm-soft-${uid}`;
  const sq = `spm-sq-${uid}`;
  const trCls = animated ? "splash-tr" : undefined;
  const haloCls = animated ? "splash-halo" : undefined;
  const dotsCls = animated ? "splash-dots" : undefined;
  const linkCls = animated ? "splash-link" : undefined;
  const markCls = animated ? "splash-mark-anim" : undefined;
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      className={cn(markCls, className)}
      style={{ display: "block", overflow: "visible", ...props.style }}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="100 100 824 824"
      {...props}
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#0c1434" />
          <stop offset="0.5" stopColor="#18245a" />
          <stop offset="1" stopColor="#3f2878" />
        </linearGradient>
        <radialGradient id={glow} cx="0.3" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#3b5bdb" stopOpacity="0.22" />
          <stop offset="1" stopColor="#3b5bdb" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id={soft} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <filter id={halo} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <clipPath id={sq}>
          <rect x="100" y="100" width="824" height="824" rx="186" />
        </clipPath>
      </defs>
      <g>
        <rect x="100" y="100" width="824" height="824" rx="186" fill={`url(#${bg})`} />
      </g>
      <g clipPath={`url(#${sq})`}>
        <rect x="100" y="100" width="824" height="824" fill={`url(#${glow})`} />
        <g
          className={trCls}
          fill="none"
          stroke="#8ea2ff"
          strokeOpacity="0.28"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {[
            "M100 300 H190 L250 360 H290",
            "M100 410 H170 L215 455",
            "M100 560 H150 L200 610 V700 L240 740",
            "M180 924 V820 L230 770 H300",
            "M300 924 V860 L350 810 H420 L470 760",
            "M330 100 V170 L380 220 V260",
            "M430 100 V160 L470 200 H520",
            "M560 100 V230 L610 280 H700 L740 240 V180",
            "M924 210 L860 270 V330 L820 370",
            "M924 420 H860 L800 480 H730",
            "M924 600 H860 L800 660 H720 L680 700",
            "M924 760 H850 L780 830 V924",
            "M640 924 V870 L700 810 H770",
            "M200 200 L270 270",
            "M760 100 V180 L700 240",
            "M830 520 L780 570 H700",
            "M480 924 V880 L520 840 H600 L650 790",
          ].map((d) => (
            <path key={d} pathLength={1} d={d} />
          ))}
        </g>
        <g className={haloCls} fill="#8ea2ff" opacity="0.45" filter={`url(#${halo})`}>
          <circle cx="290" cy="360" r="21" />
          <circle cx="215" cy="455" r="18" />
          <circle cx="240" cy="740" r="21" />
          <circle cx="300" cy="770" r="18" />
          <circle cx="470" cy="760" r="18" />
          <circle cx="380" cy="260" r="18" />
          <circle cx="740" cy="180" r="18" />
          <circle cx="820" cy="370" r="24" />
          <circle cx="730" cy="480" r="18" />
          <circle cx="680" cy="700" r="21" />
          <circle cx="770" cy="810" r="21" />
          <circle cx="270" cy="270" r="18" />
          <circle cx="700" cy="240" r="24" />
          <circle cx="700" cy="570" r="18" />
          <circle cx="650" cy="790" r="18" />
        </g>
        <g className={dotsCls} fill="#b4c2ff">
          <circle cx="290" cy="360" r="7" />
          <circle cx="215" cy="455" r="6" />
          <circle cx="240" cy="740" r="7" />
          <circle cx="300" cy="770" r="6" />
          <circle cx="470" cy="760" r="6" />
          <circle cx="380" cy="260" r="6" />
          <circle cx="520" cy="200" r="5" />
          <circle cx="740" cy="180" r="6" />
          <circle cx="820" cy="370" r="8" />
          <circle cx="730" cy="480" r="6" />
          <circle cx="680" cy="700" r="7" />
          <circle cx="770" cy="810" r="7" />
          <circle cx="270" cy="270" r="6" />
          <circle cx="700" cy="240" r="8" />
          <circle cx="700" cy="570" r="6" />
          <circle cx="650" cy="790" r="6" />
          <circle cx="610" cy="280" r="5" />
          <circle cx="860" cy="270" r="5" />
          <circle cx="150" cy="560" r="4" />
          <circle cx="560" cy="230" r="5" />
        </g>
        <rect x="100" y="100" width="824" height="824" fill={`url(#${sheen})`} />
      </g>
      <g>
        <circle className={linkCls} cx="328" cy="426" r="7" fill="#5b6488" />
        <circle className={linkCls} cx="328" cy="598" r="7" fill="#5b6488" />
        <g className={animated ? "splash-a" : undefined}>
          <circle cx="328" cy="340" r="64" fill="#f59e0b" opacity="0.5" filter={`url(#${soft})`} />
          <circle cx="328" cy="340" r="47" fill="#0e1636" stroke="#f5a524" strokeWidth="18" />
          <rect x="440" y="308" width="280" height="64" rx="32" fill="#f4f4f7" />
        </g>
        <g className={animated ? "splash-b" : undefined}>
          <circle cx="328" cy="512" r="64" fill="#3b82f6" opacity="0.6" filter={`url(#${soft})`} />
          <circle cx="328" cy="512" r="56" fill="#4f8cff" />
          <circle cx="328" cy="512" r="16" fill="#0b1026" />
          <rect x="440" y="480" width="340" height="64" rx="32" fill="#c9cad4" />
        </g>
        <g className={animated ? "splash-g" : undefined}>
          <circle cx="328" cy="684" r="64" fill="#22c55e" opacity="0.45" filter={`url(#${soft})`} />
          <circle cx="328" cy="684" r="56" fill="#4ade80" />
          <path
            d="M302 686 L321 705 L356 668"
            fill="none"
            stroke="#0b1a12"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="440" y="652" width="200" height="64" rx="32" fill="#8e8f9c" />
        </g>
      </g>
    </svg>
  );
}
