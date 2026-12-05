type IconProps = { className?: string };

function Icon({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" className={`icon${className ? ` ${className}` : ""}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      {children}
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return <Icon {...props}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Icon>;
}

export function ChevronDownIcon(props: IconProps) {
  return <Icon {...props}><path d="m6 9 6 6 6-6" /></Icon>;
}

export function ChartIcon(props: IconProps) {
  return <Icon {...props}><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></Icon>;
}

export function MapPinIcon(props: IconProps) {
  return <Icon {...props}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></Icon>;
}

export function PlugIcon(props: IconProps) {
  return <Icon {...props}><path d="M9 2v6" /><path d="M15 2v6" /><path d="M6 8h12v3a6 6 0 0 1-12 0V8Z" /><path d="M12 17v5" /></Icon>;
}

export function BookIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></Icon>;
}

export function RocketIcon(props: IconProps) {
  return <Icon {...props}><path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.8-.9.8-2.3-.1-3.1A2.2 2.2 0 0 0 5 15Z" /><path d="M12 15 9 12c1.5-4 4.5-8 11-9-1 6.5-5 9.5-9 11Z" /><path d="M9 12H5l2-4h4" /><path d="M12 15v4l4-2v-4" /></Icon>;
}

export function GridIcon(props: IconProps) {
  return <Icon {...props}><rect height="7" rx="1.5" width="7" x="3" y="3" /><rect height="7" rx="1.5" width="7" x="14" y="3" /><rect height="7" rx="1.5" width="7" x="3" y="14" /><rect height="7" rx="1.5" width="7" x="14" y="14" /></Icon>;
}

export function CopyIcon(props: IconProps) {
  return <Icon {...props}><rect height="13" rx="2" width="13" x="9" y="9" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Icon>;
}

export function CheckIcon(props: IconProps) {
  return <Icon {...props}><path d="m5 12 5 5L20 7" /></Icon>;
}

export function EyeIcon(props: IconProps) {
  return <Icon {...props}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Icon>;
}

export function EyeOffIcon(props: IconProps) {
  return <Icon {...props}><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.5 3.4M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m2 2 20 20" /></Icon>;
}

export function InfoIcon(props: IconProps) {
  return <svg aria-hidden="true" className={`icon${props.className ? ` ${props.className}` : ""}`} viewBox="0 0 24 24"><circle cx="12" cy="12" fill="currentColor" r="10" /><path d="M12 11v6M12 7.5v.01" stroke="#fff" strokeLinecap="round" strokeWidth="2.4" /></svg>;
}

export function ListIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 6h16M4 12h16M4 18h16" /></Icon>;
}

export function ListSortIcon(props: IconProps) {
  return <Icon {...props}><path d="M5 4v16M2 17l3 3 3-3" /><path d="M11 6h10M11 12h10M11 18h10" /></Icon>;
}
