/** The create-fs-app triangle (geometry and colours of src/app/icon0.svg), cropped to the mark. */
export default function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="126 106 260 268"
      aria-hidden="true"
      focusable="false"
    >
      <polygon points="140,360 372,360 256,280" fill="#2ec4b6" />
      <polygon points="256,120 140,360 256,280" fill="#c2a173" />
      <polygon points="256,120 372,360 256,280" fill="#ff7a52" />
      <g stroke="#0c0c0d" strokeLinejoin="round" strokeLinecap="round">
        <polygon points="256,120 140,360 372,360" fill="none" strokeWidth="16" />
        <path d="M256 120V280M140 360L256 280M372 360L256 280" strokeWidth="8" fill="none" />
      </g>
    </svg>
  );
}
