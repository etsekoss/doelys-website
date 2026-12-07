/** Add official HTTPS profile URLs here when DOELYS provides them. */
export const socialProfiles = { instagram: "", facebook: "", tiktok: "", youtube: "" };
const hosts = {
  instagram: ["instagram.com", "www.instagram.com"], facebook: ["facebook.com", "www.facebook.com"],
  tiktok: ["tiktok.com", "www.tiktok.com"], youtube: ["youtube.com", "www.youtube.com", "youtu.be"],
};
const labels = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube" };

export function configuredSocialLinks() {
  return (Object.keys(socialProfiles) as (keyof typeof socialProfiles)[]).flatMap(name => {
    try {
      const url = new URL(socialProfiles[name]);
      if (url.protocol !== "https:" || !hosts[name].includes(url.hostname) || url.username || url.password || url.pathname === "/") return [];
      return [{ name, label: labels[name], href: url.href }];
    } catch { return []; }
  });
}
