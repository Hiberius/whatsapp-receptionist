import type { SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

/** One 20px grid, one stroke, square corners. Decorative: the label sits next to them. */
function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** The bell on the front desk. */
export function DeskIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 13.5a6.5 6.5 0 0 1 13 0zM2 16.5h16M10 7V4.5M8 4.5h4" />
    </Icon>
  );
}

export function ConversationsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 3.5h11v7.5H7L4 13.5V11H2.5zM16 7h1.5v7.5H16V17l-3-2.5H9" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 4.5h14V17H3zM3 8.5h14M6.5 2.5v3.5M13.5 2.5v3.5M7 12.5l2 2 4-4" />
    </Icon>
  );
}

/** What the assistant has been told: a card with notes. */
export function KnowledgeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 5.5C8.5 4 5.5 3.5 2.5 4v12c3-.5 6 0 7.5 1.5 1.5-1.5 4.5-2 7.5-1.5V4c-3-.5-6 0-7.5 1.5zM10 5.5V17.5" />
    </Icon>
  );
}

export function BillingIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 2.5h12v15l-2.4-1.5-1.8 1.5-1.8-1.5-1.8 1.5-1.8-1.5L4 17.5zM7 6.5h6M7 10h6" />
    </Icon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 6h7.5M14.5 6H17M3 14h2.5M9.5 14H17" />
      <circle cx="12.5" cy="6" r="2" />
      <circle cx="7.5" cy="14" r="2" />
    </Icon>
  );
}
