import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminFr } from "../content/admin-fr";
import { adminEn } from "../content/admin-en";
import { recruitmentFr } from "../content/recruitment-fr";
import { recruitmentEn } from "../content/recruitment-en";
import { applicationStatuses } from "../lib/recruitment-types";
import { applicationPrivacyVersion } from "../lib/applications";

type Fixture={username:string;password:string;codes:string[];clientIp:string};
const fixtures=(project:string,locale:string,role="recruitment"):Fixture=>JSON.parse(readFileSync(process.env.ADMIN_E2E_CREDENTIALS!,"utf8"))[`${project}-${locale}-${role}`];
const origin="http://localhost:3000";
function cv() {
  let doc="%PDF-1.4\n"; const offsets:number[]=[];
  for(const [index,body] of ["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> >>"].entries()) {offsets.push(Buffer.byteLength(doc)); doc+=`${index+1} 0 obj\n${body}\nendobj\n`;}
  const xref=Buffer.byteLength(doc); doc+=`xref\n0 4\n0000000000 65535 f \n${offsets.map(offset=>`${String(offset).padStart(10,"0")} 00000 n \n`).join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return {name:"cv.pdf",mimeType:"application/pdf",buffer:Buffer.from(doc)};
}
async function login(page:Page,context:BrowserContext,locale:"fr"|"en",account:Fixture) {
  const t=locale==="fr" ? adminFr:adminEn; await context.setExtraHTTPHeaders({"X-Forwarded-For":account.clientIp});
  await page.goto(`/${locale}/admin/login`); await page.getByLabel(t.username,{exact:true}).fill(account.username); await page.getByLabel(t.password,{exact:true}).fill(account.password); await page.getByLabel(t.code,{exact:true}).fill(account.codes[0]); await page.getByRole("button",{name:t.signIn,exact:true}).click(); await expect(page).toHaveURL(new RegExp(`/${locale}/admin$`));
}
async function operation(context:BrowserContext,locale:string,path:string,data:object) {
  const csrf=(await context.cookies()).find(c=>c.name.includes("csrf"))!.value;
  return context.request.post(`/${locale}/admin/${path}/operations`,{data,headers:{Origin:origin,"X-CSRF-Token":csrf}});
}
async function offerOperation(context:BrowserContext,locale:string,data:object) {
  const response=await operation(context,locale,"offers",data); expect(response.ok(),await response.text()).toBe(true); return response.json();
}
async function audit(context:BrowserContext,url:string) {
  const fresh=await context.newPage(); try {await fresh.goto(url); expect((await new AxeBuilder({page:fresh}).analyze()).violations).toEqual([]);} finally {await fresh.close();}
}
async function responsive(page:Page,name:string) {
  for(const width of [320,390,768,1440]) {await page.setViewportSize({width,height:900}); await page.evaluate(()=>scrollTo(0,0));
    // The elements that stick out are named, so that a failure shows its cause.
    const wide=await page.evaluate(()=>[...document.querySelectorAll("body *")].filter(element=>element.getBoundingClientRect().right>innerWidth+1 && !element.closest(".visually-hidden, .sr-only")).slice(0,6).map(element=>`${element.tagName.toLowerCase()}${[...element.classList].map(item=>`.${item}`).join("")}`));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),`${width}px: ${wide.join(", ")}`).toBe(0); if(process.env.ADMIN_REVIEW_DIRECTORY && test.info().project.name==="chromium") await page.screenshot({path:`${process.env.ADMIN_REVIEW_DIRECTORY}/${name}-${width}.png`,fullPage:true});}
  await page.setViewportSize({width:1280,height:900});
}

for(const [locale,t] of [["fr",recruitmentFr],["en",recruitmentEn]] as const) {
  test(`follows applications with protected CV, notes and erasure in ${locale}`,async({page,context,browser},info)=>{
    test.skip(!process.env.ADMIN_E2E_CREDENTIALS,"Run scripts/test-admin.ps1"); test.setTimeout(180_000);
    const account=fixtures(info.project.name,locale),email=`${account.username}@example.com`,base=`/${locale}/admin/applications`;
    await login(page,context,locale,account);
    await expect(page.locator(".admin-sidebar").getByRole("link",{name:t.title,exact:true})).toBeVisible();
    let {offer}=await offerOperation(context,locale,{action:"create"});
    ({offer}=await offerOperation(context,locale,{action:"save",id:offer.id,revision:offer.revision,language:locale,draft:{title:`E2E ${account.username}`,slug:account.username.replaceAll("_","-"),location:"E2E",contract:"E2E",domain:"E2E",...Object.fromEntries(["description","missions","skills"].map(field=>[field,[{type:"paragraph",content:[{text:"E2E only"}]}]]))}}));
    ({offer}=await offerOperation(context,locale,{action:"publish",id:offer.id,revision:offer.revision,language:locale,approved:true}));
    const file=cv(),letter="E2E only <script>window.__candidateExecuted=true</script>";
    const received=await context.request.post(`/${locale}/applications/submit`,{headers:{Origin:origin,Accept:"application/json"},multipart:{submission_id:randomUUID(),kind:"offer",offer_id:offer.id,first_name:"Candidate",last_name:account.username,email,locale,privacy:"true",privacy_version:applicationPrivacyVersion,phone:"+33 1 00 00 00 00",linkedin:"https://www.linkedin.com/in/example",portfolio:"https://github.com/example",cover_letter:letter,cv:file}});
    expect(received.status(),await received.text()).toBe(201);
    await page.goto(`${base}?q=${encodeURIComponent(email)}`);
    await expect(page.locator(".admin-count")).toHaveText(`${t.total} : 1`);
    await expect(page.locator('[data-status="received"] dd')).toHaveText("1");
    await page.getByLabel(t.kind,{exact:true}).selectOption("offer"); await page.getByLabel(t.offer,{exact:true}).selectOption(offer.id);
    // The filters reload the page: resizing during that navigation stalls Firefox and measures a half-loaded page.
    await Promise.all([page.waitForURL(new RegExp(`offer_id=${offer.id}`),{waitUntil:"load"}),page.getByRole("button",{name:t.apply,exact:true}).click()]);
    await responsive(page,`recruitment-list-${locale}`); await audit(context,page.url());
    const link=page.getByRole("link",{name:`Candidate ${account.username}`,exact:true}); const href=(await link.getAttribute("href"))!,id=href.split("/").at(-1)!;
    await expect(page.getByLabel(t.search,{exact:true})).toBeVisible(); await expect(page.getByRole("link",{name:`${t.view} : Candidate ${account.username}`,exact:true})).toHaveAttribute("href",href);
    await link.click(); await expect(page.getByRole("heading",{level:1})).toHaveText(`Candidate ${account.username}`);
    await expect(page.getByText(email,{exact:true})).toBeVisible(); await expect(page.getByText(letter,{exact:true})).toBeVisible();
    await expect(page.getByRole("link",{name:"https://github.com/example",exact:true})).toHaveAttribute("rel",/noopener/);
    expect(await page.evaluate(()=>Boolean((window as Window & {__candidateExecuted?:boolean}).__candidateExecuted))).toBe(false);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content",/noindex/);
    const download=page.waitForEvent("download"); await page.getByRole("link",{name:t.download,exact:true}).click();
    const result=await download; expect(result.suggestedFilename()).toBe("cv.pdf"); expect(readFileSync((await result.path())!).equals(file.buffer)).toBe(true);
    const originalDoc=await context.request.get(`/${locale}/admin/offers/documents/${id}`); expect(originalDoc.status()).toBe(200); expect(originalDoc.headers()["cache-control"]).toContain("no-store");
    const note="E2E internal <script>window.__noteExecuted=true</script>";
    await page.getByLabel(t.noteLabel,{exact:true}).fill(note); await page.getByRole("button",{name:t.addNote,exact:true}).click();
    await expect(page.getByRole("status").filter({hasText:t.noteSaved})).toBeVisible(); await expect(page.getByText(note,{exact:true})).toBeVisible();
    // The status badge next to the name follows each change; its "Status:" prefix is read by screen readers only.
    const currentStatus=page.locator(".application-current-status .application-status");
    for(const status of applicationStatuses.slice(1)) { await page.getByLabel(t.status,{exact:true}).selectOption(status); await page.getByRole("button",{name:t.saveStatus,exact:true}).click(); await expect(currentStatus).toHaveText(t.statuses[status]); }
    // Notes show their author; the history is one timeline entry per status; dates have no seconds.
    await expect(page.locator(".application-note-meta").first()).toContainText(account.username);
    await expect(page.locator(".application-timeline > li")).toHaveCount(applicationStatuses.length);
    expect((await page.locator(".application-profile time").allTextContents()).some(text=>/\d{1,2}:\d{2}:\d{2}/.test(text))).toBe(false);
    expect(await page.evaluate(()=>Boolean((window as Window & {__noteExecuted?:boolean}).__noteExecuted))).toBe(false);
    await expect(page.getByRole("button",{name:t.erase,exact:true})).toHaveCount(0);
    expect((await operation(context,locale,"applications",{action:"erase",id,revision:7,confirmed:true})).status()).toBe(403);
    await responsive(page,`recruitment-profile-${locale}`); await audit(context,page.url());
    await page.reload(); await expect(page.getByText(note,{exact:true})).toBeVisible(); await expect(currentStatus).toHaveText(t.statuses.rejected);
    if(process.env.MAIL_CAPTURE_DIR) {
      await expect.poll(()=>readdirSync(process.env.MAIL_CAPTURE_DIR!).filter(name=>name.endsWith(".eml")).map(name=>readFileSync(`${process.env.MAIL_CAPTURE_DIR}/${name}`,"utf8")).filter(text=>text.includes(`To: ${email}`)||text.includes(`/admin/applications/${id}`)).length,{timeout:20_000}).toBe(2);
    }
    await page.goto(`${base}?q=${encodeURIComponent(email)}&status=rejected&kind=offer&offer_id=${offer.id}`); await expect(page.locator('[data-status="rejected"] dd')).toHaveText("1"); await expect(page.locator('[data-status="received"] dd')).toHaveText("0");
    const administrator=await browser.newContext(),editor=await browser.newContext(),anonymous=await browser.newContext();
    try {
      expect((await anonymous.request.get(`/${locale}/admin/offers/documents/${id}`)).status()).toBe(401);
      const noSession=await anonymous.newPage(); await noSession.goto(href); await expect(noSession).toHaveURL(new RegExp(`/${locale}/admin/login$`));
      const restricted=await editor.newPage(); await login(restricted,editor,locale,fixtures(info.project.name,locale,"recruitment-viewer")); await expect(restricted.locator(".admin-sidebar").getByRole("link",{name:t.title,exact:true})).toHaveCount(0);
      await restricted.goto(href); await expect(restricted.getByRole("alert").filter({hasText:t.denied})).toBeVisible();
      expect((await editor.request.get(`/${locale}/admin/offers/documents/${id}`)).status()).toBe(403);
      expect((await operation(editor,locale,"applications",{action:"note",id,revision:7,text:"forged"})).status()).toBe(403);
      expect((await context.request.post(`/${locale}/admin/applications/operations`,{headers:{Origin:"https://untrusted.invalid"},data:{action:"status",id,revision:7,status:"selected"}})).status()).toBe(403);
      const owner=await administrator.newPage(); await login(owner,administrator,locale,fixtures(info.project.name,locale,"recruitment-admin")); await owner.goto(href);
      await owner.getByRole("button",{name:t.erase,exact:true}).click(); const confirm=owner.getByRole("dialog",{name:t.erase,exact:true}); await expect(confirm.getByRole("checkbox")).not.toBeChecked(); await confirm.getByRole("checkbox").check(); await confirm.getByRole("button",{name:t.erase,exact:true}).click();
      await expect(owner).toHaveURL(new RegExp(`${base}\\?notice=erased$`)); await expect(owner.getByRole("status").filter({hasText:t.erased})).toBeVisible();
      expect((await context.request.get(href)).status()).toBe(404); expect((await context.request.get(`/${locale}/admin/offers/documents/${id}`)).status()).toBe(404);
    } finally {await administrator.close();await editor.close();await anonymous.close();}
  });
}
