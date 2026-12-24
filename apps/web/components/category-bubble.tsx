// Category tile as a glass bubble (client reference, 22 Dec). Holds a real photograph of a piece from that category
// (client, 24 Dec), filling most of the bubble; a drawn motif on an ivory disc only when there is no photo.

type Kind = 'necklaces' | 'earrings' | 'rings' | 'bracelets' | 'pendants' | 'loose-pearls' | 'signature';

export function bubbleKind(href: string): Kind {
  const m = href.match(/\/(necklaces|earrings|rings|bracelets|pendants|loose-pearls)\b/);
  return m ? (m[1] as Kind) : 'signature';
}

const GOLD = '#c9a35a';
const BLUE = '#a9bfe8';

function Pearl({ id, cx, cy, r }: { id: string; cx: number; cy: number; r: number }) {
  return (
    <g>
      <ellipse cx={cx + r * 0.15} cy={cy + r * 0.9} rx={r * 0.9} ry={r * 0.28} fill="#000" opacity="0.08" />
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-pearl)`} />
    </g>
  );
}

function Motif({ kind, id }: { kind: Kind; id: string }) {
  switch (kind) {
    case 'necklaces': {
      const dots = Array.from({ length: 16 }, (_, i) => {
        const t = (i / 16) * Math.PI * 2;
        return [100 + Math.cos(t) * 50, 100 + Math.sin(t) * 36] as const;
      });
      return (
        <g transform="rotate(-12 100 100)">
          <ellipse cx="100" cy="100" rx="60" ry="46" fill="#ffffff" opacity="0.7" />
          {dots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="5.2" fill="#ecdcc6" />
          ))}
        </g>
      );
    }
    case 'earrings':
      return (
        <g>
          {[70, 130].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="88" rx="15" ry="29" fill="none" stroke={GOLD} strokeWidth="4" transform={`rotate(${x < 100 ? 8 : 8} ${x} 88)`} />
              <Pearl id={id} cx={x - 4} cy={122} r={13} />
            </g>
          ))}
        </g>
      );
    case 'bracelets': {
      const dots = Array.from({ length: 14 }, (_, i) => {
        const t = (i / 14) * Math.PI * 2;
        return [100 + Math.cos(t) * 46, 100 + Math.sin(t) * 46] as const;
      });
      return (
        <g>
          {dots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="5.6" fill="#ecdcc6" />
          ))}
          <circle cx="100" cy="100" r="15" fill={`url(#${id}-gold)`} />
        </g>
      );
    }
    case 'pendants':
      return (
        <g>
          <path d="M58 52 Q100 112 142 52" fill="none" stroke={GOLD} strokeWidth="3" />
          <line x1="100" y1="82" x2="100" y2="98" stroke={GOLD} strokeWidth="3" />
          <Pearl id={id} cx={100} cy={114} r={17} />
        </g>
      );
    case 'loose-pearls':
      return (
        <g>
          <Pearl id={id} cx={84} cy={110} r={17} />
          <Pearl id={id} cx={118} cy={112} r={15} />
          <Pearl id={id} cx={101} cy={84} r={16} />
        </g>
      );
    case 'rings':
    case 'signature':
    default:
      return (
        <g>
          <ellipse cx="100" cy="112" rx="46" ry="15" fill="none" stroke={BLUE} strokeWidth="9" opacity="0.9" />
          <ellipse cx="100" cy="112" rx="46" ry="15" fill="none" stroke={GOLD} strokeWidth="5.5" />
          <circle cx="100" cy="86" r="20" fill="none" stroke={GOLD} strokeWidth="3" />
          <Pearl id={id} cx={100} cy={86} r={18} />
        </g>
      );
  }
}

export function CategoryBubble({ href, label, id, image }: { href: string; label: string; id: string; image?: string | null }) {
  const kind = bubbleKind(href);
  return (
    <svg viewBox="0 0 200 200" className="bubble-tile block w-full" role="img" aria-label={label}>
      <defs>
        <radialGradient id={`${id}-glass`} cx="50%" cy="50%" r="50%">
          <stop offset="0.62" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.9" stopColor="#dff3f6" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.28" />
        </radialGradient>
        <radialGradient id={`${id}-disc`} cx="42%" cy="38%" r="70%">
          <stop offset="0" stopColor="#fffdf9" />
          <stop offset="0.7" stopColor="#f3eee5" />
          <stop offset="1" stopColor="#e2d9ca" />
        </radialGradient>
        <radialGradient id={`${id}-pearl`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#eeeae5" />
          <stop offset="1" stopColor="#c4bdb5" />
        </radialGradient>
        <radialGradient id={`${id}-gold`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#f6e3b0" />
          <stop offset="0.55" stopColor="#c9a35a" />
          <stop offset="1" stopColor="#8a6a2c" />
        </radialGradient>
        <linearGradient id={`${id}-hi`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <circle cx="100" cy="100" r="84" />
        </clipPath>
        {/* Curved-glass shading over the photo: clear in the middle, darker and cooler at the rim. */}
        <radialGradient id={`${id}-lens`} cx="45%" cy="40%" r="62%">
          <stop offset="0.6" stopColor="#082b34" stopOpacity="0" />
          <stop offset="1" stopColor="#082b34" stopOpacity="0.38" />
        </radialGradient>
      </defs>
      {/* Glass bubble: soft glow, rim rings and a highlight. */}
      <circle cx="100" cy="100" r="92" fill="#ffffff" opacity="0.1" filter={`url(#${id}-glow)`} />
      <circle cx="100" cy="100" r="94" fill={`url(#${id}-glass)`} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.6" />
      <circle cx="100" cy="100" r="88" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="3" />
      <circle cx="100" cy="100" r="80" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.4" />
      <path d="M 26 78 A 76 76 0 0 1 92 22" fill="none" stroke={`url(#${id}-hi)`} strokeWidth="5" strokeLinecap="round" />
      {image ? (
        <g>
          <circle cx="100" cy="103" r="84" fill="#000" opacity="0.22" filter={`url(#${id}-glow)`} />
          <g clipPath={`url(#${id}-clip)`}>
            <rect x="16" y="16" width="168" height="168" fill="#efe7da" />
            {/* A little larger than the disc, so a photo's own plain border stays outside the bubble. */}
            <image
              href={image}
              x="2"
              y="2"
              width="196"
              height="196"
              preserveAspectRatio="xMidYMid slice"
              className="bubble-tile__photo"
            />
            <circle cx="100" cy="100" r="84" fill={`url(#${id}-lens)`} />
          </g>
          <circle cx="100" cy="100" r="84" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.5" />
          <path d="M 34 74 A 70 70 0 0 1 88 30" fill="none" stroke={`url(#${id}-hi)`} strokeWidth="4" strokeLinecap="round" opacity="0.9" />
        </g>
      ) : (
        <g>
          {/* The ivory disc with its motif. */}
          <circle cx="100" cy="102" r="68" fill="#000" opacity="0.18" filter={`url(#${id}-glow)`} />
          <circle cx="100" cy="100" r="68" fill={`url(#${id}-disc)`} />
          <Motif kind={kind} id={id} />
        </g>
      )}
    </svg>
  );
}
