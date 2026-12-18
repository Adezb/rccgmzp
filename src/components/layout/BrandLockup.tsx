import Image from "next/image";

interface BrandLockupProps {
  variant: "header" | "drawer" | "footer";
  priority?: boolean;
}

const VARIANT_STYLES = {
  header: {
    container: "gap-2 sm:gap-2.5 xl:gap-3",
    crest: "h-11 w-11 lg:h-10 lg:w-10 xl:h-12 xl:w-12",
    mountain: "h-3.5 w-auto -mb-0.5 xl:h-[18px]",
    title: "text-base sm:text-lg lg:text-[17px] xl:text-[19px]",
    subtitle: "text-[9px] sm:text-[9.5px] xl:text-[10.5px] tracking-[0.12em] xl:tracking-[0.14em]",
  },
  drawer: {
    container: "gap-2",
    crest: "h-10 w-10",
    mountain: "h-3.5 w-auto -mb-0.5",
    title: "text-base",
    subtitle: "text-[9px] tracking-[0.12em]",
  },
  footer: {
    container: "gap-2.5 sm:gap-3",
    crest: "h-12 w-12 sm:h-14 sm:w-14",
    mountain: "h-4 w-auto -mb-0.5 sm:h-5",
    title: "text-lg sm:text-xl",
    subtitle: "text-[9.5px] sm:text-[10.5px] tracking-[0.14em]",
  },
} as const;

export function BrandLockup({ variant, priority = false }: BrandLockupProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <span className={`inline-flex shrink-0 items-center ${styles.container}`}>
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ${styles.crest}`}
      >
        <Image
          src="/images/rccg-site-icon.png"
          alt=""
          width={300}
          height={300}
          priority={priority}
          loading={priority ? undefined : "eager"}
          unoptimized
          className="size-full rounded-full object-contain"
        />
      </span>

      <span className="flex flex-col items-center text-center">
        <Image
          src="/images/mount-zion-mark.svg"
          alt=""
          aria-hidden="true"
          width={123}
          height={64}
          priority={priority}
          loading={priority ? undefined : "eager"}
          unoptimized
          className={styles.mountain}
        />
        <span
          className={`font-display whitespace-nowrap font-bold leading-tight text-white ${styles.title}`}
        >
          Mount Zion Parish
        </span>
        <span
          className={`mt-0.5 whitespace-nowrap font-semibold uppercase text-[#E2B33C] ${styles.subtitle}`}
        >
          AREA 15 · ZONE 3 · LP 44
        </span>
      </span>
    </span>
  );
}
