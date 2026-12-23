"use client";

export const PICK_ROUTE_EVENT = "vd:pick-route";
export type PickRoute = { origin: string; destination: string };

/** Nút "Đặt xe" ở bảng giá: điền sẵn tuyến vào form trên cùng trang rồi cuộn tới form. */
export function BookRouteLink({ origin, destination, label, children }: PickRoute & { label: string; children: string }) {
  return (
    <a
      href="#dat-xe"
      aria-label={label}
      onClick={() => window.dispatchEvent(new CustomEvent<PickRoute>(PICK_ROUTE_EVENT, { detail: { origin, destination } }))}
      className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium whitespace-nowrap text-primary-foreground hover:bg-primary/90"
    >
      {children}
    </a>
  );
}
