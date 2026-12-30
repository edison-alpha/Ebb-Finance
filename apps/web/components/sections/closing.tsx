import { LiquidArt } from "@/components/art/art";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button } from "@/components/ui/primitives";
import { links } from "@/lib/site";

export function Closing() {
  return (
    <section className="grain relative isolate bg-ultra text-white">
      <TideEdge color="var(--color-ultra)" />
      <div className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(transparent_40%,#000_68%)] lg:[mask-image:linear-gradient(90deg,transparent_32%,#000_60%)]">
        <LiquidArt
          picture="wave"
          still="/art/wave.webp"
          alt=""
          start="top bottom"
          end="bottom bottom"
          className="absolute bottom-0 left-1/2 aspect-[1774/760] h-[62%] -translate-x-[72%] lg:h-full lg:-translate-x-[57%]"
        />
      </div>
      <div className="shell relative flex min-h-[760px] flex-col justify-start gap-8 pb-[320px] pt-24 lg:justify-center lg:py-24">
        <BlurText className="display max-w-[13ch] text-[clamp(44px,5.6vw,80px)]">The tide goes out every day. So can you.</BlurText>
        <p className="max-w-[31ch] text-[clamp(17px,1.4vw,20px)] font-light leading-[1.5] text-white/85">
          Sell a few demo shares and see how it feels. It takes a minute and no wallet.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button href={links.app} arrow>
            Try the demo
          </Button>
          <Button href={links.proof} variant="outline" className="backdrop-blur-md">
            Check the rules
          </Button>
        </div>
      </div>
    </section>
  );
}
