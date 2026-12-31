import { LiquidArt } from "@/components/art/art";
import { BlurText } from "@/components/motion/text";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button } from "@/components/ui/primitives";
import { links } from "@/lib/site";

export function Closing() {
  return (
    <section className="grain relative isolate bg-ultra text-white">
      <TideEdge color="var(--color-ultra)" />
      {/* The picture covers its box and keeps to the right, where the boat and the big wave are. */}
      <div className="absolute inset-x-0 bottom-0 h-[45%] overflow-hidden [container-type:size] [mask-image:linear-gradient(transparent,#000_10%)] lg:h-full">
        <LiquidArt
          picture="foot"
          still="/art/foot.webp"
          alt=""
          start="top bottom"
          end="bottom bottom"
          className="absolute bottom-0 right-0 aspect-[3/1] w-[max(100cqw,300cqh)]"
        />
      </div>
      <div className="shell relative flex min-h-[760px] flex-col justify-start gap-8 pb-[320px] pt-24 lg:min-h-[max(760px,33.4vw)] lg:justify-center lg:py-24">
        <BlurText className="display max-w-[13ch] text-[clamp(44px,5.6vw,80px)]">The tide goes out every day. So can you.</BlurText>
        <p className="max-w-[31ch] text-[clamp(17px,1.4vw,20px)] font-light leading-[1.5] text-white/85">
          Sell your first shares and see how it feels. It takes a minute and no wallet.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button href={links.app} arrow>
            Open the app
          </Button>
          <Button href={links.proof} variant="outline" className="backdrop-blur-md">
            Check the rules
          </Button>
        </div>
      </div>
    </section>
  );
}
