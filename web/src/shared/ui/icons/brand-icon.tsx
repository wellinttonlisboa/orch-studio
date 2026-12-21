// The logo of a service an MCP server connects to (GitHub, Atlassian…), from Simple Icons (CC0), drawn on a tile of
// the brand colour. A registry server brings its own picture (a data: URI cached by orch serve); with neither, the
// initials, then the generic plug.
import {
  siAirtable,
  siAsana,
  siAtlassian,
  siBitbucket,
  siBrave,
  siCircleci,
  siClickup,
  siCloudflare,
  siCoderabbit,
  siConfluence,
  siConvex,
  siDatadog,
  siDiscord,
  siDocker,
  siElastic,
  siExpo,
  siFigma,
  siFirebase,
  siGit,
  siGitea,
  siGithub,
  siGitlab,
  siGooglechrome,
  siGooglecloud,
  siGrafana,
  siHubspot,
  siHuggingface,
  siIntercom,
  siJenkins,
  siJira,
  siKubernetes,
  siLinear,
  siMiro,
  siMongodb,
  siNeon,
  siNetlify,
  siNewrelic,
  siNotion,
  siPagerduty,
  siPostgresql,
  siPosthog,
  siPostman,
  siPrisma,
  siRedis,
  siSentry,
  siShopify,
  siSnyk,
  siStripe,
  siSupabase,
  siTerraform,
  siTrello,
  siUpstash,
  siVercel,
  siZapier,
  siZoom,
} from "simple-icons";
import { DsIcon } from "./ds-icon.tsx";

type Brand = { title: string; hex: string; path: string };

const BRANDS: Record<string, Brand> = Object.fromEntries(
  [
    siAirtable,
    siAsana,
    siAtlassian,
    siBitbucket,
    siBrave,
    siCircleci,
    siClickup,
    siCloudflare,
    siCoderabbit,
    siConfluence,
    siConvex,
    siDatadog,
    siDiscord,
    siDocker,
    siElastic,
    siExpo,
    siFigma,
    siFirebase,
    siGit,
    siGitea,
    siGithub,
    siGitlab,
    siGooglechrome,
    siGooglecloud,
    siGrafana,
    siHubspot,
    siHuggingface,
    siIntercom,
    siJenkins,
    siJira,
    siKubernetes,
    siLinear,
    siMiro,
    siMongodb,
    siNeon,
    siNetlify,
    siNewrelic,
    siNotion,
    siPagerduty,
    siPostgresql,
    siPosthog,
    siPostman,
    siPrisma,
    siRedis,
    siSentry,
    siShopify,
    siSnyk,
    siStripe,
    siSupabase,
    siTerraform,
    siTrello,
    siUpstash,
    siVercel,
    siZapier,
    siZoom,
  ].map((i) => [i.slug, { title: i.title, hex: i.hex, path: i.path }]),
);

export function hasBrand(slug: string): boolean {
  return slug in BRANDS;
}

/** Dark ink on a light brand colour, white on the rest. */
function ink(hex: string): string {
  const n = Number.parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 165 ? "#14161f" : "#ffffff";
}

function initials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .trim()
    .split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

export interface BrandIconProps {
  name: string;
  slug?: string;
  image?: string;
  size?: 32 | 36 | 40;
}

export function BrandIcon({ name, slug = "", image = "", size = 36 }: BrandIconProps) {
  const box = { width: size, height: size };
  const brand = BRANDS[slug];
  if (brand) {
    const dark = brand.hex === "000000" || brand.hex === "181717";
    const bg = dark ? "#24292f" : `#${brand.hex}`;
    return (
      <span className="inline-grid flex-none place-items-center rounded-[10px]" style={{ ...box, background: bg }}>
        <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} role="img" aria-label={brand.title}>
          <path d={brand.path} fill={ink(dark ? "24292f" : brand.hex)} />
        </svg>
      </span>
    );
  }
  if (image)
    return (
      <span className="inline-grid flex-none place-items-center overflow-hidden rounded-[10px] bg-white" style={box}>
        <img src={image} alt={name} width={size - 8} height={size - 8} className="object-contain" />
      </span>
    );
  const text = initials(name);
  return (
    <span
      role="img"
      aria-label={name}
      className="inline-grid flex-none place-items-center rounded-[10px] border border-line-2 bg-panel-2 text-xs font-bold text-muted"
      style={box}
    >
      {text || <DsIcon name="plug" size={16} />}
    </span>
  );
}
