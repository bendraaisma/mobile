const showcaseUrl = 'https://showcase.draaisma.tech';

export const environment = {
  production: true,
  imageBaseUrl: `${showcaseUrl}/image`,
  aiApi: {
    springboot: `${showcaseUrl}/api/springboot/ai`,
    quarkus: `${showcaseUrl}/api/quarkus/ai`,
    micronaut: `${showcaseUrl}/api/micronaut/ai`,
    django: `${showcaseUrl}/api/django/ai`,
    fast: `${showcaseUrl}/api/fast/ai`,
    aspnet: `${showcaseUrl}/api/aspnet/ai`,
    nestjs: `${showcaseUrl}/api/nestjs/ai`,
  },
  productsApi: {
    springboot: `${showcaseUrl}/api/springboot/products`,
    quarkus: `${showcaseUrl}/api/quarkus/products`,
    micronaut: `${showcaseUrl}/api/micronaut/products`,
    django: `${showcaseUrl}/api/django/products`,
    fast: `${showcaseUrl}/api/fast/products`,
    aspnet: `${showcaseUrl}/api/aspnet/products`,
    nestjs: `${showcaseUrl}/api/nestjs/products`,
  },
};
