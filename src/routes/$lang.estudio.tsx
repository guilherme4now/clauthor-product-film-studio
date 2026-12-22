import { createFileRoute, redirect } from "@tanstack/react-router";
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
import { EstudioPage } from "@/routes/estudio";
import { buildSimpleHead } from "@/lib/i18n/seo";

export const Route = createFileRoute("/$lang/estudio")({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags['studio']).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: ({ params }) =>
    params.lang === "en"
      ? buildSimpleHead(
          "Clauthor Studio | 15 Studio Photos from 1 Photo",
          "Turn 1 phone photo of your product, pet, baby, or portrait into 15 studio-quality images in minutes.",
        )
      : buildSimpleHead(
          "Clauthor Estudio | 15 Fotos de Estudio con 1 Foto",
          "Convierte 1 foto del móvil de tu producto, mascota, bebé o retrato en 15 imágenes de estudio en minutos.",
        ),
  component: EstudioPage,
});
