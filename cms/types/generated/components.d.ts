import type { Schema, Struct } from '@strapi/strapi';

export interface FamilienleistungArtikelgruppe extends Struct.ComponentSchema {
  collectionName: 'components_familienleistung_artikelgruppen';
  info: {
    displayName: 'Artikelgruppe';
    icon: 'bulletList';
  };
  attributes: {
    artikel: Schema.Attribute.Relation<'oneToMany', 'api::artikel.artikel'>;
    titel: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface FaqFaqEintrag extends Struct.ComponentSchema {
  collectionName: 'components_faq_faq_eintrags';
  info: {
    displayName: 'FAQ-Eintrag';
    icon: 'bulletList';
  };
  attributes: {
    antwort: Schema.Attribute.RichText & Schema.Attribute.Required;
    frage: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'familienleistung.artikelgruppe': FamilienleistungArtikelgruppe;
      'faq.faq-eintrag': FaqFaqEintrag;
    }
  }
}
