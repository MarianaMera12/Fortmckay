import Image from "next/image";
import Link from "next/link";

const SERVICES = [
  {
    id: "golf",
    title: "Indoor Golf Experience",
    category: "Simulator & Tee Times",
    description: "Practice your swing year-round. Book a 90-minute or 3-hour simulator session for up to four players.",
    note: "Choose a 9-hole or 18-hole session",
    action: "Reserve a Golf Bay",
    image: "/golf_image.jpeg",
    imagePosition: "object-[60%_center]",
    sectionSpacing: "pt-52",
    headingAlignment: "",
    categoryColor: "bg-blue",
    actionColor: "text-[#3e6278]",
  },
  {
    id: "gym",
    title: "Fitness Centre",
    category: "Gym & Group Classes",
    description: "Stay active with gym access and group fitness classes. Check the weekly schedule and reserve your spot online.",
    note: "No account needed to reserve a class",
    action: "Enter Fitness Portal",
    image: "/gym_image.jpeg",
    imagePosition: "object-[68%_center]",
    sectionSpacing: "pt-14",
    headingAlignment: "md:items-end md:text-right",
    categoryColor: "bg-gold",
    actionColor: "text-[#705b2c]",
  },
] as const;

export default function PublicPortalPage() {
  return (
    <div className="relative bg-sidebar text-white">
      {/* No bar: the logo floats over both photos. The wrapper ignores clicks so it never covers the sections. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center bg-gradient-to-b from-black via-black/60 to-transparent px-4 pb-10 pt-16 sm:pt-6">
        <Link href="/" className="pointer-events-auto w-fit rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          <Image
            src="/logo.png"
            alt="Fort McKay First Nation"
            width={447}
            height={144}
            priority
            className="h-auto w-60 sm:w-80"
          />
        </Link>
        <Link
          href="/login"
          className="pointer-events-auto absolute right-4 top-4 inline-flex min-h-11 items-center text-sm text-white/85 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-8 sm:top-6"
        >
          Staff Login
        </Link>
      </header>

      <main className="grid md:grid-cols-2">
        <h1 className="sr-only">Fort McKay First Nation Recreation</h1>
        {SERVICES.map((service) => (
          <section
            key={service.id}
            aria-labelledby={`${service.id}-title`}
            className={`relative isolate grid min-h-[29rem] grid-rows-[auto_auto_1fr_auto] px-[clamp(1.5rem,4.7vw,5.5rem)] pb-12 md:min-h-svh md:pb-[clamp(3rem,20svh,11rem)] md:pt-[max(6.75rem,22svh)] ${service.sectionSpacing}`}
          >
            <Image
              src={service.image}
              alt=""
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className={`-z-20 object-cover ${service.imagePosition}`}
            />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/85 via-black/70 to-black/80" />

            <div className={`flex flex-col items-start gap-4 ${service.headingAlignment}`}>
              <h2
                id={`${service.id}-title`}
                className="font-display text-[clamp(1.9rem,3.5vw,3.75rem)] font-semibold leading-tight"
              >
                {service.title}
              </h2>
              <p className={`rounded-full px-5 py-1 text-xs font-medium text-ink ${service.categoryColor}`}>
                {service.category}
              </p>
            </div>
            <p className="mt-[clamp(1.25rem,4.8svh,3rem)] max-w-xl text-[clamp(0.94rem,1.45vw,1.125rem)] leading-snug text-white/95">
              {service.description}
            </p>
            <p className="mt-[clamp(1.5rem,7svh,4rem)] text-center text-sm text-white/90">
              {service.note}
            </p>
            <Link
              href={`/${service.id}`}
              className={`mt-8 inline-flex min-h-11 w-full max-w-[28rem] items-center justify-center justify-self-center rounded-xl bg-white px-4 py-2.5 text-center text-base font-semibold transition-colors hover:bg-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${service.actionColor}`}
            >
              {service.action}
            </Link>
          </section>
        ))}
      </main>
    </div>
  );
}
