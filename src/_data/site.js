/**
 * Global site configuration injected into Eleventy templates.
 * Reads public environment variables with safe defaults. Never place secrets here.
 */
import 'dotenv/config';

const env = process.env.ELEVENTY_ENV || 'local';
const siteUrl = (process.env.SITE_URL || 'https://shivamexplains.com').replace(/\/+$/, '');

export default {
  name: 'Shivam Explains',
  tagline: 'Structured Notes, PYQs & Exam-Realistic Practice for JEE, NEET, GATE & CSIR-NET',
  url: siteUrl,
  env,
  isProd: env === 'production',
  defaultLang: 'en',
  supportedLangs: ['en', 'hi'],
  contactEmail: process.env.CONTACT_FALLBACK_EMAIL || 'contact@shivamexplains.com',

  form: {
    provider: process.env.FORM_PROVIDER || 'web3forms',
    endpoint: process.env.FORM_ENDPOINT || 'https://api.web3forms.com/submit',
    accessKey: process.env.FORM_ACCESS_KEY || '',
  },

  analytics: {
    provider: process.env.ANALYTICS_PROVIDER || 'cloudflare',
    token: process.env.ANALYTICS_TOKEN || '',
  },

  // Public Firebase Web Config (protected by firestore.rules + Authorized Domains)
  firebase: {
    apiKey: process.env.FIREBASE_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'shivamexplains.com',
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
    appCheckSiteKey: process.env.FIREBASE_APPCHECK_SITE_KEY || '',
  },

  apiBaseUrl: process.env.API_BASE_URL || '',
};
