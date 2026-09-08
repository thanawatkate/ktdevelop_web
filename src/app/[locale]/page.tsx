import { ContactForm } from "../../components/contact";
import { AdminInlineContentEditor } from "../../components/admin/AdminInlineContentEditor";
import { AdminInlinePortfolioEditor } from "../../components/admin/AdminInlinePortfolioEditor";
import { AdminInlineServicesEditor } from "../../components/admin/AdminInlineServicesEditor";
import { AdminInlineWhyUsEditor } from "../../components/admin/AdminInlineWhyUsEditor";
import { PortfolioGrid } from "../../components/portfolio";
import { AdminPortfolioGrid } from "../../components/portfolio/AdminPortfolioGrid";
import { GetAllPortfolios } from "../../core/use-cases/GetAllPortfolios";
import { ContentRepository } from "../../infrastructure/repositories/ContentRepository";
import { PortfolioRepository } from "../../infrastructure/repositories/PortfolioRepository";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { isSessionAuthorizedByValue } from "../../core/security/adminAuth";

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ locale: string }>;
}>;

const serviceIcons = [
  { icon: "🌐", key: "webPortal" },
  { icon: "⚙️", key: "integration" },
  { icon: "📊", key: "data" },
  { icon: "🔒", key: "security" },
];

export default async function HomePage({ params }: PageProps) {
  const { locale } = await params;

  const portfolioRepository = new PortfolioRepository();
  const getAllPortfolios = new GetAllPortfolios(portfolioRepository);
  const contentRepository = new ContentRepository();
  const content = await contentRepository.getAllSections(locale);
  const tContact = await getTranslations({ locale, namespace: "contact" });
  const tFooter = await getTranslations({ locale, namespace: "footer" });
  const tPortfolio = await getTranslations({ locale, namespace: "portfolio" });
  const tHome = await getTranslations({ locale, namespace: "home" });
  const providedToken = (await cookies()).get("admin_session")?.value?.trim() || "";
  const isAdmin = isSessionAuthorizedByValue(providedToken);
  const portfolios = await getAllPortfolios.execute({ includeUnpublished: isAdmin });

  return (
    <main className="text-slate-900">
      {/* ───── HERO ───── */}
      <section
        id="home"
        className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(99,102,241,0.3),transparent)]" />
        <div className="relative mx-auto max-w-7xl px-6 py-32 lg:px-8 lg:py-48">
          {isAdmin ? (
            <div className="mb-6 flex justify-end">
              <AdminInlineContentEditor
                locale={locale}
                section="hero"
                title="Hero"
                initialEntries={content.hero || {}}
              />
            </div>
          ) : null}
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">
              {content.hero?.badge || tHome("badge")}
            </span>
            <h1 className="mt-8 text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
              {content.hero?.title || tHome("title")}
              <span className="block bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                {content.hero?.titleHighlight || tHome("titleHighlight")}
              </span>
            </h1>
            <p className="mt-8 text-lg leading-8 text-slate-300 sm:text-xl">
              {content.hero?.description || tHome("description")}
            </p>
            <div className="mt-12 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <a
                href="#portfolio"
                className="w-full rounded-2xl bg-indigo-600 px-8 py-4 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500 sm:w-auto"
              >
                {content.hero?.viewPortfolio || tHome("viewPortfolio")}
              </a>
              <a
                href="#contact"
                className="w-full rounded-2xl border border-white/20 bg-white/5 px-8 py-4 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/10 sm:w-auto"
              >
                {content.hero?.startProject || tHome("startProject")}
              </a>
            </div>
          </div>
        </div>
        {/* bottom wave */}
        <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white to-transparent" />
      </section>

      {/* ───── SERVICES ───── */}
      <section id="services" className="border-b border-slate-100 bg-white py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="relative mx-auto max-w-2xl text-center">
            {isAdmin ? (
              <div className="absolute right-0 top-0">
                <AdminInlineContentEditor
                  locale={locale}
                  section="services"
                  title="Services Header"
                  initialEntries={{
                    label: content.services?.label ?? "",
                    heading: content.services?.heading ?? "",
                    description: content.services?.description ?? "",
                  }}
                />
              </div>
            ) : null}
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-indigo-600">
              {content.services?.label || tHome("servicesLabel")}
            </p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {content.services?.heading || tHome("servicesHeading")}
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              {content.services?.description || tHome("servicesDescription")}
            </p>
          </div>
          {isAdmin ? (
            <AdminInlineServicesEditor locale={locale} initialEntries={content.services || {}} />
          ) : (
            <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {serviceIcons.map(({ icon: defaultIcon, key }) => (
                <div
                  key={key}
                  className="group rounded-3xl border border-slate-100 bg-slate-50 p-7 transition hover:border-indigo-200 hover:bg-indigo-50"
                >
                  <span className="text-3xl">{content.services?.[`${key}Icon`] || defaultIcon}</span>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">
                    {content.services?.[`${key}Title`] || tHome("serviceFallbackTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    {content.services?.[`${key}Desc`] || tHome("serviceFallbackDescription")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ───── PORTFOLIO ───── */}
      <section id="portfolio" className="border-b border-slate-100 bg-slate-50 py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="relative mx-auto max-w-2xl text-center">
            {isAdmin ? (
              <div className="absolute right-0 top-0 flex gap-2">
                <AdminInlineContentEditor
                  locale={locale}
                  section="portfolio"
                  title="Portfolio Text"
                  initialEntries={{
                    label: content.portfolio?.label ?? "",
                    heading: content.portfolio?.heading ?? "",
                    description: content.portfolio?.description ?? "",
                  }}
                />
                <AdminInlinePortfolioEditor portfolios={portfolios} />
              </div>
            ) : null}
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-indigo-600">
              {content.portfolio?.label || tHome("portfolioLabel")}
            </p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {content.portfolio?.heading || tHome("portfolioHeading")}
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              {content.portfolio?.description || tHome("portfolioDescription")}
            </p>
          </div>
          <div className="mt-16">
            {isAdmin ? (
              <AdminPortfolioGrid portfolios={portfolios} />
            ) : (
              <PortfolioGrid
                portfolios={portfolios}
                translations={{
                  label: tPortfolio("label"),
                  emptyTitle: tPortfolio("emptyTitle"),
                  emptyDescription: tPortfolio("emptyDescription"),
                }}
              />
            )}
          </div>
        </div>
      </section>

      {/* ───── CONTACT ───── */}
      <section id="contact" className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center relative">
            {isAdmin ? (
              <div className="absolute right-0 top-0">
                <AdminInlineContentEditor
                  locale={locale}
                  section="contact"
                  title="Header"
                  initialEntries={{
                    label: content.contact?.label ?? "",
                    heading: content.contact?.heading ?? "",
                    description: content.contact?.description ?? "",
                  }}
                />
              </div>
            ) : null}
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-indigo-600">
              {content.contact?.label || tHome("contactLabel")}
            </p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {content.contact?.heading || tHome("contactHeading")}
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              {content.contact?.description || tHome("contactDescription")}
            </p>
          </div>

          <div className="mx-auto mt-16 grid max-w-6xl gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <ContactForm />

            <aside className="space-y-6">
              <div className="relative rounded-3xl border border-slate-200 bg-slate-50 p-8">
                {isAdmin ? (
                  <div className="absolute right-4 top-4">
                    <AdminInlineContentEditor
                      locale={locale}
                      section="contact"
                      title="Office"
                      initialEntries={{
                        officeCity: content.contact?.officeCity ?? "",
                        officeHours: content.contact?.officeHours ?? "",
                        officeEmail: content.contact?.officeEmail ?? "",
                        officePhone: content.contact?.officePhone ?? "",
                      }}
                    />
                  </div>
                ) : null}
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-indigo-600">
                  {tContact("officeLabel")}
                </p>
                <h3 className="mt-3 text-xl font-semibold text-slate-900">
                  {content.contact?.officeCity || tHome("officeCity")}
                </h3>
                <div className="mt-6 space-y-3 text-sm leading-7 text-slate-600">
                  <p>{content.contact?.officeHours || tHome("officeHours")}</p>
                  <p>{content.contact?.officeEmail || tHome("officeEmail")}</p>
                  <p>{content.contact?.officePhone || tHome("officePhone")}</p>
                </div>
              </div>
              <div className="relative rounded-3xl border border-slate-200 bg-slate-50 p-8">
                {isAdmin ? (
                  <div className="absolute right-4 top-4">
                    <AdminInlineWhyUsEditor
                      locale={locale}
                      initialEntries={Object.fromEntries(
                        Object.entries(content.contact || {}).filter(([k]) => /^why\d+$/.test(k))
                      )}
                    />
                  </div>
                ) : null}
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-indigo-600">
                  {tContact("whyLabel")}
                </p>
                <ul className="mt-4 space-y-3 text-sm leading-7 text-slate-600">
                  {Object.keys(content.contact || {})
                    .filter((k) => /^why\d+$/.test(k))
                    .sort((a, b) => parseInt(a.replace("why", ""), 10) - parseInt(b.replace("why", ""), 10))
                    .map((k) => (
                      <li key={k} className="flex items-start gap-2">
                        <span className="mt-0.5 text-indigo-500">✓</span>
                        {content.contact?.[k]}
                      </li>
                    ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ───── FOOTER ───── */}
      <footer className="border-t border-slate-200 bg-slate-950 py-10 text-center">
        <p className="text-sm text-slate-500">{tFooter("copyright", { year: new Date().getFullYear() })}</p>
      </footer>
    </main>
  );
}
