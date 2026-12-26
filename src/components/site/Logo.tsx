import logo from "@/assets/foxwood-logo-main.png";
import whiteLogo from "@/assets/foxwood-logo-white.png";

const ALT = "Foxwood Properties — Your gateway to prime deals";

/** `white` is for dark or green backgrounds only: it cannot be seen on white. */
export function Logo({ className = "", white = false, size = "h-9 sm:h-11 md:h-12" }: { className?: string; white?: boolean; size?: string }) {
  return (
    <span
      role="img"
      aria-label={ALT}
      className={`inline-flex items-center ${className}`}
    >
      <img
        src={white ? whiteLogo : logo}
        alt={ALT}
        className={`block ${size} w-auto max-w-[210px] sm:max-w-[270px] md:max-w-[320px] object-contain`}
        loading={white ? "lazy" : "eager"}
        decoding="async"
      />
    </span>
  );
}
