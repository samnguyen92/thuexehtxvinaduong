import Image from "next/image";
import { HERO_PHOTO } from "@/lib/site-photos";

/** Nền đầu trang: ảnh phủ tối, mảng đỏ bên phải. Đặt trong section có `relative isolate overflow-hidden`. */
export function HeroBackdrop({ src = HERO_PHOTO }: { src?: string }) {
  const main = src === HERO_PHOTO;
  return (
    <>
      <div className="absolute inset-x-0 top-0 -z-10 h-[30rem] lg:h-full">
        {/* Ảnh trang trí, tạo bằng AI. */}
        <Image src={src} alt="" fill preload sizes="100vw" className={main ? "object-cover object-[20%_100%] lg:object-bottom" : "object-cover object-left"} />
        {/* Ảnh nơi đến chụp ban ngày nên phủ tối hơn để chữ trắng dễ đọc. */}
        <div className={`absolute inset-0 bg-linear-to-b to-brand-black ${main ? "from-brand-black/65 via-brand-black/10 lg:from-brand-black/50 lg:to-brand-black/40" : "from-brand-black/70 via-brand-black/40 lg:to-brand-black/50"}`} />
        <div className={`absolute inset-0 hidden bg-linear-to-r to-transparent lg:block ${main ? "from-brand-black/55 via-brand-black/10" : "from-brand-black/70 via-brand-black/35"}`} />
      </div>
      <div className="absolute inset-y-0 right-0 -z-10 hidden w-1/4 bg-primary [clip-path:polygon(45%_0,100%_0,100%_100%,0_100%)] lg:block" />
    </>
  );
}
