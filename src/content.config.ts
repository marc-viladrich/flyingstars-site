import {SAFETY_CONCEPT,SUSTAINABILITY_PILLARS} from './content/shared-blocks.mjs';
import {PEOPLE} from './content/people.mjs';
import {CUSTOMERS} from './content/customers.mjs';
import {PRESS_MEDIA} from './content/press.mjs';
import {SHARED_LISTS} from './content/shared-lists.mjs';
import {pressMediumSchema} from './schemas/press-medium.mjs';
import {sharedListSchema} from './schemas/shared-list.mjs';
import {customerSchema} from './schemas/customer.mjs';
import {factText} from './content/show-extras.mjs';
import {LOCALES} from './i18n/routing.mjs';
import projectFacts from './content/project-facts.json' with {type:'json'};
import {projectFactsSchema} from './schemas/project-facts.mjs';
projectFactsSchema.parse(projectFacts);
import businessFacts from './content/business-facts.json' with {type:'json'};
import {businessFactsSchema} from './schemas/business-facts.mjs';
businessFactsSchema.parse(businessFacts);
import extrasData from './content/show-extras.json' with {type:'json'};
import {showExtrasSchema} from './schemas/show-extras.mjs';
showExtrasSchema.parse(extrasData);
import previewPolicy from './content/preview-policy.json' with {type:'json'};
import {previewPolicySchema} from './schemas/preview-policy.mjs';
previewPolicySchema.parse(previewPolicy);
import durationData from './content/show-duration.json' with {type:'json'};
import {showDurationSchema} from './schemas/show-duration.mjs';
showDurationSchema.parse(durationData);
import contactData from './content/contact.json' with {type:'json'};
import {contactSchema} from './schemas/contact.mjs';
contactSchema.parse(contactData);
import navigationData from './content/navigation.json' with {type:'json'};
import {navigationSchema} from './schemas/navigation.mjs';
navigationSchema.parse(navigationData);
import occasionsData from './content/occasions.json' with {type:'json'};
import {occasionsSchema} from './schemas/occasions.mjs';
occasionsSchema.parse(occasionsData);
import priceModel from './content/price-model.json' with {type:'json'};
import {priceModelSchema} from './schemas/price-model.mjs';
priceModelSchema.parse(priceModel);
import motifsRegistry from './content/motifs-registry.json' with {type:'json'};
import {motifsRegistrySchema} from './schemas/motifs-registry.mjs';
motifsRegistrySchema.parse(motifsRegistry);
import configuratorPlaylists from './content/configurator-playlists.json' with {type:'json'};
import {configuratorPlaylistsSchema} from './schemas/configurator-playlists.mjs';
configuratorPlaylistsSchema.parse(configuratorPlaylists);
import {assertPreviewPricing} from './content/show-packages.ts';
import packageData from './content/show-packages.json' with {type:'json'};
import {showPackagesSchema} from './schemas/show-packages.mjs';
showPackagesSchema.parse(packageData);
assertPreviewPricing();
// Reject unknown editorial tokens even in a central record that has no current visible consumer.
for(const config of [projectFacts,businessFacts,extrasData,priceModel,previewPolicy,durationData,contactData,navigationData,occasionsData,packageData,motifsRegistry,PEOPLE,CUSTOMERS,PRESS_MEDIA,SHARED_LISTS,SAFETY_CONCEPT,SUSTAINABILITY_PILLARS])for(const locale of LOCALES)factText(JSON.stringify(config),locale);
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import type { z } from 'astro/zod';
import { sectionSchema, contentSchemas } from './schemas/content-schema.mjs';

// Public rendering and the editor consume the same Zod instances.
export { sectionSchema };
export type Section = z.infer<typeof sectionSchema>;
export const collections = {
  pages: defineCollection({ loader: glob({ pattern: '**/*.yaml', base: './src/content/pages', generateId: ({ entry }) => entry.replace(/\.yaml$/, '') }), schema: contentSchemas.pages }),
  posts: defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/posts' }), schema: contentSchemas.posts }),
  projects: defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/projects' }), schema: contentSchemas.projects }),
  faq: defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/faq' }), schema: contentSchemas.faq }),
  press: defineCollection({ loader: glob({ pattern: '*.json', base: './src/content/press' }), schema: pressMediumSchema }),
  'shared-lists': defineCollection({ loader: glob({ pattern: '*.json', base: './src/content/shared-lists' }), schema: sharedListSchema }),
  customers: defineCollection({ loader: glob({ pattern: '*.json', base: './src/content/customers' }), schema: customerSchema }),
};
