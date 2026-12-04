import Image from "next/image";

interface Props {
  src: string;
  /** 大きさや角丸はここで決める（例: "w-8 h-8 rounded-full"） */
  className?: string;
  /** next/image に渡す描画サイズ（同梱の画像のとき） */
  size?: number;
}

/** プロンプトのアイコン。アップロードされた画像（data URL）は最適化を通さず、そのまま出す */
export function ListenerAvatar({ src, className = "", size = 256 }: Props) {
  if (src.startsWith("data:")) {
    return <img src={src} alt="" className={`object-cover ${className}`} />;
  }
  // アプリのアイコン（手裏剣）は、先が丸い枠で切れないよう少し内側に収める
  const fit = src === "/yamix-logo.svg" ? "object-contain p-[10%]" : "object-cover";
  return <Image src={src} alt="" width={size} height={size} className={`${fit} ${className}`} />;
}
