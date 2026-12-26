import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';

/** Public catalog: only the actual, interactive HTML site previews.
 * Editable brand presets and ZIP archives remain available to their internal consumers.
 */
export function TemplatesCatalogPage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-24 sm:px-6 lg:px-8">
        <ImportedSiteGallery pageHeading />
      </main>
      <Footer />
    </div>
  );
}
