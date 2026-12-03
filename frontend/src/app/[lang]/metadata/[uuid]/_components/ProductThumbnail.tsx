import Image from "next/image";
import { getDictionary } from "@/app/[lang]/dictionaries";
import { isAllowedThumbnailUrl } from "@/lib/isAllowedThumbnailUrl";
import styles from "./ProductThumbnail.module.css";

export async function ProductThumbnail({
  thumbnailUrl,
}: {
  thumbnailUrl: string | null;
}) {
  if (!isAllowedThumbnailUrl(thumbnailUrl)) return null;
  const t = (await getDictionary()).productPage;
  return (
    <div className={styles.wrapper}>
      <Image
        src={thumbnailUrl}
        alt={t.thumbnailAlt}
        width={1}
        height={1}
        unoptimized={false}
        loading="eager"
        sizes="(max-width: 768px) 100vw, 345px"
        className={styles.image}
      />
    </div>
  );
}
