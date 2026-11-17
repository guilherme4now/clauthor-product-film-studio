type LegalItem = { label?: string; text: string };
type LegalSection = { title: string; text?: string; items?: LegalItem[] };

export function LegalDocument({ eyebrow, title, updated, sections }: { eyebrow: string; title: string; updated: string; sections: LegalSection[] }) {
  return (
    <main className="legal-page">
      <div className="legal-inner">
        <span className="auth-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="legal-updated">{updated}</p>

        {sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.text && <p>{section.text}</p>}
            {section.items && (
              <ul>
                {section.items.map((item) => (
                  <li key={item.text}>{item.label && <strong>{item.label} </strong>}{item.text}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
