type IconProps = { className?: string; title?: string };

export function IconCrown({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <path
        fill="currentColor"
        d="M8 44h48l-4 10H12L8 44Zm4-6 8-18 8 10 8-14 8 14 8-10 8 18H12Z"
      />
      <circle cx="12" cy="20" r="3" fill="currentColor" />
      <circle cx="32" cy="12" r="3" fill="currentColor" />
      <circle cx="52" cy="20" r="3" fill="currentColor" />
    </svg>
  );
}

export function IconParliament({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <path
        fill="currentColor"
        d="M8 52h48v4H8v-4Zm6-6h8V28h-8v18Zm12 0h8V28h-8v18Zm12 0h8V28h-8v18Zm12 0h8V28h-8v18ZM10 24h44l-22-12L10 24Z"
      />
    </svg>
  );
}

export function IconGovernment({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <path
        fill="currentColor"
        d="M32 8 8 20v6h48v-6L32 8Zm-16 22h8v18h-8V30Zm12 0h8v18h-8V30Zm12 0h8v18h-8V30ZM8 52h48v4H8v-4Z"
      />
    </svg>
  );
}

export function IconGazette({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M14 8h36a4 4 0 0 1 4 4v40a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Zm5 9h26v4H19v-4Zm0 10h26v4H19v-4Zm0 10h18v4H19v-4Z"
      />
    </svg>
  );
}

/** Shared laurel branches framing institution emblems (mockup style). */
function LaurelWreath() {
  return (
    <g fill="currentColor">
      <path d="M12.5 42c-.2-9 3.4-17.2 9.8-22.2-1.8 4.2-2.2 8.6-1.1 12.8-2.8 2.4-5.6 5.6-8.7 9.4Zm3.2-14.8c1.6-1.1 3.3-.4 4.2 1.2-1.8.6-3.2 1.8-4.2 3.4-.2-1.6 0-3.1 0-4.6Zm-.6 7.2c1.5-1.2 3.2-.3 4.1 1.3-1.7.7-3.2 2-4.1 3.6v-4.9Zm1.2 7c1.4-1 3.1 0 3.8 1.5-1.5.8-2.9 2-3.8 3.5v-5Z" />
      <path d="M51.5 42c.2-9-3.4-17.2-9.8-22.2 1.8 4.2 2.2 8.6 1.1 12.8 2.8 2.4 5.6 5.6 8.7 9.4Zm-3.2-14.8c-1.6-1.1-3.3-.4-4.2 1.2 1.8.6 3.2 1.8 4.2 3.4.2-1.6 0-3.1 0-4.6Zm.6 7.2c-1.5-1.2-3.2-.3-4.1 1.3 1.7.7 3.2 2 4.1 3.6v-4.9Zm-1.2 7c-1.4-1-3.1 0-3.8 1.5 1.5.8 2.9 2 3.8 3.5v-5Z" />
    </g>
  );
}

export function IconHousehold({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <LaurelWreath />
      <path
        fill="currentColor"
        d="M21 34.8h22l-2.4 5.8H23.4L21 34.8Zm3.2-7 3.8-8.6 3.9 5.6L36 15.2l3.9 8.8 3.8-5.6 3.8 8.8H24.2Z"
      />
      <circle cx="24.2" cy="19.6" r="1.5" fill="currentColor" />
      <circle cx="32" cy="14" r="1.5" fill="currentColor" />
      <circle cx="39.8" cy="19.6" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconCommons({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <LaurelWreath />
      <path
        fill="currentColor"
        d="M25.2 16.8h13.6l-1.5 3.2H26.7l-1.5-3.2Zm1.8-4.4 2.2-4 2.7 2.8L36 9.6l2.2 4 2.2-1.8.7 4.2H26.9l.7-4.2 1.6 1.8Z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M23.2 22.2h17.6v19.2H23.2V22.2Zm2.8 2.1h2.1v14.2h-2.1V24.3Zm4.5 0h2.1v14.2h-2.1V24.3Zm4.5 0h2.1v14.2h-2.1V24.3Zm4.5 0h2.1v14.2h-2.1V24.3ZM24 27.6h16v1.6H24v-1.6Zm0 4.7h16v1.6H24v-1.6Zm0 4.7h16v1.6H24v-1.6Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        d="M23.2 23.4c-2.1 1.7-3 4.5-3.1 7.4M40.8 23.4c2.1 1.7 3 4.5 3.1 7.4"
      />
    </svg>
  );
}

export function IconForces({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <LaurelWreath />
      <path
        fill="currentColor"
        d="M27.4 15.4h9.2l-1.1 2.5h-7L27.4 15.4Zm1.4-3.7 1.7-3 2.2 2.1 2.2-3.1 1.7 3 1.6-1.3.5 3.2H29.3l.5-3.2 1.4 1.3Z"
      />
      <path
        fill="currentColor"
        d="m40.6 19.6 2.4 2.4-13.8 13.8-2.4-2.4 13.8-13.8Zm-17.2 0-2.4 2.4 13.8 13.8 2.4-2.4L23.4 19.6Zm2.2 17.2 2.2 2.2-7.2 7.2-2.7-.9.8-2.8 6.9-5.7Zm12.6 0-2.2 2.2 7.2 7.2 2.7-.9-.8-2.8-6.9-5.7Z"
      />
    </svg>
  );
}

export function IconForeign({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <LaurelWreath />
      <circle
        cx="32"
        cy="28.5"
        r="11.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        d="M20.8 28.5h22.4M32 17.3c4.6 4.6 4.6 17.8 0 22.4M32 17.3c-4.6 4.6-4.6 17.8 0 22.4M23.4 22.4c5.6 1.9 11.6 1.9 17.2 0M23.4 34.6c5.6-1.9 11.6-1.9 17.2 0"
      />
    </svg>
  );
}

export function IconCourts({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <LaurelWreath />
      <path
        fill="currentColor"
        d="M30.6 15.2h2.8v2.8h-2.8v-2.8Zm-10.2 4.6 3.8 1L22 29.6h-4.8l2.2-8.6Zm20.4 0-3.8 1L42 29.6h4.8l-2.2-8.6ZM15.8 31.2h7.4v1.9h-7.4v-1.9Zm17 0h7.4v1.9H32.8v-1.9ZM30.8 20.5h2.4v16.2h-2.4V20.5Zm-6.4 18h14.4v2.1H24.4v-2.1Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        d="m19.4 21.6-1.9 7M44.6 21.6l1.9 7"
      />
    </svg>
  );
}

export function IconYt({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M22 12.2s0-3.2-.4-4.7c-.2-.9-.9-1.5-1.7-1.7C18.4 5.4 12 5.4 12 5.4s-6.4 0-7.9.4c-.8.2-1.5.9-1.7 1.7C2 9 2 12.2 2 12.2s0 3.2.4 4.7c.2.9.9 1.5 1.7 1.7 1.5.4 7.9.4 7.9.4s6.4 0 7.9-.4c.8-.2 1.5-.9 1.7-1.7.4-1.5.4-4.7.4-4.7zM9.8 15.3V9.1l5.3 3.1-5.3 3.1z"
      />
    </svg>
  );
}

export function IconDiscord({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M19.3 5.2A16.5 16.5 0 0 0 15.2 4l-.2.4a14 14 0 0 1 3.3 1.3 12.8 12.8 0 0 0-12.6 0A14 14 0 0 1 9 4.4L8.8 4a16.5 16.5 0 0 0-4.1 1.2C2.3 9 1.6 12.7 2 16.4a16.7 16.7 0 0 0 5.1 2.6l.7-1.1a10.8 10.8 0 0 1-1.7-.8l.4-.3a11.7 11.7 0 0 0 10.2 0l.4.3c-.5.3-1.1.6-1.7.8l.7 1.1a16.7 16.7 0 0 0 5.1-2.6c.5-4.1-.5-7.7-2.3-11.2zM9.1 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm5.8 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"
      />
    </svg>
  );
}

export function IconBuilding({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M4 20h16v2H4v-2Zm2-2h3V9H6v9Zm5 0h3V9h-3v9Zm5 0h3V9h-3v9ZM5 7h14L12 2 5 7Z"
      />
    </svg>
  );
}

export function IconWiki({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M4.2 6.2h2.1l2.2 7.4L11 6.2h2l2.5 7.4 2.2-7.4h2.1L16.5 18h-2.1L12 10.2 9.6 18H7.5L4.2 6.2Zm-.7 12.3h17v1.5h-17v-1.5Z"
      />
    </svg>
  );
}
