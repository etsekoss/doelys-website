import Image from "next/image";
import { getContent } from "@/content";
import about from "@/images/about-doelys.webp";

export async function Why() {
  const { why } = await getContent();

  return (
    <section className="why" id="pourquoi" data-section="light" aria-labelledby="why-title">
      <div className="wrap about-layout">
        <div className="about-copy" data-reveal="">
          <h2 id="why-title" className="section-title">
            {why.title}
          </h2>
          {why.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <Image
          className="editorial-photo"
          src={about}
          alt=""
          sizes="(max-width: 820px) 90vw, (max-width: 1466px) 46vw, 660px"
          data-reveal=""
        />
      </div>
    </section>
  );
}
