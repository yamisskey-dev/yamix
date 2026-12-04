"use client";

type SpinnerSize = "xs" | "sm" | "md" | "lg";

const sizeMap: Record<SpinnerSize, string> = {
  xs: "w-4 h-4",
  sm: "w-5 h-5",
  md: "w-8 h-8",
  lg: "w-10 h-10",
};

interface Props {
  /** Size of the spinner */
  size?: SpinnerSize;
  /** Optional message to display below the spinner */
  text?: string;
  /** Additional CSS classes */
  className?: string;
  /** Use inline style (no wrapper, no text) */
  inline?: boolean;
}

/**
 * ローディング表示。Yamix のアイコン（手裏剣）が回る
 */
export function LoadingSpinner({ size = "md", text, className = "", inline = false }: Props) {
  const spinner = (
    // 同梱の SVG をそのまま回すだけなので、next/image の最適化は通さない
    <img
      src="/yamix-logo.svg"
      alt=""
      role="status"
      aria-label="読み込み中"
      className={`${sizeMap[size]} animate-spin`}
      style={{ animationDuration: "1.2s" }}
    />
  );

  if (inline) {
    return <span className={`inline-block ${className}`}>{spinner}</span>;
  }

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      {spinner}
      {text && <span className="text-sm text-base-content/60">{text}</span>}
    </div>
  );
}
