import { CRISIS_RESOURCES, EMERGENCY_NOTE } from "@/lib/crisis-resources";

/** 相談窓口の一覧（静的表示。AI の応答に依存しない） */
export function CrisisResources() {
  return (
    <div className="text-sm">
      <ul className="space-y-2">
        {CRISIS_RESOURCES.map((r) => (
          <li key={r.href}>
            <span className="font-medium">{r.name}</span>
            <span className="text-base-content/60">（{r.note}）</span>{" "}
            <a
              href={r.href}
              className="link link-primary"
              {...(r.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {r.label}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-base-content/70">{EMERGENCY_NOTE}</p>
    </div>
  );
}
