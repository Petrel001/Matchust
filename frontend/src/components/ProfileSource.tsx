export function ProfileSource({ sandbox }: { sandbox?: boolean | null }) {
  if (sandbox == null) return null;
  return (
    <span className="shrink-0 rounded bg-fill px-1.5 py-0.5 text-[11px] text-ink-2">
      {sandbox ? '示例名片' : '广场发布'}
    </span>
  );
}
