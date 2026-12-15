/**
 * Default directory data for educational chapter notes.
 * Computes canonical stable URLs (/{subject}/{chapter}/ for en, /hi/{subject}/{chapter}/ for hi)
 * unless overridden in front-matter, and excludes status != 'published' from production builds & sitemap.
 */
const isProd = process.env.ELEVENTY_ENV === 'production';

export default {
  layout: 'note.njk',
  hasMath: true,
  eleventyComputed: {
    eleventyExcludeFromCollections: (data) => {
      if (isProd && data.status && data.status !== 'published') return true;
      return data.eleventyExcludeFromCollections || false;
    },
    permalink: (data) => {
      if (isProd && data.status && data.status !== 'published') return false;
      if (data.permalink) return data.permalink;
      if (data.subject && data.chapter) {
        return data.language === 'hi'
          ? `/hi/${data.subject}/${data.chapter}/`
          : `/${data.subject}/${data.chapter}/`;
      }
      return undefined;
    },
  },
};
