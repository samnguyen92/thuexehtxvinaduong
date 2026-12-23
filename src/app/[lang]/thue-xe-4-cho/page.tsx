import type { Metadata } from "next";
import { isLocale } from "@/i18n";
import { VEHICLE_PAGES } from "@/lib/vehicle-pages";
import { VehicleLanding, vehicleMetadata } from "../vehicle-landing";

// Đổi giá trong quản trị gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

const info = VEHICLE_PAGES[0];

export async function generateMetadata({ params }: PageProps<"/[lang]/thue-xe-4-cho">): Promise<Metadata> {
  const { lang } = await params;
  return vehicleMetadata(info, isLocale(lang) ? lang : "vi");
}

export default async function Page({ params }: PageProps<"/[lang]/thue-xe-4-cho">) {
  const { lang } = await params;
  return <VehicleLanding info={info} lang={isLocale(lang) ? lang : "vi"} />;
}
