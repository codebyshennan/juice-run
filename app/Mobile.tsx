import { useRef, useEffect, type ReactNode } from "react";
export function Sheet({
  title,
  close,
  label,
  children,
}: {
  title: string;
  close: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheetTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheetBody">
        <div className="row sheetTitle">
          <h2 id="sheetTitle">{title}</h2>
          <button aria-label={label} onClick={close}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
const paths = [
  "M4 7h16l-2 14H6L4 7ZM9 7V5a3 3 0 0 1 6 0v2",
  "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2",
  "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm5-3a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 4 5v2",
  "M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm6 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
];
export function Tabs({
  labels,
  tab,
  setTab,
}: {
  labels: string[];
  tab: number;
  setTab: (v: number) => void;
}) {
  return (
    <nav className="tabs">
      {labels.map((label, i) => (
        <button
          key={i}
          aria-current={tab === i ? "page" : undefined}
          onClick={() => setTab(i)}
        >
          <svg
            aria-hidden="true"
            width="23"
            height="23"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d={paths[i]} />
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
export function Illustration({ smoothie }: { smoothie: boolean }) {
  return (
    <svg className="fruitArt" viewBox="0 0 132 140" aria-hidden="true">
      <circle cx="72" cy="77" r="54" fill="#fff" opacity=".38" />
      <ellipse cx="69" cy="121" rx="48" ry="6" fill="#17382e" opacity=".13" />
      <g
        stroke="#143f34"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {smoothie ? (
          <g transform="rotate(10 70 76)">
            <path d="M74 48V12h23" fill="none" strokeWidth="9" />
            <path
              d="M74 48V12h23"
              fill="none"
              stroke="#ff804e"
              strokeWidth="4"
            />
            <path d="M38 50C42 15 94 15 98 50" fill="#fff7ea" />
            <path
              d="M39 51q6-19 24-14t34 14l-8 66q-20 7-42 0Z"
              fill="#ef7995"
            />
            <path
              d="M46 66q15 9 28 1t18-1l-4 49q-20 6-39 0Z"
              fill="#ce537f"
              stroke="none"
            />
            <rect x="33" y="48" width="70" height="9" rx="4" fill="#fff5cd" />
            <path d="M51 64l4 39" stroke="#ffccda" strokeWidth="5" />
            <circle cx="71" cy="84" r="15" fill="#fff5cd" />
            <path d="M65 85q3-8 12-7-1 9-10 11Z" fill="#9ada6c" />
            <path
              d="M47 32q-17-16-26-5 10 18 26 5m-3-2q-12-24 3-26 7 8-3 26"
              fill="#7ed584"
            />
            <circle cx="103" cy="107" r="11" fill="#7275c6" />
            <circle cx="88" cy="115" r="10" fill="#9793ed" />
            <path d="m99 102 4 2 3-4m-22 12 4-2 3 3" fill="none" />
          </g>
        ) : (
          <g>
            <path
              d="M21 71Q-2 32 8 21q31 7 31 42M24 58Q7 35 9 25m25 40Q17 19 36 10q17 17 7 50"
              fill="#61b879"
            />
            <path
              d="M17 73q2-23 37-30 33 14 32 49-2 32-39 29Q7 114 17 73Z"
              fill="#81c85e"
            />
            <path d="M19 70q7-24 35-27 14 3 24 21-35-10-59 6Z" fill="#fffaeb" />
            <path d="m43 54-6-29-18-6" fill="none" strokeWidth="8" />
            <path
              d="m43 54-6-29-18-6"
              stroke="#ff874b"
              strokeWidth="3.5"
              fill="none"
            />
            <path
              d="M28 79q-2 11 5 20"
              stroke="#dbfb90"
              strokeWidth="6"
              fill="none"
            />
            <g transform="rotate(-28 88 93)">
              <path d="M52 87q1 37 33 39 33 1 38-39Z" fill="#ac7046" />
              <ellipse cx="87" cy="86" rx="36" ry="21" fill="#fffbea" />
              <ellipse cx="87" cy="86" rx="24" ry="12" fill="#b2e8ce" />
              <path d="M76 84q6-6 18-4" stroke="white" fill="none" />
            </g>
          </g>
        )}
        <path d="M110 33v14m-7-7h14M17 91v10m-5-5h10" fill="none" />
      </g>
    </svg>
  );
}
