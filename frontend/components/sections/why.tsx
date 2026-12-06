import { getContent } from "@/content";

export async function Why() {
  const { why } = await getContent();

  return (
    <section className="why" id="pourquoi" data-section="light" aria-labelledby="why-title">
      <div className="wrap">
        <h2 id="why-title" className="section-title" data-reveal="">
          {why.title}
        </h2>
        <p data-reveal="" style={{ "--delay": 1 }}>
          {why.text}
        </p>
      </div>
    </section>
  );
}
