"use client";
import { useState } from "react";
import type { CareersContent } from "@/content/careers-fr";
import type { ApplicationsContent } from "@/content/applications-fr";
import type { CareerConfig } from "@/lib/careers-types";
import type { Locale } from "@/lib/locales";
import { offerOperation } from "./operations";

export function ApplicationSettings({ initial, csrf, locale, texts: t, applications: a }: { initial: CareerConfig; csrf: string; locale: Locale; texts: CareersContent["admin"]; applications: ApplicationsContent }) {
  const [config, setConfig] = useState(initial), [enabled, setEnabled] = useState(initial.spontaneous_enabled), [busy, setBusy] = useState(false), [notice, setNotice] = useState<{ text: string; error: boolean }>();
  return <section className="admin-panel job-settings" aria-labelledby="spontaneous-setting"><h2 id="spontaneous-setting">{t.settings}</h2>
    <label><input type="checkbox" disabled={busy} checked={enabled} onChange={event => setEnabled(event.target.checked)} aria-describedby="spontaneous-hint" />{t.settingsLabel}</label>
    <p className="admin-hint" id="spontaneous-hint">{a.settingsHint}</p>
    <button className="button admin-primary" type="button" disabled={busy || enabled === config.spontaneous_enabled} onClick={async () => {
      setBusy(true); setNotice(undefined);
      const result = await offerOperation<{ settings: CareerConfig }>(locale, csrf, { action: "settings", revision: config.revision, enabled });
      if (result.ok) { setConfig(result.settings); setEnabled(result.settings.spontaneous_enabled); setNotice({ text: a.settingsSaved, error: false }); }
      else setNotice({ text: result.status === 409 ? t.conflict : result.status === 401 || result.status === 403 ? t.forbidden : t.failure, error: true });
      setBusy(false);
    }}>{a.settingsSave}</button>
    {notice && <p className="admin-notice" role={notice.error ? "alert" : "status"}>{notice.text}</p>}
  </section>;
}
