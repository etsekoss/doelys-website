import Image from "next/image";
import { getContent } from "@/content";
import workspace from "@/images/engineering-workspace.webp";
import { expertiseAnchor } from "@/lib/navigation";
import { Scene } from "../scenes/scene";

const disciplines = [
  { name: "architecture", scene: "architecture" },
  { name: "engineering", scene: "engineering" },
  { name: "modernization", scene: "modernization" },
  { name: "analytics", scene: "analytics" },
  { name: "intelligence", scene: "intelligence" },
  { name: "governance", scene: "governance" },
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
      <div className="wrap expertise-layout">
        <div className="expertise-intro" data-reveal="">
          <h2 id="capabilities-title" className="section-title">
            {capabilities.title}
          </h2>
          <Image
            className="editorial-photo"
            src={workspace}
            alt=""
            sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, (max-width: 1466px) 30vw, 440px"
          />
        </div>
        <ul className="expertise-list">
          {disciplines.map(({ name, scene }, index) => (
            <li key={name} id={expertiseAnchor(name)} data-reveal="" style={{ "--delay": index % 2 }}>
              <Scene name={scene} className="expertise-symbol" />
              <h3>{capabilities[name].title}</h3>
              <p>{capabilities[name].text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
