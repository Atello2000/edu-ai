/** Un livre ouvert (jàng : apprendre) et une gélule. */
export default function Logo({ size = 32 }) {
  return (
    <span className="jlogo">
      <svg className="jlogo-spark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 11.5C19 6.5 11 5.5 3 7.5V37C11 35 19 36 24 41z" fill="#2563eb"/>
        <path d="M24 11.5C29 6.5 37 5.5 45 7.5V37C37 35 29 36 24 41z" fill="#d4a94c"/>
        <g transform="rotate(-38 24 23.5)">
          <rect x="9.5" y="16.5" width="29" height="14" rx="7" fill="#fff"/>
        <path d="M24 16.5h7.5a7 7 0 0 1 0 14H24z" fill="#7c3aed"/>
        
        </g>
      </svg>
      <span className="jlogo-word">jang<em>pharma</em></span>
    </span>
  );
}
