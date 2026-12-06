import { getContent } from "@/content";
import { Scene } from "../scenes/scene";

const tiles = [
  { name: "architecture", className: "tile tile-half tile-dark", delay: 0 },
  { name: "engineering", className: "tile tile-half", delay: 1 },
  { name: "modernization", className: "tile", delay: 0 },
  { name: "analytics", className: "tile", delay: 1 },
  { name: "intelligence", className: "tile", delay: 2 },
  { name: "operations", className: "tile tile-full tile-dark", delay: 0 },
] as const;

export async function Capabilities() {
  const { capabilities } = await getContent();

  return (
    <section
      className="capabilities"
      id="capacites"
      data-section="light"
      aria-labelledby="capabilities-title"
    >
      <div className="wrap">
        <h2 id="capabilities-title" className="section-title" data-reveal="">
          {capabilities.title}
        </h2>
        <ul>
          {tiles.map(({ name, className, delay }) => (
            <li
              key={name}
              className={className}
              data-spot=""
              data-reveal=""
              style={{ "--delay": delay }}
            >
              <Scene name={name} />
              <div>
                <h3>{capabilities[name].title}</h3>
                <p>{capabilities[name].text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
