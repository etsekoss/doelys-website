import { getContent } from "@/content";
import { Icon } from "../icon";

/** To add a product, add a list item. */
export async function Work() {
  const { work, navigation } = await getContent();
  const { restovaer } = work;

  return (
    <section className="work" id="realisations" data-section="light" aria-labelledby="work-title">
      <div className="wrap">
        <h2 id="work-title" className="section-title" data-reveal="">
          {work.title}
        </h2>
        <ul>
          <li data-reveal="">
            <article className="project" data-spot="">
              <figure className="restovaer" role="img" aria-label={restovaer.imageAlt}>
                <span>{restovaer.imageLabel}</span>
                <strong>RESTOVAER</strong>
                <small>{restovaer.imageText}</small>
              </figure>
              <div className="project-copy">
                <h3>Restovaer</h3>
                <p className="project-kind">{restovaer.kind}</p>
                <p className="project-text">{restovaer.text}</p>
                <a
                  className="button button-light"
                  href="https://restovaer.com/"
                  target="_blank"
                  rel="noopener"
                >
                  {restovaer.link}
                  <span className="sr-only">{navigation.newWindow}</span>
                  <Icon name="external" />
                </a>
              </div>
            </article>
          </li>
        </ul>
      </div>
    </section>
  );
}
