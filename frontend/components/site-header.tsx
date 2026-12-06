"use client";

import { useEffect, useRef, useState } from "react";
import type { Content } from "@/content";

type Props = {
  home: string;
  links: { id: string; label: string }[];
  labels: Content["navigation"];
  signature: string;
  otherLanguage: Content["otherLanguage"] & { href: string; lang: string };
  contactHref: string;
};

export function SiteHeader(props: Props) {
  const { home, links, labels, signature, otherLanguage, contactHref } = props;
  const menu = useRef<HTMLDialogElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<string>();
  const [section, setSection] = useState<string>();
  const [scrolled, setScrolled] = useState(false);

  // Adapt to the section behind the header, and show the current one.
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const sections = [...document.querySelectorAll<HTMLElement>("[data-section]")];
      const sectionAt = (y: number) =>
        sections.findLast((element) => {
          const { top, bottom } = element.getBoundingClientRect();
          return top <= y && bottom > y;
        });
      setTheme(sectionAt(36)?.dataset.section);
      setSection(sectionAt(innerHeight / 2)?.id);
      setScrolled(scrollY > 20);
      const distance = document.documentElement.scrollHeight - innerHeight;
      progress.current!.style.transform = `scaleX(${scrollY / Math.max(1, distance)})`;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();

    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener("resize", schedule, { signal });
    matchMedia("(min-width: 821px)").addEventListener(
      "change",
      (event) => event.matches && menu.current?.close(),
      { signal },
    );
    return () => {
      listeners.abort();
      cancelAnimationFrame(frame);
    };
  }, []);

  const logo = (
    <a className="logo" href={home} aria-label={labels.home}>
      DOELYS
    </a>
  );
  const languageLink = (
    <a
      className="nav-link"
      href={otherLanguage.href}
      hrefLang={otherLanguage.lang}
      lang={otherLanguage.lang}
      title={otherLanguage.name}
    >
      {otherLanguage.label}
    </a>
  );
  const sectionLinks = links.map(({ id, label }) => (
    <a
      key={id}
      className="nav-link"
      href={`${home}#${id}`}
      aria-current={section === id ? "location" : undefined}
    >
      {label}
    </a>
  ));

  return (
    <header className="header" data-theme={theme} data-scrolled={scrolled}>
      <div className="wrap header-bar">
        {logo}
        <nav className="nav" aria-label={labels.main}>
          {sectionLinks}
          {languageLink}
          <a className="nav-contact" href={contactHref} data-contact>
            {labels.contact}
          </a>
        </nav>
        <button
          type="button"
          className="burger"
          aria-label={labels.openMenu}
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        />
      </div>
      <div ref={progress} className="progress" aria-hidden="true" />

      <dialog
        ref={menu}
        className="menu"
        aria-label={labels.mobile}
        onClick={(event) => {
          if ((event.target as Element).closest("a")) menu.current?.close();
        }}
      >
        <div className="wrap header-bar">
          {logo}
          <button
            type="button"
            className="burger"
            aria-label={labels.closeMenu}
            onClick={() => menu.current?.close()}
          />
        </div>
        <nav aria-label={labels.mobile}>
          {links.map(({ id, label }) => (
            <a key={id} href={`${home}#${id}`}>
              {label}
            </a>
          ))}
          <a href={contactHref} data-contact>
            {labels.contact}
          </a>
          <a href={otherLanguage.href} hrefLang={otherLanguage.lang} lang={otherLanguage.lang}>
            {otherLanguage.name}
          </a>
          <p>{signature}</p>
        </nav>
      </dialog>
    </header>
  );
}
