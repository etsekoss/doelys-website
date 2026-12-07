import Image from "next/image";
import { getContent } from "@/content";
import collaboration from "@/images/technical-collaboration.webp";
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
        <div className="collaboration-layout">
          <Image
            className="editorial-photo"
            src={collaboration}
            alt=""
            sizes="(max-width: 820px) 90vw, (max-width: 1466px) 44vw, 634px"
            data-reveal=""
          />
          <div className="modes">
            {modes.map(({ name, scene }, i) => (
              <article key={name} className="mode" data-reveal="" style={{ "--delay": i }}>
                <div className="mode-heading">
                  <h3>{approach[name].title}</h3>
                  <Scene name={scene} className="mode-symbol" />
                </div>
                <p>{approach[name].text}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
