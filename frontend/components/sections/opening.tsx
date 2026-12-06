import { getContent } from "@/content";
import { Icon } from "../icon";
import { Marquee } from "../marquee";
import { MotionToggle } from "../motion-toggle";
import { Scene } from "../scenes/scene";

export async function Opening() {
  const { locale, hero, capabilities, why, navigation, motion, signature } =
    await getContent();

  let index = 0;
  const words = (text: string) =>
    text
      .split(" ")
      .filter(Boolean)
      .flatMap((word) => [
        <span key={index} className="word">
          <span style={{ "--index": index++ }}>{word}</span>
        </span>,
        " ",
      ]);

  return (
    <div className="opening">
      <Scene name="globe" className="globe" />
      <div className="opening-content">
        <section className="hero" id="accueil" data-section="dark" aria-labelledby="hero-title">
          <div className="wrap hero-main">
            <div className="hero-copy">
              <h1 id="hero-title">
                {words(hero.title.before)}
                <em>{words(hero.title.accent)}</em>
                {words(hero.title.after)}
              </h1>
              <p className="rise" style={{ "--delay": 5 }}>
                {hero.text}
              </p>
              <div className="hero-actions rise" style={{ "--delay": 6 }}>
                <a className="button button-light" href="#capacites">
                  {capabilities.title}
                  <Icon name="right" />
                </a>
                <a className="button button-outline" href={`/${locale}/contact`} data-contact>
                  {navigation.contactUs}
                  <Icon name="right" />
                </a>
              </div>
            </div>
          </div>
          <div className="hero-bar">
            <div className="wrap">
              <a className="hero-bar-control next" href="#pourquoi">
                <span className="icon-ring">
                  <Icon name="down" />
                </span>
                {why.title}
              </a>
              <MotionToggle labels={motion} />
            </div>
          </div>
        </section>
        <Marquee text={signature} />
      </div>
    </div>
  );
}
