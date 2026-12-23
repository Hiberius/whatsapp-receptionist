/** A desk bell inside a message: the front desk, on WhatsApp. */
export function Mark({ size = 28 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 6h40a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H30L16 62V52h-4a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8z"
      />
      <path
        className="mark-bell"
        fill="var(--mark-bell, #f6f4f1)"
        d="M17 36a15 15 0 0 1 30 0zM14 39h36v4H14z"
      />
      <path fill="#d12d6c" d="M27 13h10v4h-3v4h-4v-4h-3z" />
    </svg>
  );
}
