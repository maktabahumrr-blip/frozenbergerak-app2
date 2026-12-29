import React from "react";
import { StoreConfig } from "../types";

interface FooterProps {
  config?: StoreConfig | null;
  compact?: boolean;
}

const SOCIAL_LINKS = [
  {
    name: "Facebook",
    href: "https://www.facebook.com/share/1ADwjSacNY/",
    icon: (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
        <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
      </svg>
    ),
  },
  {
    name: "Instagram",
    href: "https://www.instagram.com/frozenbergerak?gwpx=bmFtZXdteXV1dXFr",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="w-3.5 h-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    name: "Threads",
    href: "https://www.threads.com/@frozenbergerak",
    icon: (
      <svg viewBox="0 0 192 192" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
        <path d="M141.537 88.988a66.667 66.667 0 0 0-2.518-1.143c-1.482-27.307-16.403-42.94-41.457-43.1h-.34c-14.986 0-27.449 6.396-35.12 18.036l13.779 9.452c5.73-8.695 14.724-10.548 21.348-10.548h.229c8.249.053 14.474 2.452 18.503 7.129 2.932 3.405 4.893 8.111 5.864 14.05-7.314-1.243-15.224-1.626-23.68-1.14-23.82 1.371-39.134 15.264-38.105 34.568.522 9.792 5.4 18.216 13.735 23.719 7.047 4.652 16.124 6.927 25.557 6.412 12.458-.683 22.231-5.436 29.049-14.127 5.178-6.6 8.453-15.153 9.899-25.93 5.937 3.583 10.337 8.298 12.767 13.966 4.132 9.635 4.373 25.468-8.546 38.376-11.319 11.308-24.925 16.2-45.488 16.351-22.809-.169-40.06-7.484-51.275-21.742C35.236 139.966 29.808 120.682 29.605 96c.203-24.682 5.63-43.966 16.133-57.317C56.954 24.425 74.204 17.11 97.013 16.94c22.975.17 40.526 7.52 52.171 21.847 5.71 7.026 10.015 15.86 12.853 26.162l16.147-4.308c-3.44-12.68-8.853-23.606-16.219-32.668C147.036 9.607 125.202.195 97.07 0h-.113C68.882.195 47.292 9.643 32.788 28.08 19.882 44.485 13.224 67.315 13.001 95.932L13 96v.067c.224 28.617 6.882 51.447 19.788 67.854C47.292 182.358 68.882 191.806 96.957 192h.113c24.96-.173 42.554-6.708 57.048-21.19 18.963-18.945 18.392-42.692 12.142-57.27-4.484-10.454-13.033-18.945-24.723-24.552Zm-43.096 40.519c-10.44.588-21.286-4.098-21.82-14.135-.397-7.442 5.296-15.746 22.461-16.735 1.966-.113 3.895-.169 5.79-.169 6.235 0 12.068.606 17.371 1.765-1.978 24.702-13.58 28.713-23.802 29.274Z" />
      </svg>
    ),
  },
];

export const Footer: React.FC<FooterProps> = () => {
  return (
    <footer
      id="main-footer"
      className="bg-gradient-to-b from-[#E8F6FF] via-[#E0F2FE] to-[#BAE6FD] text-[#0C4A6E] py-3.5 border-t border-sky-200/80 mt-auto"
    >
      <div className="max-w-7xl mx-auto px-4 text-center space-y-2">
        <p className="text-[11px] font-semibold text-[#0C4A6E]">
          100% Halal • Simpan -18°C • 8 PG–10 MLM
        </p>
        <div className="flex items-center justify-center gap-2.5">
          {SOCIAL_LINKS.map((item) => (
            <a
              key={item.name}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={item.name}
              title={item.name}
              className="w-[30px] h-[30px] rounded-xl inline-flex items-center justify-center bg-white/75 border border-sky-300/60 text-[#0B3D91] shadow-xs hover:bg-white hover:border-[#3BA7F2] hover:text-[#0C4A6E] hover:scale-105 active:bg-white active:border-[#3BA7F2] active:scale-105 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3BA7F2]/60"
            >
              {item.icon}
            </a>
          ))}
        </div>
        <p className="text-[11px] font-medium text-[#0C4A6E]/75">
          © 2020 FrozenBergerak
        </p>
      </div>
    </footer>
  );
};
