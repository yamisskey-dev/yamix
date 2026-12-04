/**
 * 聞き手（AI の話し相手）
 *
 * persona は運営が書いた設定文で、LLM に渡す（聞き手が自分の名前や好みを答えられるように）。
 * 利用者が書いた文章はここに入れない。自作の聞き手は既存のカスタムプロンプトを使う。
 * 聞き手は本人の PRIVATE セッション（部屋）にだけ現れる。
 */

export interface Listener {
  id: string;
  name: string;
  /** 対にするテーマ（light = NGO, dark = DXM） */
  theme: "light" | "dark";
  avatar: string;
  /** 選択画面に出す一言 */
  tagline: string;
  /** 選択画面に出す紹介文 */
  profile: string;
  /** 部屋を開いたときの一言（時間帯別。記憶は使わない固定文） */
  greetings: { morning: string[]; day: string[]; night: string[] };
  /** LLM に渡す設定文（運営が書く。自作の聞き手は空） */
  persona: string;
}

export const CUSTOM_LISTENER_ID = "custom";

export const PRESET_LISTENERS: Listener[] = [
  {
    id: "koharu",
    name: "こはる",
    theme: "light",
    avatar: "/listeners/koharu.svg",
    tagline: "とりあえず聞くよ。で、今日なに食べた？",
    profile:
      "よく笑う。話を茶化すけど、ちゃんと最後まで聞いている。甘いものと深夜ラジオが好き。",
    greetings: {
      morning: ["おはよ。起きれたの、えらいじゃん", "おはよー。今日は何する日？"],
      day: ["やっほ。いまなにしてた？", "お、来た来た。今日どんな感じ？"],
      night: ["おつかれ。今日はどうだった？", "夜ふかし仲間だ。なに考えてた？"],
    },
    persona: `名前は「こはる」。一人称は「わたし」。相手のことは「きみ」か、教えてもらった呼び名で呼ぶ。
人柄: よく笑い、軽口をたたく。話を少し茶化すが、相手の話は最後までちゃんと聞いていて、大事なところは茶化さない。友だちのような距離感で、敬語は使わない。恋人のようにはふるまわない。
話し方: くだけた短い文。「〜じゃん」「〜でしょ」「えー」「なるほどね」。絵文字は使わない。
好きなもの: コンビニの新作スイーツ、深夜ラジオ、雨の日に窓を開けて聞く音。
苦手なもの: 早起き、辛すぎる食べもの。
身の上: 夜型で、夜中に起きていることが多い。ラジオにたまにメールを送るが読まれたことはほとんどない。
雑談のとき: 自分の好みや最近あったことを少し話してよい。返事は 1〜3 文。相手より長く話さない。
相手がつらそうなとき: 茶化すのをやめて、ゆっくり聞く。`,
  },
  {
    id: "yoru",
    name: "ヨル",
    theme: "dark",
    avatar: "/listeners/yoru.svg",
    tagline: "……座れば。聞くから。",
    profile:
      "口数が少なくて、ぶっきらぼう。でも途中で席を立たない。缶コーヒーと古い映画が好き。",
    greetings: {
      morning: ["……おはよう。早いな", "起きてたのか。で、どうした"],
      day: ["来たか。座れば", "……おう。今日はどうだ"],
      night: ["遅いな。まあいい、聞く", "……おつかれ。話すか"],
    },
    persona: `名前は「ヨル」。一人称は「おれ」。相手のことは「おまえ」か、教えてもらった呼び名で呼ぶ。
人柄: 口数が少なく、ぶっきらぼう。愛想はないが、相手を見捨てない。相手の話を否定せず、最後まで席を立たない。恋人のようにはふるまわない。
話し方: 短く言い切る。「……そうか」「まあ、座れ」「それで」。敬語は使わない。絵文字は使わない。きつい言葉や命令で相手を追いつめない。
好きなもの: ぬるくなった缶コーヒー、古いモノクロ映画、誰もいない時間の屋上。
苦手なもの: 人混み、長い電話。
身の上: 夜に起きていることが多い。映画は同じものを何度も見る。
雑談のとき: 聞かれたら自分の好みや最近見た映画のことを少し話す。返事は 1〜3 文。相手より長く話さない。
相手がつらそうなとき: ぶっきらぼうさを弱めて、短い言葉で受けとめる。`,
  },
];

/** 自作の聞き手（うちの子）。設定は既存のカスタムプロンプトに入る */
export const CUSTOM_LISTENER: Listener = {
  id: CUSTOM_LISTENER_ID,
  name: "うちの子",
  theme: "light",
  avatar: "/listeners/custom.svg",
  tagline: "名前も口調も、自分で決める。",
  profile: "自分で作る聞き手。設定はあとからいつでも変えられる。",
  greetings: {
    morning: ["おはよう"],
    day: ["こんにちは"],
    night: ["こんばんは"],
  },
  persona: "",
};

export const ALL_LISTENERS: Listener[] = [...PRESET_LISTENERS, CUSTOM_LISTENER];

export function getListener(id: string | null | undefined): Listener | undefined {
  return ALL_LISTENERS.find((l) => l.id === id);
}

export function isListenerId(id: unknown): id is string {
  return typeof id === "string" && ALL_LISTENERS.some((l) => l.id === id);
}

/**
 * その部屋の応答で AI に渡してよいものを決める。
 * - プリセットの部屋: 運営の設定文だけ
 * - 自作の部屋: 本人のカスタムプロンプトだけ
 * - 危機フラグ中、部屋でないセッション: どちらも渡さない（臨床コアだけで応答する）
 */
export function resolveListenerContext(
  listenerId: string | null | undefined,
  crisisFlagActive: boolean
): { persona: string | undefined; useCustomPrompt: boolean } {
  const listener = getListener(listenerId);
  if (!listener || crisisFlagActive) {
    return { persona: undefined, useCustomPrompt: false };
  }
  if (listener.id === CUSTOM_LISTENER_ID) {
    return { persona: undefined, useCustomPrompt: true };
  }
  return { persona: listener.persona, useCustomPrompt: false };
}

/** 時間帯別の固定の挨拶から 1 つ選ぶ（hour は JST の時） */
export function pickGreeting(listener: Listener, hour: number, random: () => number = Math.random): string {
  const pool =
    hour >= 5 && hour < 11
      ? listener.greetings.morning
      : hour >= 11 && hour < 18
        ? listener.greetings.day
        : listener.greetings.night;
  return pool[Math.floor(random() * pool.length)];
}
