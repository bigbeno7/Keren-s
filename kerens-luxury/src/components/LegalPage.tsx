import { brand } from "@/config/brand";

export interface LegalSection { title: string; items: React.ReactNode[] }

/** The plain reading layout of /terms, for the privacy policy and the terms of use. */
export function LegalPage({ en, title, updated, intro, sections }: { en: string; title: string; updated: string; intro: React.ReactNode; sections: LegalSection[] }) {
  return (
    <div className="pt-[calc(64px+34px)] md:pt-[calc(76px+34px)]">
      <article className="mx-auto max-w-2xl px-6 py-16 md:py-24">
        <p className="eyebrow text-taupe" dir="ltr">{en}</p>
        <h1 className="display mt-4 text-[2.8rem] md:text-[3.8rem]">{title}</h1>
        <p className="mt-3 text-[0.85rem] text-taupe">עודכן: {updated}</p>
        <p className="mt-8 text-[1.05rem] leading-[1.9] text-mocha">{intro}</p>
        {sections.map((s) => (
          <section key={s.title} className="mt-11">
            <h2 className="text-[1.35rem]">{s.title}</h2>
            <ul className="mt-4 space-y-3 border-s border-espresso/10 ps-6 leading-[1.9] text-mocha">
              {s.items.map((it, i) => <li key={i}>{it}</li>)}
            </ul>
          </section>
        ))}
      </article>
    </div>
  );
}

/** Who runs the site and how to reach them. The registered details appear once they are filled in config/brand.ts. */
export function contactItems(): React.ReactNode[] {
  const { name, id, address } = brand.legal;
  const registered = [name, id && `מספר עוסק / חברה ${id}`, address].filter(Boolean).join(" · ");
  return [
    <>האתר מופעל על ידי <bdi>{brand.name}</bdi>, {brand.showroomHe}.{registered && <> {registered}.</>}</>,
    <>אימייל: <a href={`mailto:${brand.email}`} className="link-luxe text-espresso"><bdi dir="ltr">{brand.email}</bdi></a></>,
    <>וואטסאפ: <a href={`https://wa.me/${brand.whatsappIntl}`} target="_blank" rel="noopener noreferrer" className="link-luxe text-espresso"><bdi dir="ltr">{brand.whatsapp}</bdi></a></>,
  ];
}
