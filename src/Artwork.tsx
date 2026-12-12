// All decoration is local. Keep the middle quiet so text stays readable.
export function Waves() {
  return (
    <svg className="waves" viewBox="0 0 1440 330" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="river">
          <stop stopColor="#4b9aff" stopOpacity=".56"/>
          <stop offset=".18" stopColor="#658cff" stopOpacity=".33"/>
          <stop offset=".35" stopColor="#9aaaff" stopOpacity="0"/>
          <stop offset=".65" stopColor="#7ca5ff" stopOpacity="0"/>
          <stop offset=".82" stopColor="#6485ff" stopOpacity=".32"/>
          <stop offset="1" stopColor="#268bff" stopOpacity=".53"/>
        </linearGradient>
        <pattern id="dots" x="4" y="4" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill="#6290e0"/>
        </pattern>
        <mask id="fade"><rect width="1440" height="330" fill="url(#river)" /></mask>
      </defs>
      <rect width="1440" height="330" fill="url(#dots)" opacity=".74" mask="url(#fade)" />
      <g fill="none" stroke="url(#river)" strokeWidth="1.05">
        {Array.from({ length: 38 }, (_, n) => (
          <path key={n} d={`M-25 ${94 + n * 4.4}
            C148 ${65 + n * 6.2} 216 ${372 - n * 4.6} 550 ${286 - n * 2.3}
            S730 220 890 ${271 - n * 1.6}
            C1200 ${351 - n * 4.8} 1220 ${45 + n * 5.3} 1460 ${93 + n * 4.6}`}/>
        ))}
      </g>
    </svg>
  )
}

export function SolanaMark() {
  return <svg width="17" height="16" viewBox="0 0 22 18" aria-hidden="true">
    <defs><linearGradient id="sol" x1="0" x2=".33" y1="1" y2="0">
      <stop stopColor="#9149ff"/><stop offset=".5" stopColor="#627bfa"/><stop offset="1" stopColor="#15d8a2"/>
    </linearGradient></defs>
    <path fill="url(#sol)" d="M4 0h18l-4 4H0zm-4 7h18l4 4H4zm4 7h18l-4 4H0z"/>
  </svg>
}

export function SampleIcon() {
  return <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true">
    <defs>
      <linearGradient id="orbit" x2=".9" y2=".8">
        <stop stopColor="#90dcff"/><stop offset=".56" stopColor="#6e77fc"/><stop offset="1" stopColor="#5238dd"/>
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="24" fill="url(#orbit)"/>
    <g transform="rotate(-33 24 24)">
      <circle cx="24" cy="24" r="10.5" fill="white"/>
      <path d="M13 19.5C1 20 0 29.5 24 29.5S47 20 35 19.5" stroke="#6f73f8" strokeWidth="5" fill="none"/>
      <path d="M13 19C2 20 1 31 24 31S46 20 35 19" stroke="white" strokeWidth="2.5" fill="none"/>
    </g>
    <circle cx="15" cy="10" r="1.6" fill="white"/>
  </svg>
}
