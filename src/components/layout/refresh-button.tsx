"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function RefreshButton({
  label = "Tải lại hàng chờ",
}: {
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="button secondary"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "Đang tải lại…" : label}
    </button>
  );
}
