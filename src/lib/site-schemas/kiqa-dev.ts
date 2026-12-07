import type { SiteSchema } from './types';

/**
 * kiqa-dev is a real, hand-built Next.js site (not the generic in-app
 * renderer). Its home page (`app/page.tsx`, reading `lib/home-blocks.ts` in
 * that repo) takes these exact section types and field keys from the tenant's
 * "home" Page.content.blocks, and falls back to its own copy for anything left
 * empty. Sections are real animated components, so the types are fixed, but
 * they can be reordered, hidden and have their text edited. The hero always
 * stays first; the OMNIServers window under it is not editable.
 *
 * Keep this in step with the site: live-tests/test/home-contract.test.mjs
 * fails when a field here is not read by the site, or the starting text
 * differs from what the site shows.
 */
export const kiqaDevSchema: SiteSchema = {
  // The tenants this layout applies to: the live kiqa-dev workspace, and the
  // local "acme-crop" workspace that is linked to the same site in development.
  tenantSlug: 'kiqa-dev',
  aliases: ['acme-crop'],
  siteName: 'kiqa-dev',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:21113',
  defaultOrder: ['kiqa-hero', 'kiqa-work', 'kiqa-services', 'kiqa-process', 'kiqa-funnel'],

  blockTypes: [
    { type: 'kiqa-hero', name: 'Hero', description: 'Headline, short intro and the two buttons at the top' },
    { type: 'kiqa-work', name: 'Recent projects', description: 'The three project cards under the hero' },
    { type: 'kiqa-services', name: 'Services', description: 'Service rows with name, tagline and timeline' },
    { type: 'kiqa-process', name: 'How a project runs', description: 'The four steps in one strip' },
    { type: 'kiqa-funnel', name: 'Call to project', description: 'Closing banner with the button to the contact form' },
  ],

  fieldSchema: {
    'kiqa-hero': [
      { key: 'available', label: 'Availability line', type: 'text' },
      { key: 'h1Line1', label: 'Heading, line 1', type: 'text' },
      { key: 'h1Line2', label: 'Heading, line 2', type: 'text' },
      { key: 'h1Line3', label: 'Second line, part 1', type: 'text' },
      { key: 'h1Line4', label: 'Second line, part 2', type: 'text' },
      { key: 'sub', label: 'Intro', type: 'textarea' },
      { key: 'cta1', label: 'Primary button label', type: 'text' },
      { key: 'cta2', label: 'Secondary button label', type: 'text' },
    ],
    'kiqa-work': [
      { key: 'title', label: 'Title', type: 'text' },
      {
        key: 'projects',
        label: 'Projects',
        type: 'list',
        itemFields: [
          { key: 'name', label: 'Name', type: 'text' },
          { key: 'status', label: 'Status', type: 'select', options: ['Live', 'In Development', 'Coming Soon'] },
          { key: 'desc', label: 'Description', type: 'textarea' },
          { key: 'stack', label: 'Stack (comma separated)', type: 'text', arrayItem: true, placeholder: 'Next.js, TypeScript' },
        ],
      },
    ],
    'kiqa-services': [
      { key: 'title', label: 'Title', type: 'text' },
      {
        key: 'items',
        label: 'Services',
        type: 'list',
        itemFields: [
          { key: 'name', label: 'Name', type: 'text' },
          { key: 'tagline', label: 'Tagline', type: 'text' },
          { key: 'timeline', label: 'Timeline', type: 'text', placeholder: '6 weeks' },
        ],
      },
    ],
    'kiqa-process': [
      {
        key: 'steps',
        label: 'Steps',
        type: 'list',
        itemFields: [
          { key: 'n', label: 'Number', type: 'text', placeholder: '01' },
          { key: 'title', label: 'Title', type: 'text' },
          { key: 'desc', label: 'Description', type: 'textarea' },
        ],
      },
    ],
    'kiqa-funnel': [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'sub', label: 'Subheading', type: 'textarea' },
      { key: 'buttonLabel', label: 'Button label', type: 'text' },
    ],
  },

  // The text the site shows today, so opening the editor for the first time
  // shows the real page instead of an empty one, and publishing without
  // changes leaves the site as it is.
  defaultProps: {
    'kiqa-hero': {
      available: 'Currently taking on new projects',
      h1Line1: 'Apps and websites,',
      h1Line2: 'live in weeks.',
      h1Line3: 'Fixed price,',
      h1Line4: 'agreed upfront.',
      sub: "I'm Kristian, a freelance developer working between Kosovo and Italy.",
      cta1: 'Tell me about your project',
      cta2: 'See my work',
    },
    'kiqa-work': {
      title: 'Recent projects',
      projects: [
        {
          name: 'Torre Group',
          status: 'Live',
          desc: 'Engineered the 2026 platform redesign for Torre Group, creating a unified corporate digital presence and an upgraded layout for Torre Home to streamline client engagement and property showcases.',
          stack: ['Next.js', 'TypeScript', 'Tailwind CSS'],
        },
        {
          name: 'Spindare',
          status: 'In Development',
          desc: 'Co-founding and leading product development for Spindare, a native iOS social app built entirely in Swift and SwiftUI. Latest release adds map-based challenge discovery with sponsored local businesses worldwide. iOS launch planned for September 2026.',
          stack: ['Swift', 'SwiftUI', 'iOS'],
        },
        {
          name: 'LuxHotelSystem',
          status: 'Live',
          desc: 'A modern hotel management system interface, powered by an external backend API. Built in partnership with Daniel Frrokaj, BlueSquare AI.',
          stack: ['Next.js', 'TypeScript', 'Tailwind CSS'],
        },
      ],
    },
    'kiqa-services': {
      title: 'What I build, and what it costs',
      items: [
        { name: 'Mobile App', tagline: 'From first screen to both app stores in 6 weeks.', timeline: '6 weeks' },
        { name: 'Landing Page', tagline: 'One page built to turn visitors into enquiries. Live in 7 days.', timeline: '7 days' },
        { name: 'Web Platform', tagline: 'Accounts, payments, and dashboards. Live in 3 weeks.', timeline: '3 weeks' },
        { name: 'Custom Backend', tagline: 'An API and database for a product you already have. 2 weeks.', timeline: '2 weeks' },
      ],
    },
    'kiqa-process': {
      steps: [
        { n: '01', title: 'We talk', desc: 'A 30-minute call about what you need and when you need it. No commitment.' },
        { n: '02', title: 'You get a proposal', desc: 'A written scope with a price and a delivery date, in your inbox within 24 hours.' },
        { n: '03', title: 'I build it', desc: 'You get progress updates and working previews as I go, and you can reach me directly the whole time.' },
        { n: '04', title: 'You go live', desc: 'I hand over the code, the accounts, and the documentation, plus 30 days of support.' },
      ],
    },
    'kiqa-funnel': {
      title: 'Tell me about your project',
      sub: "Answer a few quick questions and I'll come back to you with a clear plan within 24 hours.",
      buttonLabel: 'Start the conversation',
    },
  },
};
