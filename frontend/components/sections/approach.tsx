import { getContent } from "@/content";
import { Scene } from "../scenes/scene";

const modes = [
  { name: "project", scene: "project" },
  { name: "expertise", scene: "team" },
] as const;

export async function Approach() {
  const { approach } = await getContent();

  return (
    <section
      className="approach"
      id="approche"
      data-section="light"
      aria-labelledby="approach-title"
    >
      <div className="wrap">
        <h2 id="approach-title" className="section-title" data-reveal="">
          {approach.title}
        </h2>
        <div className="modes">
          {modes.map(({ name, scene }, i) => (
            <article
              key={name}
              className="mode"
              data-spot=""
              data-reveal=""
              style={{ "--delay": i }}
            >
              <div className="mode-art">
                <Scene name={scene} />
              </div>
              <div className="mode-copy">
                <h3>{approach[name].title}</h3>
                <p>{approach[name].text}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
