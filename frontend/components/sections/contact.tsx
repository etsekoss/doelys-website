import { getContent } from "@/content";
import { Icon } from "../icon";

export async function Contact() {
  const { locale, contact, navigation } = await getContent();

  return (
    <section className="contact" id="contact" data-section="light" aria-labelledby="contact-title">
      <div className="wrap">
        <div className="contact-card" data-reveal="">
          <div>
            <h2 id="contact-title">{contact.title}</h2>
            <p>{contact.text}</p>
          </div>
          <a className="button button-light" href={`/${locale}/contact`} data-contact>
            {navigation.contactUs}
            <Icon name="right" />
          </a>
        </div>
      </div>
    </section>
  );
}
