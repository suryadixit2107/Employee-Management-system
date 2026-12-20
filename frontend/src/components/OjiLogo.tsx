import { useId } from "react";

interface Props {
  /** "full": mark + JI + tagline, "wordmark": mark + JI, "mark": only the round symbol */
  variant?: "full" | "wordmark" | "mark";
  className?: string;
  title?: string;
}

// Vector drawing of the OJI logo: a ring with a disc, the "i" made of folded hands (namaste),
// then a serif "JI" that fades from red to black, and the "COMMUNITY CONVENIENCE" tagline.
export default function OjiLogo({ variant = "wordmark", className = "", title = "OJI" }: Props) {
  const id = useId().replace(/:/g, "");
  const viewBox = variant === "mark" ? "0 0 685 690" : variant === "full" ? "0 0 1180 850" : "0 0 1180 740";

  return (
    <svg viewBox={viewBox} className={className} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-mark`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EC7A2C" />
          <stop offset="0.45" stopColor="#D42A26" />
          <stop offset="1" stopColor="#B21F22" />
        </linearGradient>
        <linearGradient id={`${id}-text`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#C8282D" />
          <stop offset="0.55" style={{ stopColor: "var(--logo-mid, #8E1A1D)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-ink, #120303)" }} />
        </linearGradient>
      </defs>

      {/* round symbol. The white parts are cut out (mask), so the logo works on any background */}
      <mask id={`${id}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="685" height="700">
        <rect width="685" height="700" fill="#fff" />
        {/* space that shapes the two hands */}
        <path d="M293 205 C283 300 262 400 238 455 C222 495 202 535 178 580 L178 700 L504 700 L504 580 C480 535 460 495 444 455 C420 400 399 300 389 205 Z" fill="#000" />
        {/* the dot of the "i" */}
        <circle cx="341" cy="147" r="42" fill="#000" />
      </mask>
      <mask id={`${id}-slit`} maskUnits="userSpaceOnUse" x="0" y="0" width="685" height="700">
        <rect width="685" height="700" fill="#fff" />
        {/* the gap between the pressed hands */}
        <path d="M341 212 L341 522" stroke="#000" strokeWidth="8" strokeLinecap="round" />
      </mask>
      <g fill={`url(#${id}-mark)`}>
        {/* outer ring, open at the bottom */}
        <path d="M154.6 606.2 A325 325 0 1 1 527.4 606.2" fill="none" stroke={`url(#${id}-mark)`} strokeWidth="30" />
        {/* disc */}
        <circle cx="341" cy="340" r="282" mask={`url(#${id}-cut)`} />
        {/* folded hands (namaste) + base: the stem of the "i" */}
        <path d="M308 216 Q313 200 326 206 L356 206 Q369 200 374 216 C380 330 372 450 356 545 C362 592 400 630 442 666 Q341 690 240 666 C282 630 320 592 326 545 C310 450 302 330 308 216 Z" mask={`url(#${id}-slit)`} />
      </g>

      {variant !== "mark" && (
        <g fill={`url(#${id}-text)`}>
          {/* J */}
          <path d="M745 52 L935 52 L935 59 Q872 63 870 102 L870 560 C870 680 792 738 702 730 Q670 718 646 690 L655 682 Q690 712 730 706 C790 694 806 642 806 560 L806 102 Q804 63 745 59 Z" />
          {/* I */}
          <path d="M980 52 L1166 52 L1166 59 Q1106 63 1104 102 L1104 598 Q1106 637 1166 641 L1166 648 L980 648 L980 641 Q1042 637 1044 598 L1044 102 Q1042 63 980 59 Z" />
        </g>
      )}

      {variant === "full" && (
        <text
          x="590"
          y="838"
          textAnchor="middle"
          style={{ fill: "var(--logo-tagline, #231F20)" }}
          fontFamily='"Wix Madefor Text", "Segoe UI", Arial, sans-serif'
          fontSize="62"
          fontWeight="500"
          letterSpacing="15"
        >
          COMMUNITY CONVENIENCE
        </text>
      )}
    </svg>
  );
}
