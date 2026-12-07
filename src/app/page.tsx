import Image from "next/image";

// Trang đặt xe cho khách sẽ làm ở giai đoạn 1.
export default function Home() {
  return (
    <main className="grid min-h-svh place-items-center bg-brand-black p-6 text-center text-white">
      <div>
        <Image src="/brand/logo-256.png" alt="HTX Vận tải Vinaduong" width={96} height={89} className="mx-auto rounded-xl bg-white p-2" priority />
        <h1 className="mt-6 font-heading text-3xl font-bold">Thuê xe đường dài Vinaduong</h1>
        <p className="mt-2 text-white/70">Trang đặt xe đang được xây dựng.</p>
      </div>
    </main>
  );
}
