import StarSeaHero from "@/components/StarSeaHero";

export default function Home() {
  return (
    <main>
      <StarSeaHero />
      <section id="explore" className="min-h-[55vh] bg-[#05080f] px-6 py-24 text-center text-white/65">
        <p className="text-xs uppercase tracking-[0.28em]">Standalone preview</p>
        <h2 className="mt-5 font-display text-4xl italic text-white">
          The ocean keeps the sky.
        </h2>
        <p className="mx-auto mt-8 max-w-3xl text-sm md:text-base leading-relaxed text-white/60">
          Demo notice — This project is my attempt, built with the help of AI, to recreate a starry-sky
          scene and see how far AI can take such an image. I asked the AI to stay as close to reality as
          it could, but I lack both the expertise and the time to verify the result, so what you see here
          does not represent the real night sky. Several details, twinkling in particular, are artistic
          inventions rather than astronomical phenomena. Please treat it as a visual demo, not as
          astronomy education or a factual reference.
        </p>
        <p className="mx-auto mt-5 max-w-3xl text-sm md:text-base leading-relaxed text-white/45">
          效果展示说明 · 本项目是我借助 AI 完成的一次星空画面复刻尝试，目的是看看 AI 能把这样的画面做到什么程度。制作过程中我要求 AI 尽量做真，但我本人没有足够的专业知识和时间，无法对结果做出可靠的校验，所以这个画面并不反映真实星空的情况——包括星星的闪烁在内，不少细节属于艺术化处理，与真实的天文现象无关。请把它当作一次「效果展示」来观看，不要当作天文科普或事实性资料使用。
        </p>
      </section>
    </main>
  );
}
