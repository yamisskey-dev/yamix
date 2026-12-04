"use client";

import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { ListenerAvatar } from "@/components/ListenerAvatar";
import { petdexApi } from "@/lib/api-client";
import { clientLogger } from "@/lib/client-logger";
import type { PetdexPet } from "@/lib/petdex";

interface Props {
  onPick: (pet: PetdexPet) => void;
  onClose: () => void;
}

/** Petdex（https://petdex.dev）からアイコンを選ぶ */
export function PetdexPicker({ onPick, onClose }: Props) {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [pets, setPets] = useState<PetdexPet[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = async (q: string, cursor: number) => {
    setIsLoading(true);
    setFailed(false);
    try {
      const result = await petdexApi.search(q, cursor);
      setPets((prev) => (cursor === 0 ? result.pets : [...prev, ...result.pets]));
      setNextCursor(result.nextCursor);
    } catch (err) {
      clientLogger.error("Petdex search error:", err);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(query, 0);
  }, [query]);

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="petdex-picker-title">
      <div className="modal-box max-w-2xl shadow-soft glass-card-enhanced border border-base-content/10">
        <h3 id="petdex-picker-title" className="font-bold text-base">アイコンを選ぶ</h3>
        <p className="text-xs text-base-content/50 mt-1">
          <a href="https://petdex.dev" target="_blank" rel="noopener noreferrer" className="link">Petdex</a>{" "}
          に投稿されたドット絵です。画像は Petdex から直接読み込まれます。
        </p>
        <form
          className="flex gap-2 mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(input.trim());
          }}
        >
          <input
            type="search"
            className="input input-sm w-full"
            placeholder="名前や特徴でさがす（英語が見つかりやすい。例: cat）"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary" disabled={isLoading}>さがす</button>
        </form>

        <div className="mt-3 max-h-[50vh] overflow-y-auto">
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {pets.map((pet) => (
              <button
                key={pet.slug}
                type="button"
                className="flex flex-col items-stretch gap-1 p-1.5 rounded-lg bg-base-200 hover:bg-base-300 transition-colors"
                onClick={() => onPick(pet)}
              >
                <ListenerAvatar src={pet.sprite} className="w-full aspect-square rounded-md bg-base-300" />
                <span className="text-[11px] truncate">{pet.name}</span>
              </button>
            ))}
          </div>
          {failed && <p className="text-sm text-base-content/60 py-4 text-center">いまは Petdex から読み込めませんでした。</p>}
          {!isLoading && !failed && pets.length === 0 && (
            <p className="text-sm text-base-content/40 py-4 text-center">見つかりませんでした</p>
          )}
          <div className="flex justify-center py-3">
            {isLoading ? (
              <LoadingSpinner size="sm" />
            ) : (
              nextCursor !== null && pets.length > 0 && (
                <button className="btn btn-sm btn-ghost" onClick={() => load(query, nextCursor)}>もっと見る</button>
              )
            )}
          </div>
        </div>

        <div className="modal-action">
          <button className="btn btn-sm" onClick={onClose}>閉じる</button>
        </div>
      </div>
      <div className="modal-backdrop backdrop-blur-medium bg-black/50" onClick={onClose} aria-hidden="true" />
    </div>
  );
}
