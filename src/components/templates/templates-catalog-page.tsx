import { useAuthGuard } from '@/lib/auth-guard';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';

/** Public catalog: only the actual, interactive HTML site previews.
 * Editable brand presets and ZIP archives remain available to their internal consumers.
 */
export function TemplatesCatalogPage() {
  const auth=useAuthGuard('optional');
  return (
    <div className="min-h-screen bg-[#09090B] text-white [&_.nav-brand_img]:brightness-0 [&_.nav-brand_img]:invert">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 lg:px-8">
        <ImportedSiteGallery key={auth.userId??'visitor'} pageHeading ownerId={auth.state==='authenticated'?auth.userId??undefined:undefined} />
      </main>
      <Footer />
    </div>
  );
}
