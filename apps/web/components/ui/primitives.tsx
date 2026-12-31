import type { ReactNode } from "react";
import { BlurText } from "@/components/motion/text";
import { ArrowIcon } from "@/components/icons/brand";
import { LiveMark } from "@/components/icons/live-mark";

const variants = {
  white: "btn-white bg-white text-brand hover:bg-[#e8e6ff]",
  outline: "btn-glass bg-white/10 text-white hover:bg-white/20",
  dark: "btn-paper bg-white text-ink hover:bg-[#f9f8ff]",
};

type ButtonProps = {
  href: string;
  variant?: keyof typeof variants;
  size?: "sm" | "md";
  arrow?: boolean;
  className?: string;
  children: ReactNode;
};

export function Button({ href, variant = "white", size = "md", arrow, className = "", children }: ButtonProps) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      {...(external && { target: "_blank", rel: "noreferrer" })}
      className={`btn group/btn inline-flex min-h-[46px] items-center justify-center gap-2.5 whitespace-nowrap rounded-control px-[22px] font-medium ${size === "sm" ? "text-[14px]" : "text-[16px]"} ${variants[variant]} ${className}`}
    >
      {children}
      {arrow && <ArrowIcon />}
    </a>
  );
}

type SectionHeaderProps = { title: ReactNode; body: ReactNode; tone?: "light" | "dark" };

export function SectionHeader({ title, body, tone = "dark" }: SectionHeaderProps) {
  const light = tone === "light";
  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
      <div className="lg:max-w-[760px]">
        <BlurText className={`display text-[clamp(38px,4.45vw,64px)] ${light ? "text-white" : "text-text"}`}>{title}</BlurText>
      </div>
      <p className={`max-w-[46ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] lg:w-[420px] ${light ? "text-white/70" : "text-muted"}`}>
        {body}
      </p>
    </div>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="flex items-center gap-3 text-white">
      <LiveMark size={size} />
      <span className="text-[22px] tracking-[-0.05em]">Ebb Finance</span>
    </span>
  );
}

export function Dot({ className = "bg-aqua" }: { className?: string }) {
  return (
    <span className="relative flex size-1.5 shrink-0">
      <span className={`absolute inset-0 animate-ping rounded-full opacity-60 [animation-duration:2.4s] ${className}`} />
      <span className={`relative size-1.5 rounded-full ${className}`} />
    </span>
  );
}
