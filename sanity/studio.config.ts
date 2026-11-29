import { defineConfig, type DocumentActionsResolver } from 'sanity';
import { BLOG_URL, hubHref } from '@/lib/site/sites';
import { structureTool } from 'sanity/structure';
import { visionTool } from '@sanity/vision';
import { colorInput } from '@sanity/color-input';
import { schemaTypes } from '@/sanity/schemas';
import { buildStructure, journalMapViews } from '@/sanity/structure';
import { catalogueTool, dashboardTool } from '@/sanity/tools';
import { StudioLayout } from '@/sanity/components/StudioLayout';
import { FormInputWithSummary } from '@/sanity/components/DocumentValidationSummary';
import { studioMessagesFr } from '@/sanity/lib/studioMessagesFr';
import {
  AssignToSeriesAction,
  createDatedPublishAction,
  DeletePhotoAction,
  DeleteSeriesAction,
  DeleteTagAction,
  GENERATE_TRANSLATIONS_ACTIONS,
  ToggleFunnelAction,
  ToggleVisibilityAction,
  withExplainedPublish,
} from '@/sanity/actions';
// PhotoPreviewView / SiteSettingsPreviewView volontairement non importés (désactivés
// — voir le commentaire `defaultDocumentNode` ci-dessous). Les fichiers restent dans
// `sanity/preview/` pour réactivation rapide.
import { apiVersion, dataset, projectId, siteUrl } from '@/lib/sanity/env';
import { HUB_PAGE_TYPES, PAGE_DOCS } from '@/sanity/schemas/pages';
import { isAboutType } from '@/lib/journal/translate/about-units';
import { ArticlePreviewView } from '@/sanity/preview/ArticlePreviewView';
import { ConceptMapBadge } from '@/sanity/components/ConceptMapBadge';

// Réglages, funnel curation et un document par page : tous singletons.
const SINGLETON_TYPES = new Set([
  'siteSettings',
  'funnelCuration',
  'journalSettings',
  'journalAboutPage',
  'journalMapAboutPage',
  'journalMap',
  ...PAGE_DOCS.map((p) => p.type),
]);
const SINGLETON_FORBIDDEN_ACTIONS = new Set([
  'duplicate',
  'delete',
  'unpublish',
]);

/**
 * Templates de création contextuels, consommés par le structure builder via
 * `S.initialValueTemplateItem(<id>, <params>)` (cf. sanity/structure/index.ts).
 *
 * Pourquoi : sans eux, le bouton « + » d'une liste filtrée (« Photos de cette
 * série », « Par boîtier », …) crée une photo VIDE, qui n'appartient donc pas
 * au groupe depuis lequel on vient — le bouton ment sur ce qu'il fait. Avec le
 * template, la photo naît déjà rattachée au contexte courant.
 */
const PHOTO_AXIS_TEMPLATES = [
  {
    id: 'photo-by-series',
    title: 'Photo dans cette série',
    schemaType: 'photo',
    parameters: [{ name: 'seriesId', type: 'string' }],
    // `series` est un TABLEAU depuis le 2026-08-21 (une photo peut appartenir
    // à plusieurs séries) : le template doit produire un tableau, sinon la
    // photo créée depuis « Par série » naît avec un conflit de type.
    value: ({ seriesId }: { seriesId: string }) => ({
      series: [{ _type: 'reference', _ref: seriesId, _key: seriesId }],
    }),
  },
  {
    id: 'photo-by-style',
    title: 'Photo dans ce style',
    schemaType: 'photo',
    parameters: [{ name: 'styleId', type: 'string' }],
    value: ({ styleId }: { styleId: string }) => ({
      styles: [{ _type: 'reference', _ref: styleId, _key: styleId }],
    }),
  },
  {
    id: 'photo-by-camera',
    title: 'Photo avec ce boîtier',
    schemaType: 'photo',
    parameters: [{ name: 'cameraId', type: 'string' }],
    value: ({ cameraId }: { cameraId: string }) => ({
      camera: { _type: 'reference', _ref: cameraId },
    }),
  },
  {
    id: 'photo-by-lens',
    title: 'Photo avec cet objectif',
    schemaType: 'photo',
    parameters: [{ name: 'lensId', type: 'string' }],
    value: ({ lensId }: { lensId: string }) => ({
      lens: { _type: 'reference', _ref: lensId },
    }),
  },
  {
    id: 'photo-by-year',
    title: 'Photo de cette année',
    schemaType: 'photo',
    parameters: [{ name: 'year', type: 'number' }],
    value: ({ year }: { year: number }) => ({ year }),
  },
  {
    id: 'photo-by-location',
    title: 'Photo de ce lieu',
    schemaType: 'photo',
    parameters: [{ name: 'location', type: 'string' }],
    value: ({ location }: { location: string }) => ({ location }),
  },
  {
    id: 'series-by-year',
    title: 'Série de cette année',
    schemaType: 'series',
    parameters: [{ name: 'year', type: 'number' }],
    value: ({ year }: { year: number }) => ({ year, destination: 'series' }),
  },
];

/**
 * Création d'une série OU d'un album Work : deux entrées de création, deux
 * destinations, sans paramètre — elles figurent donc aussi dans le menu « + »
 * global, avec leur nom exact. Le modèle `series` générique en est retiré
 * (cf. `schema.templates`) : « Série » seul ne disait pas sur quelle page.
 */
const SERIES_DESTINATION_TEMPLATES = [
  {
    id: 'series-new',
    title: 'Série (page /series)',
    schemaType: 'series',
    value: { destination: 'series' },
  },
  {
    id: 'album-work-new',
    title: 'Album Work (page /work)',
    schemaType: 'series',
    value: { destination: 'work' },
  },
];

/** Les actions de chaque type, avant l'infobulle de Publish (`withExplainedPublish`). */
const resolveActions: DocumentActionsResolver = (prev, { schemaType }) => {
    // Strip duplicate/delete/unpublish actions on singleton docs.
    if (SINGLETON_TYPES.has(schemaType)) {
      const kept = prev.filter(
        ({ action }) => !action || !SINGLETON_FORBIDDEN_ACTIONS.has(action)
      );
      // Les deux « À propos » du journal (2026-11-08) : mêmes boutons de
      // traduction que les articles, juste après Publish. La traduction
      // s'écrit dans le brouillon de la page (scripts/translate-post.ts → runAbout).
      if (isAboutType(schemaType)) {
        const at = kept.findIndex((a) => a.action === 'publish');
        kept.splice(at + 1, 0, ...GENERATE_TRANSLATIONS_ACTIONS);
      }
      return kept;
    }
    // « Ajouter à une série » : disponible sur toute photo ouverte, quel que
    // soit l'onglet de Photos d'où l'on vient (une action document ne dépend
    // pas du panneau). Complète le champ `series` du formulaire, qui reste
    // utilisable directement.
    //
    // Delete natif REMPLACÉ par DeletePhotoAction : une photo référencée
    // (photoOrder, coverPhoto, curation) était insupprimable — l'action
    // custom détache les références en une transaction avant de supprimer.
    //
    // « Masquer du site » : un clic, écrit tout de suite, sans Publish
    // (cf. ToggleVisibilityAction).
    if (schemaType === 'photo') {
      return [
        ...prev.map((action) =>
          action.action === 'delete' ? DeletePhotoAction : action
        ),
        ToggleVisibilityAction,
        AssignToSeriesAction,
        // Funnel curation (tunnel design-folio) : même doctrine qu'au
        // masquage — un clic, écrit tout de suite. Cf. ToggleFunnelAction.
        ToggleFunnelAction,
      ];
    }
    // Idem côté série : une série référencée par ses photos (`photo.series[]`)
    // ou par `siteSettings.seriesOrder` était insupprimable. L'action custom
    // détache ces liens — sans jamais supprimer une seule photo.
    if (schemaType === 'series') {
      return prev.map((action) =>
        action.action === 'delete' ? DeleteSeriesAction : action
      );
    }
    // Une thématique posée sur des articles : même détachement.
    if (schemaType === 'journalTag') {
      return prev.map((action) =>
        action.action === 'delete' ? DeleteTagAction : action
      );
    }
    // Journal : sur un article FRANÇAIS, Publish et traduction sont DEUX
    // gestes (2026-10-18 au soir) — Alexandre relit le français en ligne,
    // puis lance « Generate EN & RU » (ou EN seul, ou RU seul — 2026-10-21),
    // qui ne retraduit que ce qui a changé. Ces actions se rendent au natif / à rien sur une traduction ;
    // voir createGenerateTranslationsAction et lib/journal/translate/.
    if (schemaType === 'post') {
      const actions = prev.map((action) =>
        action.action === 'publish' ? createDatedPublishAction(action) : action
      );
      const at = actions.findIndex((a) => a.action === 'publish');
      actions.splice(at + 1, 0, ...GENERATE_TRANSLATIONS_ACTIONS);
      return actions;
    }
    return prev;
};

export const studioConfig = defineConfig({
  name: 'amatencio-photo',
  title: 'A. Matencio — Studio',
  projectId,
  dataset,
  basePath: '/studio',
  plugins: [
    structureTool({
      structure: (S, context) => buildStructure(S, context),
      // Preview panes désactivés volontairement (2026-05-28) — éviter le double-render
      // (l'iframe localhost:3010/archives fait tourner une seconde instance complète
      // du site avec GSAP+Lenis → coût thermique notable en dev).
      //
      // Pour réactiver : remettre la version multi-views ci-dessous.
      //   defaultDocumentNode: (S, { schemaType }) => {
      //     if (schemaType === 'photo')        return S.document().views([S.view.form(), S.view.component(PhotoPreviewView).title('Aperçu').id('preview')]);
      //     if (schemaType === 'siteSettings') return S.document().views([S.view.form(), S.view.component(SiteSettingsPreviewView).title('Aperçu').id('preview')]);
      //     return S.document().views([S.view.form()]);
      //   },
      //
      // Seule exception : l'article du journal (2026-10-18, demande Alexandre).
      // Son aperçu est une page sans GSAP ni Lenis, qui ne se charge que si
      // l'onglet est ouvert — pas le coût qui a fait couper les autres.
      // La Concept Map ouvre sur son état : cf. journalMapViews.
      defaultDocumentNode: (S, { schemaType }) =>
        schemaType === 'post'
          ? S.document().views([S.view.form(), S.view.component(ArticlePreviewView).title('Aperçu').id('preview')])
          : schemaType === 'journalMap'
            ? journalMapViews(S, S.document())
            : S.document().views([S.view.form()]),
    }),
    visionTool({ defaultApiVersion: apiVersion }),
    // Le type `color` (sélecteur teinte/saturation + hex) : couleur des thématiques du journal.
    colorInput(),
  ],
  // Dashboard registered first → becomes the default landing route in /studio.
  tools: (prev) => [dashboardTool, catalogueTool, ...prev],
  // Habillage des en-têtes de colonnes de Structure (bande, filet, chevron,
  // clavier) — une feuille de style posée une fois, sur le DOM natif.
  studio: { components: { layout: StudioLayout } },
  // Ce qui bloque un document, dit en français et en clair (2026-10-20) :
  // résumé des erreurs en tête de chaque formulaire, infobulle sur les
  // onglets à pastille, messages natifs de validation et de Publish traduits.
  // L'infobulle détaillée de Publish est posée dans `document.actions`.
  form: { components: { input: FormInputWithSummary } },
  i18n: { bundles: studioMessagesFr },
  schema: {
    types: schemaTypes,
    templates: (prev) => [
      // Hide singleton from global "create new" menu.
      ...prev.filter(
        ({ schemaType }) => !SINGLETON_TYPES.has(schemaType) && schemaType !== 'series'
      ),
      ...SERIES_DESTINATION_TEMPLATES,
      // Contextual templates : paramétrés, donc absents du menu « create »
      // global (Sanity ne peut pas les résoudre sans paramètres) et joignables
      // uniquement depuis les listes filtrées du structure builder.
      ...PHOTO_AXIS_TEMPLATES,
    ],
  },
  document: {
    // Toute action Publish passe par `withExplainedPublish` : grisée, son
    // infobulle liste les erreurs qui la bloquent.
    actions: (prev, context) =>
      resolveActions(prev, context).map((action) =>
        action.action === 'publish' ? withExplainedPublish(action) : action
      ),
    // "Open preview" link in the document menu — same URL pattern as the
    // preview pane, hash-based for static-export compatibility.
    // Pastille sur l'article français dont des nœuds de la Concept Map ne
    // retrouvent plus leur citation (texte affiché, brouillon compris).
    badges: (prev, { schemaType }) => (schemaType === 'post' ? [...prev, ConceptMapBadge] : prev),
    productionUrl: async (prev, { document }) => {
      const base = siteUrl;
      if (!base) return prev;
      const slug = (document.slug as { current?: string } | undefined)?.current;
      switch (document._type) {
        case 'photo':
          return slug ? `${base}/archives/#photo-${slug}` : prev;
        case 'series':
          return slug ? `${base}/archives/#series-${slug}` : prev;
        case 'siteSettings':
          return `${base}/`;
        // Le journal a son propre site (lib/site/sites.ts).
        case 'post': {
          const lang = document.language === 'en' || document.language === 'ru' ? `/${document.language}` : '';
          return slug ? `${BLOG_URL}${lang}/${slug}/` : prev;
        }
        case 'journalSettings':
          return `${BLOG_URL}/`;
        case 'journalAboutPage':
          return `${BLOG_URL}/a-propos/`;
        case 'journalMapAboutPage':
          return `${BLOG_URL}/concept-map/a-propos/`;
        case 'journalSeries':
          return slug ? `${BLOG_URL}/serie/${slug}/` : `${BLOG_URL}/`;
        case 'journalTag':
          return slug ? `${BLOG_URL}/?theme=${slug}` : `${BLOG_URL}/`;
        default: {
          const page = PAGE_DOCS.find((p) => p.type === document._type);
          if (!page) return prev;
          // L'accueil d'amatencio.com et le About vivent sur le hub.
          return HUB_PAGE_TYPES.has(page.type) ? hubHref(page.path) : `${base}${page.path}`;
        }
      }
    },
  },
});
