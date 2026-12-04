import Image from "next/image";
import { isPetdexSprite, PETDEX_COLUMNS, PETDEX_ROWS } from "@/lib/petdex";

interface Props {
  src: string;
  /** 大きさや角丸はここで決める（例: "w-8 h-8 rounded-full"） */
  className?: string;
  /** next/image に渡す描画サイズ（ふつうの画像のとき） */
  size?: number;
}

/**
 * プロンプトのアイコン。
 * Petdex の画像はコマを並べた 1 枚なので、左上の 1 コマだけを切り出して見せる。
 */
export function ListenerAvatar({ src, className = "", size = 256 }: Props) {
  if (isPetdexSprite(src)) {
    return (
      <span
        aria-hidden="true"
        className={`block bg-no-repeat ${className}`}
        style={{
          backgroundImage: `url(${src})`,
          // 1 コマは縦長（192×208）。枠の高さに合わせ、横は中央に寄せる
          backgroundSize: `auto ${PETDEX_ROWS * 100}%`,
          backgroundPosition: `${-50 / (PETDEX_COLUMNS - 1)}% 0`,
          imageRendering: "pixelated",
        }}
      />
    );
  }
  return <Image src={src} alt="" width={size} height={size} className={`object-cover ${className}`} />;
}
