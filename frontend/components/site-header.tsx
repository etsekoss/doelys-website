"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Content } from "@/content";
import type { NavigationLink } from "@/lib/navigation";
import { Icon } from "./icon";
import { LanguageSwitch, type LanguageTarget } from "./language-switch";

type Props = {
  home: string;
  links: NavigationLink[];
  company: { label: string; links: NavigationLink[] };
  labels: Content["navigation"];
  signature: string;
  otherLanguage: LanguageTarget;
  contactHref: string;
  initialTheme: "light" | "dark";
};

export function SiteHeader({ home, links, company, labels, signature, otherLanguage, contactHref, initialTheme }: Props) {
  const menu = useRef<HTMLDialogElement>(null);
  const header = useRef<HTMLElement>(null);
  const desktopCompany = useRef<HTMLDetailsElement>(null);
  const mobileCompany = useRef<HTMLDetailsElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<string>(initialTheme);
  const [section, setSection] = useState<string>();
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const sections = [...document.querySelectorAll<HTMLElement>("[data-section]")];
      const sectionAt = (y: number) => sections.findLast(element => {
        const { top, bottom } = element.getBoundingClientRect();
        return top <= y && bottom > y;
      });
      setTheme(sectionAt(36)?.dataset.section ?? initialTheme);
      setSection(sectionAt(innerHeight / 2)?.id);
      setScrolled(scrollY > 20);
      const distance = document.documentElement.scrollHeight - innerHeight;
      if (progress.current) progress.current.style.transform = `scaleX(${scrollY / Math.max(1, distance)})`;
    };
    const schedule = () => { frame ||= requestAnimationFrame(read); };
    read();
    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener("resize", schedule, { signal });
    document.addEventListener("pointerdown", event => {
      if (desktopCompany.current && !desktopCompany.current.contains(event.target as Node)) desktopCompany.current.open = false;
    }, { signal });
    matchMedia("(min-width: 1101px)").addEventListener("change", event => {
      if (event.matches) menu.current?.close();
      if (desktopCompany.current) desktopCompany.current.open = false;
    }, { signal });
    header.current?.setAttribute("data-ready", "true");
    return () => { listeners.abort(); cancelAnimationFrame(frame); };
  }, [initialTheme]);

  const logo = <a className="logo" href={home} aria-label={labels.home}>DOELYS</a>;
  const current = (link: NavigationLink) => link.sectionId
    ? pathname === home && section === link.sectionId ? "location" as const : undefined
    : pathname === link.href ? "page" as const : undefined;
  const companyDisclosure = (mobile: boolean) => (
    <details
      className={mobile ? "mobile-company" : "nav-company"}
      ref={mobile ? mobileCompany : desktopCompany}
      onKeyDown={event => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault(); event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onBlur={event => {
        if (!mobile && !event.currentTarget.contains(event.relatedTarget as Node)) event.currentTarget.open = false;
      }}
      onClick={event => {
        if ((event.target as Element).closest("a")) event.currentTarget.open = false;
      }}
    >
      <summary className={mobile ? undefined : "nav-link"}>{company.label}<Icon name="chevron" /></summary>
      <ul>{company.links.map(link => <li key={link.href}>
        <a href={link.href} aria-current={current(link)}>{link.label}</a>
      </li>)}</ul>
    </details>
  );

  return (
    <header ref={header} className="header" data-theme={theme} data-scrolled={scrolled}>
      <div className="wrap header-bar">
        {logo}
        <nav className="nav" aria-label={labels.main}>
          {links.map(link => <a key={link.href} className="nav-link" href={link.href} aria-current={current(link)}>{link.label}</a>)}
          {companyDisclosure(false)}
          <LanguageSwitch target={otherLanguage} />
          <a className="nav-contact" href={contactHref} data-contact>{labels.contact}</a>
        </nav>
        {/* Below the full navigation, the language stays in the bar, beside the menu button. */}
        <LanguageSwitch target={otherLanguage} className="header-language" />
        <button type="button" className="burger" aria-label={labels.openMenu} aria-haspopup="dialog" onClick={() => menu.current?.showModal()} />
      </div>
      <div ref={progress} className="progress" aria-hidden="true" />
      <dialog ref={menu} className="menu" aria-label={labels.mobile}
        onClose={() => { if (mobileCompany.current) mobileCompany.current.open = false; }}
        onClick={event => { if ((event.target as Element).closest("a")) menu.current?.close(); }}>
        <div className="wrap header-bar">
          {logo}
          <LanguageSwitch target={otherLanguage} className="header-language" />
          <button type="button" className="burger" aria-label={labels.closeMenu} onClick={() => menu.current?.close()} />
        </div>
        <nav aria-label={labels.mobile}>
          {links.map(link => <a key={link.href} href={link.href} aria-current={current(link)}>{link.label}</a>)}
          {companyDisclosure(true)}
          <a href={contactHref} data-contact>{labels.contact}</a>
          <p>{signature}</p>
        </nav>
      </dialog>
    </header>
  );
}
