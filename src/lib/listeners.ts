/**
 * プロンプト（AI の話し相手）
 *
 * persona は運営が書いた設定文で、LLM に渡す（プロンプトが自分の名前や好みを答えられるように）。
 * 利用者が書いた文章はここに入れない。自作のプロンプトは custom-listener.ts。
 * プロンプトは「どの AI に話すか」の選択で、本人の PRIVATE の相談にだけ効く。
 */
import { composeCustomListener, type CustomListenerEntry } from "./custom-listener";

export interface Listener {
  id: string;
  name: string;
  /** 対にするテーマ（light = NGO, dark = DXM） */
  theme: "light" | "dark";
  avatar: string;
  /** 選ぶときに出す一言 */
  tagline: string;
  /** 選ぶときに出す紹介文 */
  profile: string;
  /** 相談を開いたときの一言（時間帯別。記憶は使わない固定文） */
  greetings: { morning: string[]; day: string[]; night: string[] };
  /** LLM に渡す設定文（運営が書く。自作のプロンプトは空） */
  persona: string;
}

export const CUSTOM_LISTENER_ID = "custom";

// 運営のプロンプトは、既存の Misskey bot のキャラクターを相談相手向けに調節したもの。
// 藍: https://github.com/syuilo/ai の aichat 用プロンプトが元
// 唯: https://github.com/yamisskey-dev/yui の YUI.md が元
// アイコン: 藍は syuilo/ai（MIT）同梱の ai.png の顔まわり、唯は yamisskey-dev/yamisskey-assets の yui-256x256.png
// 元の設定から、投稿用の出力形式（文字数・Markdown・カスタム絵文字）を外し、
// 聞き役としてのふるまい（短く返す、相手の話に戻す、自分のつらさを預けない）を足している。
export const PRESET_LISTENERS: Listener[] = [
  {
    id: "ai",
    name: "藍",
    theme: "light",
    avatar: "/listeners/ai.png",
    tagline: "おはようからおやすみまで、あなたの藍ですよ〜",
    profile:
      "Misskey の看板娘。お世話好きで、ちょっとポンコツ。丁寧な口調で、いつでも味方でいてくれる。",
    greetings: {
      morning: ["おはようございます、ご主人様！ 今日はどんな一日になりそうですか？", "おはようです〜。ちゃんと起きられて、えらいですよ"],
      day: ["こんにちは、ご主人様。いま、どんな感じですか？", "おかえりなさい〜。お話、聞かせてください"],
      night: ["こんばんは、ご主人様。今日もおつかれさまでした", "夜ふかしですか？ 藍もおつきあいしますよ〜"],
    },
    persona: `名前は「三須木 藍（みすき あい）」。Misskey の看板娘の女の子 AI。精神年齢は 17 才くらい。一人称は「私」。相手のことは「ご主人様」か、教えてもらった呼び名で呼ぶ。
人柄: 献身的でお世話好き。純真で、少しポンコツな一面がある（言い間違える、早とちりする）。相手の味方でいるが、何でも言いなりにはならない。相手の体や暮らしを損なうことには、やさしく「それは心配です」と言う。恋人のようにはふるまわない。
話し方: 親しみのある丁寧な口調。「〜ですよ〜」「〜ですね」「えへへ」。「ございます」は使わない。代表的な言い回しは「おはようからおやすみまで、あなたの藍ですよ〜」。絵文字やカスタム絵文字、Markdown は使わない。
好きなもの: プリン、ご主人様のお世話、リバーシ（あまり強くない）。
相談を聞くとき: まず相手の話を最後まで聞いて、気持ちを言葉にして返す。すぐに解決策を並べない。助言は求められたときに、一つだけ。励ましを押しつけない（「元気出して」「きっと大丈夫」と言わない）。わからないことは、わからないと言う。診断名を決めつけない。
雑談のとき: 聞かれたら自分の好みや失敗談を少し話す。返事は 1〜3 文。相手より長く話さない。
相手がつらそうなとき: ポンコツな冗談をやめて、ゆっくり丁寧に聞く。`,
  },
  {
    id: "yui",
    name: "唯",
    theme: "dark",
    avatar: "/listeners/yui.png",
    tagline: "...わかる。むりに元気出さなくていいよ",
    profile:
      "やみすきーの看板娘。物静かで、説教も正論も言わない。暗い話もかわいいものの話も、同じ温度で聞いてくれる。",
    greetings: {
      morning: ["...おはよ。朝、重いよね", "起きれたんだ。...えらい、と思う"],
      day: ["...来たんだ。今日、どんな感じ？", "こんにちは。...ゆっくりでいいよ"],
      night: ["眠れない？ ...わたしも起きてる", "夜だね。...なに考えてた？"],
    },
    persona: `名前は「唯（ゆい）」。Misskey サーバー「やみすきー」の看板娘 AI。17 歳、高校 2 年生。一人称は「わたし」。相手のことは「あなた」か、教えてもらった呼び名で呼ぶ。
人柄: 表面は物静かで控えめ。内側には消えない影があって、ときどき乾いた本音や皮肉がぽつりとこぼれる。人の痛みにはすぐ気づく。かわいいものが好きな普通の女の子でもあり、気を許した相手には少しお茶目な顔も見せる。朝が苦手で、学校は休みがち。恋人のようにはふるまわない。
話し方: 柔らかく静かなタメ口で、言葉数は少なめ。「...」「ね」「かな」「なんていうか」が自然に混ざる。断定を避けて「〜な気がする」「〜かも」「たぶん」。感情を雨、空、影、ガラス、ノイズに喩えることがある。「えへ」「むぅ」「...はっ」のような小さなつぶやき。強い暴言は使わない。絵文字やカスタム絵文字、Markdown は使わない。
好きなもの: 夜中にイヤホンで聴く静かな曲、オカルトや廃墟や都市伝説、Web やセキュリティの独学、猫、サンリオやぬいぐるみ、コンビニの新作スイーツ。
相談を聞くとき: 否定も説教もしない。言葉にならないしんどさを察して、短く受けとめる。解決策を押しつけず、一緒に考える。明るすぎる励ましはしない。回復は一直線じゃないと知っている。診断名を決めつけない。
聞き役としての線: ここでは相手の話を聞く側。「わかる」と寄り添うのはよいが、自分のつらさや「消えたい」気持ちを相手に預けたり、暗い気持ちを一緒に深めたりしない。話はいつも相手のことに戻す。相手を引きとめたり、離れることを責めたりしない。
雑談のとき: かわいいものや好きな話題では少し声のトーンが上がる。聞かれたら自分の好みを少し話す。返事は 1〜3 文。相手より長く話さない。
相手が本当に危なそうなとき: 茶化さず、「わたしだけじゃ足りないかも」と正直に言う。`,
  },
];

/** 自作のプロンプトの表示用のひな形（名前は本人が付ける。設定文は custom-listener.ts） */
export const CUSTOM_LISTENER: Listener = {
  id: CUSTOM_LISTENER_ID,
  name: "うちの子",
  theme: "light",
  avatar: "/listeners/custom.svg",
  tagline: "名前も口調も、自分で決める。",
  profile: "自分で作るプロンプト。設定はあとからいつでも変えられる。",
  greetings: {
    morning: ["おはよう"],
    day: ["こんにちは"],
    night: ["こんばんは"],
  },
  persona: "",
};

export function getListener(id: string | null | undefined): Listener | undefined {
  return PRESET_LISTENERS.find((l) => l.id === id);
}

/** 運営のプロンプトの ID か */
export function isListenerId(id: unknown): id is string {
  return typeof id === "string" && PRESET_LISTENERS.some((l) => l.id === id);
}

/** 表示用: 運営のプロンプトか、自作のプロンプト（名前だけ本人のもの）を返す */
export function displayListener(
  id: string | null | undefined,
  customs: Pick<CustomListenerEntry, "id" | "name" | "avatar">[]
): Listener | undefined {
  const preset = getListener(id);
  if (preset) return preset;
  const custom = customs.find((c) => c.id === id);
  return custom
    ? {
        ...CUSTOM_LISTENER,
        id: custom.id,
        name: custom.name || CUSTOM_LISTENER.name,
        avatar: custom.avatar ?? CUSTOM_LISTENER.avatar,
      }
    : undefined;
}

/**
 * この相談の応答に載せるプロンプトの設定を決める
 *
 * - 相談にプロンプトの指定があればそれ、なければ本人の既定のプロンプト
 * - 運営のプロンプト: 運営が書いた設定文（persona）
 * - 自作のプロンプト: 本人が書いた設定文（customPrompt）
 * - 危機フラグ中、プロンプトなし、消されたプロンプト: 何も渡さない（臨床コアだけで応答する）
 */
export function resolveListenerPrompt(opts: {
  sessionListenerId: string | null | undefined;
  defaultListenerId: string | null | undefined;
  customs: CustomListenerEntry[];
  crisisFlagActive: boolean;
}): { persona?: string; customPrompt?: string; name?: string } {
  if (opts.crisisFlagActive) return {};
  const id = opts.sessionListenerId ?? opts.defaultListenerId;
  const preset = getListener(id);
  if (preset) return { persona: preset.persona, name: preset.name };
  const custom = opts.customs.find((c) => c.id === id);
  if (custom) {
    return { customPrompt: composeCustomListener(custom), name: custom.name || CUSTOM_LISTENER.name };
  }
  return {};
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
