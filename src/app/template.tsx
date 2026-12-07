/** Re-mounts on every navigation, so each page fades and rises in (opacity + transform only). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
