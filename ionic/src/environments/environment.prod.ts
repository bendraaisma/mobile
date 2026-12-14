const showcaseUrl = 'https://showcase.draaisma.tech';

export const environment = {
  production: true,
  imageBaseUrl: `${showcaseUrl}/image`,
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
